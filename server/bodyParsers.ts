import express, { type RequestHandler } from "express";
import { BYTES_PER_MB } from "../shared/photos.js";
import { RequestError } from "./httpErrors.js";
import {
  HTTP_STATUS_BAD_REQUEST,
  HTTP_STATUS_INTERNAL_SERVER_ERROR,
  HTTP_STATUS_PAYLOAD_TOO_LARGE,
} from "../shared/httpStatus.js";

function withBodyErrors(
  parser: RequestHandler,
  malformed: string,
  oversized: string,
): RequestHandler {
  return (req, res, next) =>
    parser(req, res, (error) => {
      if (!error) return next();

      if (error.type === "entity.too.large")
        return next(new RequestError(HTTP_STATUS_PAYLOAD_TOO_LARGE, oversized));
      if (
        error.status >= HTTP_STATUS_BAD_REQUEST &&
        error.status < HTTP_STATUS_INTERNAL_SERVER_ERROR
      )
        return next(new RequestError(error.status, malformed));

      next(error);
    });
}

export function jsonBody(limit: string, subject: string) {
  return withBodyErrors(
    express.json({ limit }),
    `Send valid JSON for the ${subject}.`,
    `The ${subject} request is too large.`,
  );
}

export function photoBody(maxUploadMb: number) {
  return withBodyErrors(
    express.raw({
      type: () => true,
      limit: maxUploadMb * BYTES_PER_MB,
      inflate: false,
    }),
    "The upload could not be read.",
    `Choose a photo up to ${maxUploadMb} MB.`,
  );
}
