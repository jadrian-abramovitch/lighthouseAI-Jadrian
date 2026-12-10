import { DEFAULT_MAX_UPLOAD_MB } from "../shared/photos.js";

export const serverDefaults = {
  bindHost: "127.0.0.1",
  port: 5173,
  photoDbPath: "data/photos.sqlite",
  captionProvider: "gemini" as "demo" | "gemini",
  captionProviderConfigured: false,
  captionTimeoutMs: 30_000,
  captionRetryMaxWaitMs: 2_000,
  maxUploadMb: DEFAULT_MAX_UPLOAD_MB,
  gemini: {
    apiKey: "",
    model: "gemini-3.5-flash-lite",
    maxOutputTokens: 256,
  },
};

export type ServerConfig = typeof serverDefaults;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  function text(name: string, fallback: string) {
    return env[name]?.trim() || fallback;
  }

  function integer(name: string, fallback: number, min: number, max: number) {
    const value = text(name, String(fallback));
    const number = Number(value);
    if (!/^\d+$/.test(value) || !Number.isSafeInteger(number) || number < min || number > max) {
      throw new Error(`${name} must be an integer from ${min} to ${max}.`);
    }
    return number;
  }

  const captionProvider = text("CAPTION_PROVIDER", serverDefaults.captionProvider);
  if (captionProvider !== "demo" && captionProvider !== "gemini") {
    throw new Error(`Unknown caption provider "${captionProvider}". Available providers: demo, gemini.`);
  }
  const gemini = {
    apiKey: text("GEMINI_API_KEY", serverDefaults.gemini.apiKey),
    model: text("GEMINI_MODEL", serverDefaults.gemini.model),
    maxOutputTokens: integer("GEMINI_MAX_OUTPUT_TOKENS", serverDefaults.gemini.maxOutputTokens, 1, 65_536),
  };
  const captionProviderConfigured = captionProvider === "demo" || Boolean(gemini.apiKey);
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(gemini.model)) {
    throw new Error("GEMINI_MODEL must be a Gemini model ID such as gemini-3.5-flash-lite.");
  }

  return {
    bindHost: text("BIND_HOST", serverDefaults.bindHost),
    port: integer("PORT", serverDefaults.port, 1, 65_535),
    photoDbPath: text("PHOTO_DB_PATH", serverDefaults.photoDbPath),
    captionProvider,
    captionProviderConfigured,
    captionTimeoutMs: integer("CAPTION_TIMEOUT_MS", serverDefaults.captionTimeoutMs, 1, 300_000),
    captionRetryMaxWaitMs: integer("CAPTION_RETRY_MAX_WAIT_MS", serverDefaults.captionRetryMaxWaitMs, 0, 60_000),
    maxUploadMb: integer("MAX_UPLOAD_MB", serverDefaults.maxUploadMb, 1, 12),
    gemini,
  };
}

export type PhotoApiConfig = Pick<ServerConfig,
  "maxUploadMb" | "captionTimeoutMs" | "captionRetryMaxWaitMs" | "captionProviderConfigured">;
