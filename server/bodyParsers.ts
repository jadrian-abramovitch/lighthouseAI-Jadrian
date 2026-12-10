import express, { type RequestHandler } from "express";
import { BYTES_PER_MB } from "../shared/photos.js";
import { RequestError } from "./httpErrors.js";

function withBodyErrors(parser: RequestHandler, malformed: string, oversized: string): RequestHandler {
  return (req, res, next) => parser(req, res, error => {
    if (!error) return next();
    if (error.type === "entity.too.large") return next(new RequestError(413, oversized));
    if (error.status >= 400 && error.status < 500) return next(new RequestError(error.status, malformed));
    next(error);
  });
}

export function jsonBody(limit: string, subject: string) {
  return withBodyErrors(express.json({ limit }),
    `Send valid JSON for the ${subject}.`,
    `The ${subject} request is too large.`);
}

export function photoBody(maxUploadMb: number) {
  return withBodyErrors(express.raw({ type: () => true, limit: maxUploadMb * BYTES_PER_MB, inflate: false }),
    "The upload could not be read.",
    `Choose a photo up to ${maxUploadMb} MB.`);
}
