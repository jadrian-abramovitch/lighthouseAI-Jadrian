import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-sqlite";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import sharp from "sharp";
import {
  CAPTION_PROMPT,
  ProviderError,
  type CaptionProvider,
} from "../server/caption.js";
import { loadConfig } from "../server/config.js";
import { BYTES_PER_MB, DEFAULT_MAX_UPLOAD_MB } from "../shared/photos.js";
import {
  openPhotoStore,
  serve,
  temporaryJournal,
} from "./support/photoServer.js";

const pixels = {
  create: {
    width: 24,
    height: 16,
    channels: 3 as const,
    background: "#114433",
  },
};
const png = await sharp(pixels).png().toBuffer();
const jpeg = await sharp(pixels).jpeg().toBuffer();

test("an injected provider gets verified bytes and the shared prompt; saved pairs survive reopening", async (t) => {
  const journal = await temporaryJournal(t);
  const requests: {
    bytes: Buffer;
    mediaType: string;
    prompt: string;
    aborted: boolean;
  }[] = [];
  const provider: CaptionProvider = {
    id: "test",
    async describe(image, prompt, signal) {
      requests.push({
        bytes: image.bytes,
        mediaType: image.mediaType,
        prompt,
        aborted: signal.aborted,
      });
      return `Caption ${requests.length}`;
    },
  };

  const first = await journal.serve({ provider });
  try {
    for (const [i, bytes] of [png, jpeg].entries())
      assert.equal((await first.upload(bytes, `photo-${i}`)).status, 201);
  } finally {
    await first.close();
  }

  const reopened = await journal.serve({ provider });
  const { photos } = await (await fetch(reopened.url)).json();

  assert.deepEqual(
    photos.map((p: { caption: string }) => p.caption),
    ["Caption 2", "Caption 1"],
  );
  for (const [index, bytes] of [jpeg, png].entries()) {
    const photo = photos[index];
    assert.equal(photo.provider, "test");
    assert.ok(Date.parse(photo.createdAt));
    const response = await fetch(`${reopened.url}/${photo.id}/image`);
    assert.equal(
      response.headers.get("content-type"),
      index === 0 ? "image/jpeg" : "image/png",
    );
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes);
  }

  const replay = await reopened.upload(png, "photo-0");
  assert.equal(replay.status, 200);
  assert.deepEqual(await replay.json(), photos[1]);
  assert.equal((await reopened.upload(jpeg, "photo-0")).status, 409);
  assert.equal((await (await fetch(reopened.url)).json()).photos.length, 2);
  assert.deepEqual(requests, [
    {
      bytes: png,
      mediaType: "image/png",
      prompt: CAPTION_PROMPT,
      aborted: false,
    },
    {
      bytes: jpeg,
      mediaType: "image/jpeg",
      prompt: CAPTION_PROMPT,
      aborted: false,
    },
  ]);
  assert.equal((await fetch(`${reopened.url}/999/image`)).status, 404);
});

test("empty, unsupported, damaged and oversized input never reaches the provider", async (t) => {
  let calls = 0;
  const api = await serve({
    provider: {
      id: "test",
      async describe() {
        calls++;
        return "Test";
      },
    },
  });
  t.after(() => api.close());

  const gif = await sharp(pixels).gif().toBuffer();
  const empty = await api.upload(Buffer.alloc(0));
  assert.equal(empty.status, 400);
  assert.match((await empty.json()).error, /empty/);
  for (const bad of [
    Buffer.from("hello"),
    gif,
    await sharp(pixels).webp().toBuffer(),
  ]) {
    const response = await api.upload(bad);
    assert.equal(response.status, 415);
    assert.match(
      (await response.json()).error,
      /Export a copy as JPEG .* or PNG/,
    );
  }

  for (const broken of [png.subarray(0, 50), jpeg.subarray(0, 20)]) {
    const response = await api.upload(broken);
    assert.equal(response.status, 415);
    assert.match((await response.json()).error, /damaged or incomplete/);
  }

  const oversized = await api.upload(
    Buffer.alloc(BYTES_PER_MB * DEFAULT_MAX_UPLOAD_MB + 1),
  );
  assert.equal(oversized.status, 413);
  assert.deepEqual(await oversized.json(), {
    error: `Choose a photo up to ${DEFAULT_MAX_UPLOAD_MB} MB.`,
  });
  assert.equal(calls, 0);
  assert.deepEqual((await (await fetch(api.url)).json()).photos, []);
});

