import { Router } from "express";
import { isPhotoOrderRequest, isPhotoTitleRequest, type PhotoCollectionResponse } from "../shared/photoApi.js";
import { TITLE_ERROR, validTitle, type PhotoUploadLimits, type SavedPhoto } from "../shared/photos.js";
import { jsonBody, photoBody } from "./bodyParsers.js";
import type { PhotoApiConfig } from "./config.js";
import { RequestError } from "./httpErrors.js";
import { readPhoto } from "./image.js";
import type { PhotoRepository } from "./repositories/photos.js";
import type { UploadPhoto } from "./uploadPhoto.js";

function parseUploadTitle(encodedTitle?: string) {
  if (encodedTitle === undefined) return undefined;

  let title: string;
  try {
    title = decodeURIComponent(encodedTitle).trim();
  } catch {
    throw new RequestError(400, TITLE_ERROR);
  }
  if (!validTitle(title)) throw new RequestError(400, TITLE_ERROR);
  return title;
}

function parsePhotoId(value: string) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) throw new RequestError(404, "Photo not found.");
  return id;
}

export function createPhotoRouter(store: Omit<PhotoRepository, "findUpload" | "save">, uploadPhoto: UploadPhoto, providerId: string, config: PhotoApiConfig) {
  const router = Router();
  const uploadLimits: PhotoUploadLimits = {
    maxUploadMb: config.maxUploadMb,
    // Leave time for the upload and disk write in addition to the caption deadline.
    uploadTimeoutMs: Math.max(60_000, config.captionTimeoutMs + 30_000),
  };
  router.get<{}, PhotoCollectionResponse>("/", (_req, res) => res.json({
    photos: store.list(),
    provider: providerId,
    providerConfigured: config.captionProviderConfigured,
    uploadLimits,
  }));
  router.put("/order", jsonBody("256kb", "photo order"), (req, res) => {
    const body: unknown = req.body;
    if (!isPhotoOrderRequest(body)) {
      throw new RequestError(400, "Send each photo ID once in both the starting and desired orders.");
    }
    if (!store.reorder(body)) throw new RequestError(409, "The collection changed. Try again using the latest order.");
    res.status(204).end();
  });
  router.patch<{ id: string }, SavedPhoto, unknown>("/:id", jsonBody("8kb", "photo title"), (req, res) => {
    const body = req.body;
    if (!isPhotoTitleRequest(body)) throw new RequestError(400, TITLE_ERROR);
    const photo = store.rename(parsePhotoId(req.params.id), body.title.trim());
    if (!photo) throw new RequestError(404, "Photo not found.");
    res.json(photo);
  });
  router.get("/:id/image", (req, res) => {
    const photo = store.image(parsePhotoId(req.params.id));
    if (!photo) throw new RequestError(404, "Photo not found.");
    res.set({ "X-Content-Type-Options": "nosniff", "Cache-Control": "no-cache, private" })
      .type(photo.mediaType).send(Buffer.from(photo.image));
  });
  router.delete("/:id", (req, res) => {
    store.remove(parsePhotoId(req.params.id));
    res.status(204).end();
  });
  router.post("/", photoBody(config.maxUploadMb), async (req, res) => {
    if (!config.captionProviderConfigured) {
      throw new RequestError(503, "Gemini is not configured. Set GEMINI_API_KEY in .env and restart Fieldnote.");
    }
    const photo = await readPhoto(req.body);
    const uploadKey = req.get("Idempotency-Key");
    if (uploadKey !== undefined && !/^[A-Za-z0-9_-]{1,128}$/.test(uploadKey)) {
      throw new RequestError(400, "Invalid upload key.");
    }
    const title = parseUploadTitle(req.get("Photo-Title"));
    const result = await uploadPhoto({ photo, title, uploadKey });
    res.status(result.kind === "created" ? 201 : 200).json(result.photo);
  });
  return router;
}
