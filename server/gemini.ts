import { ProviderError, type CaptionProvider } from "./caption.js";
import { serverDefaults, type ServerConfig } from "./config.js";
import {
  HTTP_STATUS_BAD_REQUEST,
  HTTP_STATUS_FORBIDDEN,
  HTTP_STATUS_NOT_FOUND,
  HTTP_STATUS_PAYLOAD_TOO_LARGE,
  HTTP_STATUS_SERVICE_UNAVAILABLE,
  HTTP_STATUS_TOO_MANY_REQUESTS,
  HTTP_STATUS_UNAUTHORIZED,
} from "../shared/httpStatus.js";

const GEMINI_API_BASE_URL =
  "https://generativelanguage.googleapis.com/v1beta/models";

interface GeminiResponse {
  error?: {
    status?: string;
    details?: { reason?: string; fieldViolations?: { field?: string }[] }[];
  };
  promptFeedback?: { blockReason?: string };
  candidates?: {
    finishReason?: string;
    content?: { parts?: { text?: string; thought?: boolean }[] };
  }[];
}

function checkResponse(response: Response, data: GeminiResponse | null) {
  const retryAfter = response.headers.get("Retry-After");
  if (
    response.status === HTTP_STATUS_SERVICE_UNAVAILABLE ||
    (response.status === HTTP_STATUS_TOO_MANY_REQUESTS && retryAfter)
  ) {
    throw new ProviderError("busy", retryAfter);
  }

  if (response.status === HTTP_STATUS_TOO_MANY_REQUESTS)
    throw new ProviderError("quota");

  const credentialError = data?.error?.details?.some((detail) =>
    detail.reason?.startsWith("API_KEY_"),
  );
  if (
    credentialError ||
    data?.error?.status === "FAILED_PRECONDITION" ||
    [
      HTTP_STATUS_UNAUTHORIZED,
      HTTP_STATUS_FORBIDDEN,
      HTTP_STATUS_NOT_FOUND,
    ].includes(response.status)
  ) {
    throw new ProviderError("configuration");
  }

  if (response.status === HTTP_STATUS_PAYLOAD_TOO_LARGE)
    throw new ProviderError("rejected");

  if (response.status === HTTP_STATUS_BAD_REQUEST) {
    const imageError = data?.error?.details?.some((detail) =>
      detail.fieldViolations?.some((violation) =>
        /inline_?data|mime_?type/i.test(violation.field ?? ""),
      ),
    );
    throw new ProviderError(imageError ? "rejected" : "configuration");
  }

  if (!response.ok)
    throw new Error(`Gemini request failed (HTTP ${response.status}).`);
}

export function createGeminiProvider(
  { apiKey, model, maxOutputTokens }: ServerConfig["gemini"],
  request = fetch,
): CaptionProvider {
  const endpoint = `${GEMINI_API_BASE_URL}/${model}:generateContent`;
  return {
    id: "gemini",
    async describe(image, prompt, signal) {
      const response = await request(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        redirect: "error",
        signal,
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                {
                  inlineData: {
                    mimeType: image.mediaType,
                    data: image.bytes.toString("base64"),
                  },
                },
              ],
            },
          ],
          generationConfig: {
            maxOutputTokens,
          },
        }),
      });
      const data: GeminiResponse | null = await response
        .json()
        .catch(() => null);

      checkResponse(response, data);
      const candidate = data?.candidates?.[0];
      if (
        data?.promptFeedback?.blockReason ||
        candidate?.finishReason === "SAFETY"
      ) {
        throw new ProviderError("rejected");
      }
      if (candidate?.finishReason && candidate.finishReason !== "STOP") {
        throw new Error("Gemini did not finish the caption.");
      }

      return (
        candidate?.content?.parts
          ?.filter((part) => !part.thought)
          .map((part) => part.text)
          .join("") ?? ""
      );
    },
  };
}
