import { Router, type RequestHandler } from "express";
import {
  HTTP_STATUS_BAD_REQUEST,
  HTTP_STATUS_CONFLICT,
  HTTP_STATUS_CREATED,
  HTTP_STATUS_NO_CONTENT,
  HTTP_STATUS_NOT_FOUND,
  HTTP_STATUS_OK,
  HTTP_STATUS_SERVICE_UNAVAILABLE,
} from "../shared/httpStatus.js";
import {
  isPhotoOrderRequest,
  isPhotoTitleRequest,
  type PhotoCollectionResponse,
} from "../shared/photoApi.js";
import {
  TITLE_ERROR,
  validTitle,
  type PhotoUploadLimits,
  type SavedPhoto,
} from "../shared/photos.js";
import { jsonBody, photoBody } from "./bodyParsers.js";
import type { PhotoApiConfig } from "./config.js";
import { RequestError } from "./httpErrors.js";
import { readPhoto } from "./image.js";
import type { PhotoRepository } from "./repositories/photos.js";
import type { UploadPhoto } from "./uploadPhoto.js";

const MIN_PHOTO_ID = 1;
const MAX_UPLOAD_KEY_LENGTH = 128;
const PHOTO_ORDER_BODY_LIMIT = "256kb";
const PHOTO_TITLE_BODY_LIMIT = "8kb";
const MIN_UPLOAD_TIMEOUT_MS = 60_000;
const UPLOAD_TIMEOUT_OVERHEAD_MS = 30_000;

function parseUploadTitle(encodedTitle?: string) {
  if (encodedTitle === undefined) return undefined;

  try {
    const title = decodeURIComponent(encodedTitle).trim();
    return validTitle(title) ? title : undefined;
  } catch {
    return undefined;
  }
}

function parsePhotoId(value: string) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < MIN_PHOTO_ID)
    throw new RequestError(HTTP_STATUS_NOT_FOUND, "Photo not found.");
  return id;
}

interface UploadLocals {
  uploadMetadata: { uploadKey?: string; title?: string };
}

export function createPhotoRouter(
  store: Omit<PhotoRepository, "findUpload" | "save">,
  uploadPhoto: UploadPhoto,
  providerId: string,
  config: PhotoApiConfig,
) {
  const router = Router();
  const uploadLimits: PhotoUploadLimits = {
    maxUploadMb: config.maxUploadMb,
    // Leave time for the upload and disk write in addition to the caption deadline.
    uploadTimeoutMs: Math.max(
      MIN_UPLOAD_TIMEOUT_MS,
      config.captionTimeoutMs + UPLOAD_TIMEOUT_OVERHEAD_MS,
    ),
  };

  router.get<{}, PhotoCollectionResponse>("/", (_req, res) =>
    res.json({
      photos: store.list(),
      provider: providerId,
      providerConfigured: config.captionProviderConfigured,
      uploadLimits,
    }),
  );

  router.put(
    "/order",
    jsonBody(PHOTO_ORDER_BODY_LIMIT, "photo order"),
    (req, res) => {
      const body: unknown = req.body;
      if (!isPhotoOrderRequest(body)) {
        throw new RequestError(
          HTTP_STATUS_BAD_REQUEST,
          "Send each photo ID once in both the starting and desired orders.",
        );
      }

      if (!store.reorder(body))
        throw new RequestError(
          HTTP_STATUS_CONFLICT,
          "The collection changed. Try again using the latest order.",
        );
      res.status(HTTP_STATUS_NO_CONTENT).end();
    },
  );

  router.patch<{ id: string }, SavedPhoto, unknown>(
    "/:id",
    jsonBody(PHOTO_TITLE_BODY_LIMIT, "photo title"),
    (req, res) => {
      const body = req.body;
      if (!isPhotoTitleRequest(body))
        throw new RequestError(HTTP_STATUS_BAD_REQUEST, TITLE_ERROR);

      const photo = store.rename(
        parsePhotoId(req.params.id),
        body.title.trim(),
      );
      if (!photo)
        throw new RequestError(HTTP_STATUS_NOT_FOUND, "Photo not found.");

      res.json(photo);
    },
  );

  router.get("/:id/image", (req, res) => {
    const photo = store.image(parsePhotoId(req.params.id));
    if (!photo)
      throw new RequestError(HTTP_STATUS_NOT_FOUND, "Photo not found.");

    res
      .set({
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-cache, private",
      })
      .type(photo.mediaType)
      .send(Buffer.from(photo.image));
  });

  router.delete("/:id", (req, res) => {
    store.remove(parsePhotoId(req.params.id));
    res.status(HTTP_STATUS_NO_CONTENT).end();
  });

  const validateUploadRequest: RequestHandler<
    {},
    SavedPhoto,
    Buffer,
    {},
    UploadLocals
  > = (req, res, next) => {
    if (!config.captionProviderConfigured) {
      return next(
        new RequestError(
          HTTP_STATUS_SERVICE_UNAVAILABLE,
          "Gemini is not configured. Set GEMINI_API_KEY in .env and restart Fieldnote.",
        ),
      );
    }

    const uploadKey = req.get("Idempotency-Key");
    if (
      uploadKey !== undefined &&
      (uploadKey.length > MAX_UPLOAD_KEY_LENGTH ||
        !/^[A-Za-z0-9_-]+$/.test(uploadKey))
    ) {
      return next(
        new RequestError(HTTP_STATUS_BAD_REQUEST, "Invalid upload key."),
      );
    }

    res.locals.uploadMetadata = {
      uploadKey,
      title: parseUploadTitle(req.get("Photo-Title")),
    };
    next();
  };

  router.post<{}, SavedPhoto, Buffer, {}, UploadLocals>(
    "/",
    validateUploadRequest,
    photoBody(config.maxUploadMb),
    async (req, res) => {
      const photo = await readPhoto(req.body);
      const { uploadKey, title } = res.locals.uploadMetadata;

      const result = await uploadPhoto({ photo, title, uploadKey });
      res
        .status(
          result.kind === "created" ? HTTP_STATUS_CREATED : HTTP_STATUS_OK,
        )
        .json(result.photo);
    },
  );
  return router;
}
