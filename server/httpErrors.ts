import type { ErrorRequestHandler, Response } from "express";
import type { ApiErrorResponse } from "../shared/photoApi.js";
import { ProviderError } from "./caption.js";
import { PhotoInputError } from "./image.js";
import { UploadError } from "./uploadPhoto.js";
import {
  HTTP_STATUS_BAD_GATEWAY,
  HTTP_STATUS_CONFLICT,
  HTTP_STATUS_GATEWAY_TIMEOUT,
  HTTP_STATUS_GONE,
  HTTP_STATUS_INTERNAL_SERVER_ERROR,
  HTTP_STATUS_SERVICE_UNAVAILABLE,
  HTTP_STATUS_UNPROCESSABLE_ENTITY,
} from "../shared/httpStatus.js";

const NO_RETRY_TIMESTAMP = 0;
const MIN_RETRY_AFTER_SECONDS = 0;
const MILLISECONDS_PER_SECOND = 1_000;

export class RequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function captionRequestError(cause: unknown, res: Response): RequestError {
  if (cause instanceof Error && cause.name === "TimeoutError") {
    return new RequestError(
      HTTP_STATUS_GATEWAY_TIMEOUT,
      "The description took too long. You can retry this photo.",
    );
  }
  if (cause instanceof ProviderError) {
    switch (cause.kind) {
      case "busy": {
        const seconds = Math.max(
          MIN_RETRY_AFTER_SECONDS,
          Math.ceil(
            ((cause.retryAt ?? NO_RETRY_TIMESTAMP) - Date.now()) /
              MILLISECONDS_PER_SECOND,
          ),
        );
        if (seconds) res.set("Retry-After", String(seconds));
        return new RequestError(
          HTTP_STATUS_SERVICE_UNAVAILABLE,
          seconds
            ? `The caption provider is busy. Try again in ${seconds} seconds.`
            : "The caption provider is busy. Try again in a moment.",
        );
      }

      case "configuration":
        return new RequestError(
          HTTP_STATUS_BAD_GATEWAY,
          "Check the server’s caption provider settings and credentials before retrying.",
        );

      case "quota":
        return new RequestError(
          HTTP_STATUS_SERVICE_UNAVAILABLE,
          "The caption provider quota is exhausted. Retry when quota is available.",
        );

      case "rejected":
        return new RequestError(
          HTTP_STATUS_UNPROCESSABLE_ENTITY,
          "The caption provider could not accept this photo. Choose another image.",
        );
    }
  }
  return new RequestError(
    HTTP_STATUS_BAD_GATEWAY,
    "The description could not be generated. You can retry this photo.",
  );
}

function uploadRequestError(error: UploadError, res: Response): RequestError {
  switch (error.kind) {
    case "deleted":
      return new RequestError(
        HTTP_STATUS_GONE,
        "This upload was deleted. Select the photo again to add a new copy.",
      );
    case "key-mismatch":
      return new RequestError(
        HTTP_STATUS_CONFLICT,
        "This upload key belongs to another photo. Select the photo again.",
      );
    case "in-progress":
      return new RequestError(
        HTTP_STATUS_CONFLICT,
        "This upload is still running. Wait a moment and retry.",
      );
    case "caption-failed":
      return captionRequestError(error.cause, res);
    case "save-failed":
      console.error(
        "Photo save failed:",
        error.cause instanceof Error ? error.cause.name : "unknown error",
      );
      return new RequestError(
        HTTP_STATUS_INTERNAL_SERVER_ERROR,
        "The description was generated but could not be saved. Retrying may generate it again.",
      );
  }
}

export const handleApiError: ErrorRequestHandler<{}, ApiErrorResponse> = (
  err,
  _req,
  res,
  next,
) => {
  if (res.headersSent) return next(err);
  if (err instanceof UploadError) {
    const response = uploadRequestError(err, res);
    return res.status(response.status).json({ error: response.message });
  }

  if (err instanceof RequestError || err instanceof PhotoInputError)
    return res.status(err.status).json({ error: err.message });
  console.error("Photo request failed:", err.message);
  res
    .status(HTTP_STATUS_INTERNAL_SERVER_ERROR)
    .json({ error: "The photo journal could not be accessed. Try again." });
};
