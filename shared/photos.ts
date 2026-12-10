const BYTES_PER_KILOBYTE = 1024;
const KILOBYTES_PER_MEGABYTE = 1024;
export const BYTES_PER_MB = BYTES_PER_KILOBYTE * KILOBYTES_PER_MEGABYTE;
export const PHOTO_HEADER_BYTE_COUNT = 8;
export const DEFAULT_MAX_UPLOAD_MB = 5;

export interface PhotoUploadLimits {
  maxUploadMb: number;
  uploadTimeoutMs: number;
}
export type PhotoMediaType = "image/jpeg" | "image/png";
export const MAX_TITLE_LENGTH = 120;
export const MIN_TITLE_LENGTH = 1;
export const MIN_PHOTOS_FOR_REORDER = 2;
export const MIN_UPLOADS_FOR_BATCH_RETRY = 2;
export const TITLE_ERROR = `Enter a single-line title of ${MIN_TITLE_LENGTH}–${MAX_TITLE_LENGTH} characters.`;

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const JPEG_SIGNATURE_PREFIX = [0xff, 0xd8, 0xff] as const;

export function validTitle(title: unknown): title is string {
  return (
    typeof title === "string" &&
    title.trim().length >= MIN_TITLE_LENGTH &&
    Array.from(title.trim()).length <= MAX_TITLE_LENGTH &&
    !/\p{Cc}/u.test(title.trim())
  );
}

export function photoMediaType(header: Uint8Array): PhotoMediaType | undefined {
  if (JPEG_SIGNATURE_PREFIX.every((byte, index) => header[index] === byte))
    return "image/jpeg";

  if (PNG_SIGNATURE.every((byte, index) => header[index] === byte))
    return "image/png";
}

export function unsupportedPhotoMessage(name?: string) {
  return `${name ? `“${name}”` : "This file"} isn’t a JPEG or PNG image. Export a copy as JPEG (.jpg) or PNG (.png), then choose that copy.`;
}

export interface SavedPhoto {
  id: number;
  title: string;
  caption: string;
  provider: string;
  createdAt: string;
}
