import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseEnv } from "node:util";
import { loadConfig, serverDefaults } from "../server/config.js";

test("documented settings match the server defaults", () => {
  const example = parseEnv(
    readFileSync(new URL("../.env.example", import.meta.url), "utf8"),
  );
  assert.deepEqual(loadConfig(example), serverDefaults);
});

test("Gemini can start unconfigured so the app can show setup instructions", () => {
  const config = loadConfig({ CAPTION_PROVIDER: "gemini" });
  assert.equal(config.captionProvider, "gemini");
  assert.equal(config.gemini.apiKey, "");
});

test("environment overrides are typed and invalid values fail at startup", () => {
  const config = loadConfig({
    PORT: "9000",
    CAPTION_TIMEOUT_MS: "75000",
    CAPTION_RETRY_MAX_WAIT_MS: "0",
    MAX_UPLOAD_MB: "2",
    CAPTION_PROVIDER: "gemini",
    GEMINI_API_KEY: "test-key",
    GEMINI_MODEL: "custom-model",
    GEMINI_MAX_OUTPUT_TOKENS: "1024",
  });

  assert.equal(config.port, 9000);
  assert.equal(config.captionTimeoutMs, 75_000);
  assert.equal(config.captionRetryMaxWaitMs, 0);
  assert.equal(config.maxUploadMb, 2);
  assert.deepEqual(config.gemini, {
    apiKey: "test-key",
    model: "custom-model",
    maxOutputTokens: 1024,
  });

  for (const [name, value] of [
    ["PORT", "0"],
    ["CAPTION_TIMEOUT_MS", "-1"],
    ["MAX_UPLOAD_MB", "13"],
  ]) {
    assert.throws(() => loadConfig({ [name]: value }), new RegExp(name));
  }
});
