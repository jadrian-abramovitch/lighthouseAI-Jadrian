import type { ErrorRequestHandler, Response } from "express";
import type { ApiErrorResponse } from "../shared/photoApi.js";
import { ProviderError } from "./caption.js";
import { PhotoInputError } from "./image.js";
import { UploadError } from "./uploadPhoto.js";

export class RequestError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

function captionRequestError(cause: unknown, res: Response): RequestError {
  if (cause instanceof Error && cause.name === "TimeoutError") {
    return new RequestError(504, "The description took too long. You can retry this photo.");
  }
  if (cause instanceof ProviderError) {
    switch (cause.kind) {
      case "busy": {
        const seconds = Math.max(0, Math.ceil(((cause.retryAt ?? 0) - Date.now()) / 1000));
        if (seconds) res.set("Retry-After", String(seconds));
        return new RequestError(503, seconds
          ? `The caption provider is busy. Try again in ${seconds} seconds.`
          : "The caption provider is busy. Try again in a moment.");
      }
      case "configuration":
        return new RequestError(502, "Check the server’s caption provider settings and credentials before retrying.");
      case "quota":
        return new RequestError(503, "The caption provider quota is exhausted. Retry when quota is available.");
      case "rejected":
        return new RequestError(422, "The caption provider could not accept this photo. Choose another image.");
    }
  }
  return new RequestError(502, "The description could not be generated. You can retry this photo.");
}

function uploadRequestError(error: UploadError, res: Response): RequestError {
  switch (error.kind) {
    case "deleted":
      return new RequestError(410, "This upload was deleted. Select the photo again to add a new copy.");
    case "key-mismatch":
      return new RequestError(409, "This upload key belongs to another photo. Select the photo again.");
    case "in-progress":
      return new RequestError(409, "This upload is still running. Wait a moment and retry.");
    case "caption-failed":
      return captionRequestError(error.cause, res);
    case "save-failed":
      console.error("Photo save failed:", error.cause instanceof Error ? error.cause.name : "unknown error");
      return new RequestError(500, "The description was generated but could not be saved. Retrying may generate it again.");
  }
}

export const handleApiError: ErrorRequestHandler<{}, ApiErrorResponse> = (err, _req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof UploadError) {
    const response = uploadRequestError(err, res);
    return res.status(response.status).json({ error: response.message });
  }
  if (err instanceof RequestError || err instanceof PhotoInputError) return res.status(err.status).json({ error: err.message });
  console.error("Photo request failed:", err.message);
  res.status(500).json({ error: "The photo journal could not be accessed. Try again." });
};
