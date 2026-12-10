import { ProviderError, type CaptionProvider } from "./caption.js";
import { serverDefaults, type ServerConfig } from "./config.js";

interface GeminiResponse {
  error?: { status?: string; details?: { reason?: string; fieldViolations?: { field?: string }[] }[] };
  promptFeedback?: { blockReason?: string };
  candidates?: {
    finishReason?: string;
    content?: { parts?: { text?: string; thought?: boolean }[] };
  }[];
}

function checkResponse(response: Response, data: GeminiResponse | null) {
  const retryAfter = response.headers.get("Retry-After");
  if (response.status === 503 || (response.status === 429 && retryAfter)) {
    throw new ProviderError("busy", retryAfter);
  }
  if (response.status === 429) throw new ProviderError("quota");

  const credentialError = data?.error?.details?.some(detail => detail.reason?.startsWith("API_KEY_"));
  if (credentialError || data?.error?.status === "FAILED_PRECONDITION" || [401, 403, 404].includes(response.status)) {
    throw new ProviderError("configuration");
  }
  if (response.status === 413) throw new ProviderError("rejected");
  if (response.status === 400) {
    const imageError = data?.error?.details?.some(detail =>
      detail.fieldViolations?.some(violation => /inline_?data|mime_?type/i.test(violation.field ?? "")));
    throw new ProviderError(imageError ? "rejected" : "configuration");
  }
  if (!response.ok) throw new Error(`Gemini request failed (HTTP ${response.status}).`);
}

export function createGeminiProvider({ apiKey, model, maxOutputTokens }: ServerConfig["gemini"], request = fetch): CaptionProvider {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  return {
    id: "gemini",
    async describe(image, prompt, signal) {
      const response = await request(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        redirect: "error",
        signal,
        body: JSON.stringify({
          contents: [{ parts: [
            { text: prompt },
            { inlineData: { mimeType: image.mediaType, data: image.bytes.toString("base64") } },
          ] }],
          generationConfig: {
            maxOutputTokens,
          },
        }),
      });
      const data: GeminiResponse | null = await response.json().catch(() => null);
      checkResponse(response, data);
      const candidate = data?.candidates?.[0];
      if (data?.promptFeedback?.blockReason || candidate?.finishReason === "SAFETY") {
        throw new ProviderError("rejected");
      }
      if (candidate?.finishReason && candidate.finishReason !== "STOP") {
        throw new Error("Gemini did not finish the caption.");
      }
      return candidate?.content?.parts?.filter(part => !part.thought).map(part => part.text).join("") ?? "";
    },
  };
}
