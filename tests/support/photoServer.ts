import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestContext } from "node:test";
import express from "express";
import { createApp } from "../../server/app.js";
import type { CaptionProvider } from "../../server/caption.js";
import { serverDefaults } from "../../server/config.js";
import { openDatabase } from "../../server/db/database.js";
import { selectProvider } from "../../server/providers.js";
import { createPhotoRepository } from "../../server/repositories/photos.js";

export function openPhotoStore(filename: string) {
  const connection = openDatabase(filename);
  return { ...createPhotoRepository(connection.db), close: connection.close };
}

interface ServerOptions {
  provider?: CaptionProvider;
  store?: ReturnType<typeof openPhotoStore>;
  captionTimeoutMs?: number;
  serveFrontend?: boolean;
}

export async function serve({
  provider = selectProvider({
    ...serverDefaults,
    captionProvider: "demo",
    captionProviderConfigured: true,
  }),
  store = openPhotoStore(":memory:"),
  captionTimeoutMs = serverDefaults.captionTimeoutMs,
  serveFrontend = false,
}: ServerOptions = {}) {
  const app = createApp(store, provider, {
    ...serverDefaults,
    captionTimeoutMs,
    captionProviderConfigured:
      provider.id !== "gemini" || Boolean(serverDefaults.gemini.apiKey),
  });

  if (serveFrontend) app.use(express.static("dist/client"));

  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
  } catch (error) {
    store.close();
    throw error;
  }

  // Keep the test API's origin and collection endpoint together.
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const url = `${origin}/api/photos`;
  let closing: Promise<void> | undefined;
  return {
    origin,
    url,
    upload: (bytes: Uint8Array, key?: string) =>
      fetch(url, {
        method: "POST",
        headers: key ? { "Idempotency-Key": key } : undefined,
        body: new Uint8Array(bytes),
      }),
    close() {
      closing ??= new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
        server.closeAllConnections();
      }).finally(() => store.close());
      return closing;
    },
  };
}

export async function temporaryJournal(t: TestContext) {
  const directory = await mkdtemp(join(tmpdir(), "fieldnote-test-"));
  const filename = join(directory, "photos.sqlite");
  const servers: Awaited<ReturnType<typeof serve>>[] = [];
  t.after(async () => {
    try {
      for (const server of servers) await server.close();
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
  return {
    filename,
    async serve(options: Omit<ServerOptions, "store"> = {}) {
      const api = await serve({ ...options, store: openPhotoStore(filename) });
      servers.push(api);
      return api;
    },
  };
}
