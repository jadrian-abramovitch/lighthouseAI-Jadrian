import type { SavedPhoto } from "../shared/photos.js";
import {
  describePhoto,
  type CaptionImage,
  type CaptionProvider,
} from "./caption.js";
import type { PhotoApiConfig } from "./config.js";
import type { PhotoRepository } from "./repositories/photos.js";

interface UploadInput {
  photo: CaptionImage;
  uploadKey?: string;
  title?: string;
}

type UploadResult = { kind: "created" | "replayed"; photo: SavedPhoto };
type UploadFailure =
  | "deleted"
  | "key-mismatch"
  | "in-progress"
  | "caption-failed"
  | "save-failed";

export class UploadError extends Error {
  constructor(
    readonly kind: UploadFailure,
    cause?: unknown,
  ) {
    super(`Photo upload failed (${kind}).`, { cause });
  }
}

export function createUploadPhoto(
  store: Pick<PhotoRepository, "findUpload" | "save">,
  provider: CaptionProvider,
  timing: Pick<PhotoApiConfig, "captionTimeoutMs" | "captionRetryMaxWaitMs">,
) {
  const activeUploads = new Set<string>();

  return async function uploadPhoto({
    photo,
    uploadKey,
    title,
  }: UploadInput): Promise<UploadResult> {
    if (uploadKey !== undefined) {
      const saved = store.findUpload(uploadKey, photo.bytes);

      if (saved) {
        const { matches, deleted, ...entry } = saved;
        if (deleted) throw new UploadError("deleted");
        if (!matches) throw new UploadError("key-mismatch");
        return { kind: "replayed", photo: entry };
      }
      if (activeUploads.has(uploadKey)) throw new UploadError("in-progress");

      activeUploads.add(uploadKey);
    }

    try {
      const caption = await describePhoto(provider, photo, timing).catch(
        (error) => {
          throw new UploadError("caption-failed", error);
        },
      );

      try {
        const saved = store.save({
          image: photo.bytes,
          mediaType: photo.mediaType,
          caption,
          provider: provider.id,
          uploadKey,
          title,
        });
        return { kind: "created", photo: saved };
      } catch (error) {
        // Captioning succeeded, so translate only persistence failures here.
        throw new UploadError("save-failed", error);
      }
    } finally {
      if (uploadKey !== undefined) activeUploads.delete(uploadKey);
    }
  };
}

export type UploadPhoto = ReturnType<typeof createUploadPhoto>;