test("malformed and oversized JSON gets an operation-specific error", async (t) => {
  const api = await serve();
  t.after(() => api.close());
  for (const [method, path, subject, limit] of [
    ["PATCH", "/1", "photo title", 8],
    ["PUT", "/order", "photo order", 256],
  ] as const) {
    const send = (body: string) =>
      fetch(api.url + path, {
        method,
        headers: { "Content-Type": "application/json" },
        body,
      });
    const malformed = await send("{");
    assert.equal(malformed.status, 400);
    assert.deepEqual(await malformed.json(), {
      error: `Send valid JSON for the ${subject}.`,
    });
    const oversized = await send(
      JSON.stringify({ value: "x".repeat(limit * 1024) }),
    );
    assert.equal(oversized.status, 413);
    assert.deepEqual(await oversized.json(), {
      error: `The ${subject} request is too large.`,
    });
  }
});

test("provider failure or blank output can be retried without an incomplete entry", async (t) => {
  let attempt = 0;
  const api = await serve({
    provider: {
      id: "test",
      async describe() {
        attempt++;
        if (attempt === 1) throw new Error("upstream failed");
        return attempt === 2 ? "  " : "Recovered";
      },
    },
  });
  t.after(() => api.close());
  for (let i = 0; i < 2; i++) {
    assert.equal((await api.upload(png, "manual-retry")).status, 502);
    assert.deepEqual((await (await fetch(api.url)).json()).photos, []);
  }
  assert.equal((await api.upload(png, "manual-retry")).status, 201);
  assert.equal((await (await fetch(api.url)).json()).photos.length, 1);
});

test("a provider deadline aborts the request and leaves storage empty", async (t) => {
  let signal: AbortSignal | undefined;
  const api = await serve({
    provider: {
      id: "test",
      describe(_image, _prompt, cancellation) {
        signal = cancellation;
        return new Promise(() => {});
      },
    },
    captionTimeoutMs: 20,
  });
  t.after(() => api.close());
  assert.equal((await api.upload(png)).status, 504);
  assert.equal(signal?.aborted, true);
  assert.deepEqual((await (await fetch(api.url)).json()).photos, []);
});

test("a failed insert leaves the upload key available for retry", async (t) => {
  const store = openPhotoStore(":memory:");
  let failSave = true;
  const api = await serve({
    store: {
      ...store,
      save(photo) {
        if (failSave) throw new Error("simulated write failure");
        return store.save(photo);
      },
    },
  });
  t.after(() => api.close());
  const failed = await api.upload(jpeg, "retry-after-save-error");
  assert.equal(failed.status, 500);
  assert.match((await failed.json()).error, /could not be saved/);
  assert.deepEqual(store.list(), []);
  failSave = false;
  assert.equal((await api.upload(jpeg, "retry-after-save-error")).status, 201);
  assert.equal((await api.upload(jpeg, "retry-after-save-error")).status, 200);
  assert.equal(store.list().length, 1);
});

test("demo captions identify themselves and unsupported provider names fail at startup", async (t) => {
  assert.throws(
    () => loadConfig({ CAPTION_PROVIDER: "missing" }),
    /Unknown caption provider/,
  );
  const api = await serve();
  t.after(() => api.close());
  const response = await api.upload(jpeg);
  assert.equal(response.status, 201);
  const saved = await response.json();
  assert.equal(saved.provider, "demo");
  assert.match(saved.caption, /JPEG.*24 × 16/);
});

