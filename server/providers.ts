import type { CaptionProvider } from "./caption.js";
import { serverDefaults, type ServerConfig } from "./config.js";
import { createGeminiProvider } from "./gemini.js";

const demo: CaptionProvider = {
  id: "demo",
  async describe({ width, height, mediaType }) {
    const format = mediaType === "image/png" ? "PNG" : "JPEG";
    return `This ${format} image measures ${width} × ${height} pixels.`;
  },
};

export function selectProvider(
  config: Pick<
    ServerConfig,
    "captionProvider" | "captionProviderConfigured" | "gemini"
  > = serverDefaults,
): CaptionProvider {
  return config.captionProvider === "gemini"
    ? createGeminiProvider(config.gemini)
    : demo;
}
