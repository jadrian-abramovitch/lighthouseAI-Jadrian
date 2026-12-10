import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { chromium, type Locator, type Page } from "playwright-core";
import sharp from "sharp";
import { temporaryJournal } from "../support/photoServer.js";

async function photoFile(name: string, background: string) {
  const buffer = await sharp({
    create: { width: 16, height: 16, channels: 3, background },
  })
    .png()
    .toBuffer();
  return { name: `${name}.png`, mimeType: "image/png", buffer };
}

async function expectOrder(page: Page, titles: string[]) {
  await page.waitForFunction((expected) => {
    const actual = [
      ...document.querySelectorAll(".gallery figure[data-photo-id] h3"),
    ].map((heading) => heading.textContent);
    return JSON.stringify(actual) === JSON.stringify(expected);
  }, titles);
}

async function expectFocus(control: Locator) {
  await control.and(control.page().locator(":focus")).waitFor();
}

async function dragPhoto(from: Locator, to: Locator) {
  await from.scrollIntoViewIfNeeded();
  await to.scrollIntoViewIfNeeded();
  const origin = await from.boundingBox();
  const target = await to.boundingBox();
  assert.ok(origin && target);
  const { mouse } = from.page();
  await mouse.move(origin.x + origin.width / 2, origin.y + origin.height / 2);
  await mouse.down();
  await mouse.move(target.x + target.width / 2, target.y + target.height / 2, {
    steps: 12,
  });
  await mouse.up();
}

test(
  "upload recovery, collection ordering, and the full-screen viewer",
  { timeout: 45_000 },
  async (t) => {
    const journal = await temporaryJournal(t);
    let captions = 0;
    const api = await journal.serve({
      serveFrontend: true,
      provider: {
        id: "test",
        async describe() {
          captions++;
          return "A solid-color sample.";
        },
      },
    });
    const browser = await chromium.launch({
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    });

    try {
      const page = await browser.newPage({
        viewport: { width: 1200, height: 900 },
      });
      page.setDefaultTimeout(7_000);
      const keys: (string | null)[] = [];
      let firstIntercepted!: () => void;
      const firstRequest = new Promise<void>((resolve) => {
        firstIntercepted = resolve;
      });
      const deadline = new AbortController();
      let releaseFirst!: () => void;
      let lostResponseStatus: number | undefined;
      const firstRequestGate = new Promise<void>((resolve) => {
        releaseFirst = resolve;
      });

      await page.route(api.url, async (route) => {
        if (route.request().method() !== "POST") return route.continue();
        keys.push(await route.request().headerValue("idempotency-key"));
        const attempt = keys.length;
        if (attempt === 1) {
          firstIntercepted();
          await firstRequestGate;
        }
        if (attempt === 2) {
          const saved = await route.fetch();
          lostResponseStatus = saved.status();
          return route.abort();
        }
        await route.continue();
      });

      // Start uploads and hold the first response to exercise retry recovery.
      await page.goto(api.origin);
      const files = await Promise.all([
        photoFile("Amber", "#b77a2c"),
        photoFile("Moss", "#52734a"),
        photoFile("Slate", "#51617a"),
      ]);
      await page.locator('input[type="file"]').setInputFiles(files);
      try {
        await page
          .getByRole("button", { name: "Describe & save 3 photos" })
          .click();
        await Promise.race([
          firstRequest,
          delay(7_000, undefined, { signal: deadline.signal }).then(() => {
            throw new Error("The first upload did not start.");
          }),
        ]);
        await page.getByText("Describing photo…", { exact: true }).waitFor();
        assert.equal(
          await page
            .getByText("Queued for description…", { exact: true })
            .count(),
          2,
        );
        assert.equal(keys.length, 1);
      } finally {
        deadline.abort();
        releaseFirst();
      }

      // Confirm the lost response reuses its key and produces only one caption.
      const retry = page.getByRole("button", { name: "Retry upload" });
      await page
        .getByRole("button", { name: "View Slate full screen" })
        .waitFor();
      assert.equal(lostResponseStatus, 201);
      await retry.click();
      await expectOrder(page, ["Slate", "Moss", "Amber"]);
      assert.equal(keys.length, 4);
      assert.ok(keys[1]);
      assert.equal(keys[3], keys[1]);
      assert.equal(new Set(keys.slice(0, 3)).size, 3);
      assert.equal(captions, 3);

      // Check pointer reordering, then keyboard reordering and focus retention.
      const view = (title: string) =>
        page.getByRole("button", { name: `View ${title} full screen` });
      const reorder = page.getByRole("button", {
        name: "Reorder",
        exact: true,
      });
      await dragPhoto(view("Slate"), view("Amber"));
      await expectOrder(page, ["Moss", "Amber", "Slate"]);

      await reorder.click();
      await page.getByRole("button", { name: "Move Slate up" }).click();
      const moveMossDown = page.getByRole("button", { name: "Move Moss down" });
      await moveMossDown.click();
      await expectFocus(moveMossDown);
      const moveMossUp = page.getByRole("button", { name: "Move Moss up" });
      await moveMossUp.click();
      await expectFocus(moveMossUp);
      await page.getByRole("button", { name: "Save order" }).click();
      await expectOrder(page, ["Moss", "Slate", "Amber"]);
      await expectFocus(reorder);

      // A concurrent order update should invalidate the editor's draft.
      await reorder.click();
      const snapshot = (await (await fetch(api.url)).json()) as {
        photos: { id: number }[];
      };
      const expectedIds = snapshot.photos.map((photo) => photo.id);
      const changed = await fetch(`${api.url}/order`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [...expectedIds].reverse(), expectedIds }),
      });
      assert.equal(changed.status, 204);
      await page.getByRole("button", { name: "Move Moss down" }).click();
      await page.getByRole("button", { name: "Save order" }).click();
      await page
        .getByText(
          "The collection changed. Cancel and reopen Reorder to use the latest order.",
        )
        .waitFor();
      await page.getByRole("button", { name: "Cancel", exact: true }).click();
      await expectOrder(page, ["Amber", "Slate", "Moss"]);

      // Exercise viewer details, rename, delete, and persistence after reload.
      await view("Slate").click();
      const viewer = page.getByRole("dialog", { name: "Slate" });
      await expectFocus(viewer.getByRole("button", { name: "Close" }));
      await viewer.getByText("A solid-color sample.").waitFor();
      await viewer.getByText("Description by test").waitFor();
      await viewer
        .getByRole("button", { name: "Edit title for Slate" })
        .click();
      await viewer
        .getByRole("textbox", { name: "Photo title" })
        .fill("Blue slate");
      await viewer.getByRole("button", { name: "Save title" }).click();

      const renamedViewer = page.getByRole("dialog", { name: "Blue slate" });
      await expectFocus(
        renamedViewer.getByRole("button", {
          name: "Edit title for Blue slate",
        }),
      );
      await page.keyboard.press("Escape");
      await expectFocus(view("Blue slate"));
      await view("Blue slate").click();

      const deleteButton = renamedViewer.getByRole("button", {
        name: "Delete Blue slate",
      });
      await deleteButton.click();
      const confirm = page.getByRole("dialog", { name: "Delete photo?" });
      const cancel = confirm.getByRole("button", { name: "Cancel" });
      await expectFocus(cancel);
      await cancel.click();
      await expectFocus(deleteButton);
      await deleteButton.click();
      await confirm.getByRole("button", { name: "Delete photo" }).click();
      await expectFocus(page.getByRole("heading", { name: "Collection" }));

      await page.reload();
      await expectOrder(page, ["Amber", "Moss"]);
    } finally {
      await browser.close();
    }
  },
);
