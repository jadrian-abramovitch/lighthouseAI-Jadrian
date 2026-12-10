import { setTimeout as delay } from "node:timers/promises";
import type { PhotoApiConfig } from "./config.js";
import type { PhotoMediaType } from "../shared/photos.js";

export const CAPTION_PROMPT =
  "Describe this photo in one or two sentences for someone who cannot see it. Focus on the main subject and visible details.";

export interface CaptionImage {
  bytes: Buffer;
  mediaType: PhotoMediaType;
  width: number;
  height: number;
}

export interface CaptionProvider {
  readonly id: string;
  describe(image: CaptionImage, prompt: string, signal: AbortSignal): Promise<string>;
}

// Adapters classify provider responses, including quota errors that also use HTTP 429.
export class ProviderError extends Error {
  readonly retryAt?: number;

  constructor(readonly kind: "busy" | "quota" | "configuration" | "rejected", retryAfter?: string | null) {
    super(`Caption provider reported ${kind}`);
    const header = retryAfter?.trim();
    if (header) {
      const timestamp = /^\d+$/.test(header) ? Date.now() + Number(header) * 1000 : Date.parse(header);
      if (Number.isFinite(timestamp)) this.retryAt = timestamp;
    }
  }
}

export async function describePhoto(provider: CaptionProvider, image: CaptionImage,
  { captionTimeoutMs, captionRetryMaxWaitMs }: Pick<PhotoApiConfig, "captionTimeoutMs" | "captionRetryMaxWaitMs">) {
  const controller = new AbortController();
  const expiresAt = Date.now() + captionTimeoutMs;
  let timer: NodeJS.Timeout | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error("The caption provider timed out.");
      error.name = "TimeoutError";
      reject(error);
      controller.abort(error);
    }, captionTimeoutMs);
  });

  async function generate() {
    const call = () => provider.describe(image, CAPTION_PROMPT, controller.signal);
    try {
      return await call();
    } catch (error) {
      if (!(error instanceof ProviderError) || error.kind !== "busy") throw error;
      const backoff = 300 + Math.floor(Math.random() * 300);
      const waitMs = Math.max(backoff, (error.retryAt ?? 0) - Date.now());
      if (waitMs > captionRetryMaxWaitMs || Date.now() + waitMs >= expiresAt) throw error;
      await delay(waitMs, undefined, { signal: controller.signal });
      if (Date.now() >= expiresAt) throw error;
      return call();
    }
  }

  try {
    const result = await Promise.race([generate(), deadline]);
    if (typeof result !== "string" || !result.trim()) throw new Error("Empty caption");
    return result.trim();
  } finally {
    clearTimeout(timer);
  }
}
