import sharp from "sharp";
import { photoMediaType, unsupportedPhotoMessage } from "../shared/photos.js";
import {
  HTTP_STATUS_BAD_REQUEST,
  HTTP_STATUS_UNSUPPORTED_MEDIA_TYPE,
} from "../shared/httpStatus.js";
import type { CaptionImage } from "./caption.js";

const VALIDATION_PREVIEW_SIZE = 32;

export class PhotoInputError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function readPhoto(bytes: Buffer): Promise<CaptionImage> {
  if (!Buffer.isBuffer(bytes) || !bytes.length)
    throw new PhotoInputError(
      "The upload is empty. Choose a JPEG or PNG photo.",
      HTTP_STATUS_BAD_REQUEST,
    );
  const mediaType = photoMediaType(bytes);
  if (!mediaType)
    throw new PhotoInputError(
      unsupportedPhotoMessage(),
      HTTP_STATUS_UNSUPPORTED_MEDIA_TYPE,
    );

  const decoder = sharp(bytes, { failOn: "warning" });
  try {
    const { width, height, format } = await decoder.metadata();

    if (`image/${format}` !== mediaType) throw new Error("Invalid image data");

    // Decode a small preview to catch broken image data before a provider is called.
    await decoder
      .resize(VALIDATION_PREVIEW_SIZE, VALIDATION_PREVIEW_SIZE, {
        fit: "inside",
      })
      .raw()
      .toBuffer();
    return { bytes, mediaType, width, height };
  } catch {
    throw new PhotoInputError(
      "This photo could not be read. It may be damaged or incomplete. Export a fresh copy or choose another photo.",
      HTTP_STATUS_UNSUPPORTED_MEDIA_TYPE,
    );
  }
}
