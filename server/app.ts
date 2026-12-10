import express from "express";
import type { CaptionProvider } from "./caption.js";
import { serverDefaults, type PhotoApiConfig } from "./config.js";
import { handleApiError } from "./httpErrors.js";
import { createPhotoRouter } from "./photoRouter.js";
import type { PhotoRepository } from "./repositories/photos.js";
import { createUploadPhoto } from "./uploadPhoto.js";
import { HTTP_STATUS_NOT_FOUND } from "../shared/httpStatus.js";

export function createApp(
  store: PhotoRepository,
  provider: CaptionProvider,
  config: PhotoApiConfig = serverDefaults,
) {
  const app = express();
  app.disable("x-powered-by");
  const uploadPhoto = createUploadPhoto(store, provider, config);
  app.use(
    "/api/photos",
    createPhotoRouter(store, uploadPhoto, provider.id, config),
  );

  app.use("/api", (_req, res) =>
    res.status(HTTP_STATUS_NOT_FOUND).json({ error: "Endpoint not found." }),
  );

  app.use(handleApiError);
  return app;
}