test("retry temporary busy once, then return success or a bounded failure", async (t) => {
  let calls = 0;
  const api = await serve({
    provider: {
      id: "test",
      async describe() {
        calls++;
        if (calls === 2) return "Recovered";
        throw new ProviderError("busy", "0");
      },
    },
  });
  t.after(() => api.close());
  assert.equal((await api.upload(png)).status, 201);
  assert.equal(calls, 2);
  assert.equal((await api.upload(jpeg)).status, 503);
  assert.equal(calls, 4);
  assert.equal((await (await fetch(api.url)).json()).photos.length, 1);
});

test("long cooldowns, insufficient deadline and permanent errors return without an automatic retry", async (t) => {
  let calls = 0;
  let failure = new ProviderError("busy", "60");
  const api = await serve({
    provider: {
      id: "test",
      async describe() {
        calls++;
        throw failure;
      },
    },
    captionTimeoutMs: 200,
  });
  t.after(() => api.close());
  const busy = await api.upload(jpeg);
  assert.equal(busy.status, 503);
  assert.ok(Number(busy.headers.get("retry-after")) >= 59);
  const cases = [
    [new ProviderError("busy"), 503, /busy/],
    [new ProviderError("configuration"), 502, /credentials/],
    [new ProviderError("quota"), 503, /quota/],
    [new ProviderError("rejected"), 422, /another image/],
  ] as const;
  for (const [error, status, message] of cases) {
    failure = error;
    const response = await api.upload(jpeg);
    assert.equal(response.status, status);
    assert.match((await response.json()).error, message);
  }
  assert.equal(calls, 5);
});

test(
  "overlapping requests for one upload key only generate once",
  { timeout: 5_000 },
  async (t) => {
    let calls = 0;
    let started!: () => void;
    let finish!: (caption: string) => void;
    const ready = new Promise<void>((resolve) => {
      started = resolve;
    });
    const caption = new Promise<string>((resolve) => {
      finish = resolve;
    });
    const api = await serve({
      provider: {
        id: "test",
        async describe() {
          calls++;
          started();
          return caption;
        },
      },
    });
    t.after(() => api.close());
    const first = api.upload(png, "overlap");
    const deadline = new AbortController();
    try {
      await Promise.race([
        ready,
        first.then((response) => {
          throw new Error(
            `The first upload finished with HTTP ${response.status} before captioning began.`,
          );
        }),
        delay(2_000, undefined, { signal: deadline.signal }).then(() => {
          throw new Error("Captioning did not start.");
        }),
      ]);
      assert.equal((await api.upload(png, "overlap")).status, 409);
    } finally {
      deadline.abort();
      finish("Done");
    }
    assert.equal((await first).status, 201);
    assert.equal((await api.upload(png, "overlap")).status, 200);
    assert.equal(calls, 1);
  },
);

