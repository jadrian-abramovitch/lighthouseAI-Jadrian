import { DEFAULT_MAX_UPLOAD_MB } from "../shared/photos.js";

const MIN_PORT = 1;
const MAX_PORT = 65_535;
const MIN_GEMINI_OUTPUT_TOKENS = 1;
const MAX_GEMINI_OUTPUT_TOKENS = 65_536;
const MIN_CAPTION_TIMEOUT_MS = 1;
const MAX_CAPTION_TIMEOUT_MS = 300_000;
const MIN_CAPTION_RETRY_WAIT_MS = 0;
const MAX_CAPTION_RETRY_WAIT_MS = 60_000;
const MIN_UPLOAD_MB = 1;
const MAX_UPLOAD_MB = 12;
const DEFAULT_SERVER_PORT = 5173;
const DEFAULT_CAPTION_TIMEOUT_MS = 30_000;
const DEFAULT_CAPTION_RETRY_MAX_WAIT_MS = 2_000;
const DEFAULT_GEMINI_MAX_OUTPUT_TOKENS = 256;

export const serverDefaults = {
  bindHost: "127.0.0.1",
  port: DEFAULT_SERVER_PORT,
  photoDbPath: "data/photos.sqlite",
  captionProvider: "gemini" as "demo" | "gemini",
  captionProviderConfigured: false,
  captionTimeoutMs: DEFAULT_CAPTION_TIMEOUT_MS,
  captionRetryMaxWaitMs: DEFAULT_CAPTION_RETRY_MAX_WAIT_MS,
  maxUploadMb: DEFAULT_MAX_UPLOAD_MB,
  gemini: {
    apiKey: "",
    model: "gemini-3.5-flash-lite",
    maxOutputTokens: DEFAULT_GEMINI_MAX_OUTPUT_TOKENS,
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
    if (
      !/^\d+$/.test(value) ||
      !Number.isSafeInteger(number) ||
      number < min ||
      number > max
    ) {
      throw new Error(`${name} must be an integer from ${min} to ${max}.`);
    }
    return number;
  }

  // Validate the provider before resolving provider-specific credentials.
  const captionProvider = text(
    "CAPTION_PROVIDER",
    serverDefaults.captionProvider,
  );
  if (captionProvider !== "demo" && captionProvider !== "gemini") {
    throw new Error(
      `Unknown caption provider "${captionProvider}". Available providers: demo, gemini.`,
    );
  }

  const gemini = {
    apiKey: text("GEMINI_API_KEY", serverDefaults.gemini.apiKey),
    model: text("GEMINI_MODEL", serverDefaults.gemini.model),
    maxOutputTokens: integer(
      "GEMINI_MAX_OUTPUT_TOKENS",
      serverDefaults.gemini.maxOutputTokens,
      MIN_GEMINI_OUTPUT_TOKENS,
      MAX_GEMINI_OUTPUT_TOKENS,
    ),
  };
  const captionProviderConfigured =
    captionProvider === "demo" || Boolean(gemini.apiKey);

  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(gemini.model)) {
    throw new Error(
      "GEMINI_MODEL must be a Gemini model ID such as gemini-3.5-flash-lite.",
    );
  }

  // Return one validated configuration object for the whole server.
  return {
    bindHost: text("BIND_HOST", serverDefaults.bindHost),
    port: integer("PORT", serverDefaults.port, MIN_PORT, MAX_PORT),
    photoDbPath: text("PHOTO_DB_PATH", serverDefaults.photoDbPath),
    captionProvider,
    captionProviderConfigured,
    captionTimeoutMs: integer(
      "CAPTION_TIMEOUT_MS",
      serverDefaults.captionTimeoutMs,
      MIN_CAPTION_TIMEOUT_MS,
      MAX_CAPTION_TIMEOUT_MS,
    ),
    captionRetryMaxWaitMs: integer(
      "CAPTION_RETRY_MAX_WAIT_MS",
      serverDefaults.captionRetryMaxWaitMs,
      MIN_CAPTION_RETRY_WAIT_MS,
      MAX_CAPTION_RETRY_WAIT_MS,
    ),
    maxUploadMb: integer(
      "MAX_UPLOAD_MB",
      serverDefaults.maxUploadMb,
      MIN_UPLOAD_MB,
      MAX_UPLOAD_MB,
    ),
    gemini,
  };
}

export type PhotoApiConfig = Pick<
  ServerConfig,
  | "maxUploadMb"
  | "captionTimeoutMs"
  | "captionRetryMaxWaitMs"
  | "captionProviderConfigured"
>;
