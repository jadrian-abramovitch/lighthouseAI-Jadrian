import assert from "node:assert/strict";
import { test } from "node:test";
import { ProviderError, type CaptionImage } from "../server/caption.js";
import { createGeminiProvider } from "../server/gemini.js";
import { loadConfig, serverDefaults } from "../server/config.js";

const testGemini = { ...serverDefaults.gemini, apiKey: "test-key" };

const image: CaptionImage = {
  bytes: Buffer.from("sample"),
  mediaType: "image/png",
  width: 2,
  height: 2,
};
const signal = new AbortController().signal;

test("Gemini sends verified bytes and returns only caption text", async () => {
  const provider = createGeminiProvider(testGemini, async (url, init) => {
    assert.match(String(url), /gemini-3\.5-flash-lite:generateContent$/);
    assert.equal(new Headers(init?.headers).get("x-goog-api-key"), "test-key");
    assert.equal(init?.signal, signal);
    const body = JSON.parse(String(init?.body));
    assert.deepEqual(body.generationConfig, {
      maxOutputTokens: testGemini.maxOutputTokens,
    });
    assert.deepEqual(body.contents[0].parts, [
      { text: "Caption this photo" },
      {
        inlineData: {
          mimeType: image.mediaType,
          data: image.bytes.toString("base64"),
        },
      },
    ]);
    return Response.json({
      candidates: [
        {
          finishReason: "STOP",
          content: {
            parts: [
              { thought: true, text: "Internal reasoning" },
              { text: "A caption." },
            ],
          },
        },
      ],
    });
  });

  assert.equal(
    await provider.describe(image, "Caption this photo", signal),
    "A caption.",
  );
});

test("alternate Gemini models use their default thinking settings", async () => {
  const provider = createGeminiProvider(
    { ...testGemini, model: "gemini-2.5-flash" },
    async (url, init) => {
      assert.match(String(url), /gemini-2\.5-flash:generateContent$/);
      const body = JSON.parse(String(init?.body));
      assert.deepEqual(body.generationConfig, {
        maxOutputTokens: testGemini.maxOutputTokens,
      });
      return Response.json({
        candidates: [{ content: { parts: [{ text: "A caption." }] } }],
      });
    },
  );

  assert.equal(await provider.describe(image, "Prompt", signal), "A caption.");
});

test("Gemini classifies provider errors and requires a configured key", async () => {
  assert.equal(loadConfig({ CAPTION_PROVIDER: "gemini" }).gemini.apiKey, "");

  for (const [status, headers, body, kind] of [
    [429, {}, {}, "quota"],
    [429, { "Retry-After": "2" }, {}, "busy"],
    [503, {}, {}, "busy"],
    [
      400,
      {},
      { error: { details: [{ reason: "API_KEY_INVALID" }] } },
      "configuration",
    ],
    [
      400,
      {},
      {
        error: {
          details: [
            {
              fieldViolations: [{ field: "generation_config.thinking_config" }],
            },
          ],
        },
      },
      "configuration",
    ],
    [
      400,
      {},
      {
        error: {
          details: [
            {
              fieldViolations: [
                { field: "contents[0].parts[1].inline_data.mime_type" },
              ],
            },
          ],
        },
      },
      "rejected",
    ],
    [413, {}, {}, "rejected"],
    [200, {}, { promptFeedback: { blockReason: "SAFETY" } }, "rejected"],
  ] as const) {
    const provider = createGeminiProvider(testGemini, async () =>
      Response.json(body, { status, headers }),
    );
    await assert.rejects(
      provider.describe(image, "Prompt", signal),
      (error: unknown) => error instanceof ProviderError && error.kind === kind,
    );
  }
});