test("rename persists across restart and upload replay without regenerating the caption", async (t) => {
  const journal = await temporaryJournal(t);
  let calls = 0;
  const provider = {
    id: "test",
    async describe() {
      calls++;
      return "Generated description";
    },
  };
  const first = await journal.serve({ provider });
  try {
    const upload = await fetch(first.url, {
      method: "POST",
      body: new Uint8Array(png),
      headers: {
        "Photo-Title": encodeURIComponent("Café"),
        "Idempotency-Key": "photo-key",
      },
    });
    const original = await upload.json();
    assert.equal(original.title, "Café");
    const rename = (id: number, title: unknown) =>
      fetch(`${first.url}/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      });
    for (const invalid of [null, "   ", "a".repeat(121)])
      assert.equal((await rename(original.id, invalid)).status, 400);
    assert.equal((await rename(999, "Missing")).status, 404);
    const renamed = await rename(original.id, "  Morning coffee  ");
    assert.equal(renamed.status, 200);
    assert.deepEqual(await renamed.json(), {
      ...original,
      title: "Morning coffee",
    });
  } finally {
    await first.close();
  }
  const reopened = await journal.serve({ provider });
  const { photos } = await (await fetch(reopened.url)).json();
  assert.equal(photos[0].title, "Morning coffee");
  const replay = await reopened.upload(png, "photo-key");
  assert.equal(replay.status, 200);
  assert.deepEqual(await replay.json(), photos[0]);
  assert.equal(calls, 1);
});

test("old journals preserve existing rows and support title edits after migration", async (t) => {
  const journal = await temporaryJournal(t);
  const old = drizzle(journal.filename);
  old.run(sql`CREATE TABLE photos (id INTEGER PRIMARY KEY, image BLOB NOT NULL, mediaType TEXT NOT NULL,
    caption TEXT NOT NULL, provider TEXT NOT NULL, createdAt TEXT NOT NULL)`);
  old.run(
    sql`INSERT INTO photos VALUES (1, ${png}, 'image/png', 'Original', 'demo', '2026-01-01')`,
  );
  old.$client.close();
  const store = openPhotoStore(journal.filename);
  try {
    assert.equal(store.list()[0].caption, "Original");
    assert.equal(store.list()[0].title, "Photo 1");
    assert.equal(store.rename(1, "Archive")?.title, "Archive");
    assert.deepEqual(Buffer.from(store.image(1)!.image), png);
    assert.equal(store.findUpload("new-key", png), undefined);
  } finally {
    store.close();
  }
});

test("deleting a photo removes its content and blocks stale upload retries across restart", async (t) => {
  const journal = await temporaryJournal(t);
  let calls = 0;
  const provider = {
    id: "test",
    async describe() {
      calls++;
      return "Caption";
    },
  };
  const api = await journal.serve({ provider });
  let id: number;
  try {
    ({ id } = await (await api.upload(jpeg, "deleted-key")).json());
    for (let i = 0; i < 2; i++) {
      assert.equal(
        (await fetch(`${api.url}/${id}`, { method: "DELETE" })).status,
        204,
      );
    }
  } finally {
    await api.close();
  }

  const reopened = await journal.serve({ provider });
  assert.deepEqual((await (await fetch(reopened.url)).json()).photos, []);
  assert.equal((await fetch(`${reopened.url}/${id}/image`)).status, 404);
  assert.equal((await reopened.upload(jpeg, "deleted-key")).status, 410);
  assert.equal(calls, 1);
  const added = await reopened.upload(jpeg, "fresh-key");
  assert.equal(added.status, 201);
  assert.notEqual((await added.json()).id, id);
});

test("custom photo order persists and a new upload appears first", async (t) => {
  const journal = await temporaryJournal(t);
  const api = await journal.serve();
  let first: number, second: number;
  const listIds = async (url: string) =>
    (await (await fetch(url)).json()).photos.map(
      (photo: { id: number }) => photo.id,
    );
  try {
    ({ id: first } = await (await api.upload(png)).json());
    ({ id: second } = await (await api.upload(jpeg)).json());
    assert.deepEqual(await listIds(api.url), [second, first]);
    const reorder = (ids: number[], expectedIds = [second, first]) =>
      fetch(`${api.url}/order`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids, expectedIds }),
      });
    assert.equal((await reorder([first, first])).status, 400);
    assert.equal((await reorder([first])).status, 409);
    assert.deepEqual(await listIds(api.url), [second, first]);
    assert.equal((await reorder([first, second])).status, 204);
    assert.equal((await reorder([first, second])).status, 204);
    assert.equal((await reorder([second, first])).status, 409);
    assert.deepEqual(await listIds(api.url), [first, second]);
  } finally {
    await api.close();
  }
  const reopened = await journal.serve();
  assert.deepEqual(await listIds(reopened.url), [first, second]);
  const { id: third } = await (await reopened.upload(jpeg)).json();
  assert.deepEqual(await listIds(reopened.url), [third, first, second]);
});
