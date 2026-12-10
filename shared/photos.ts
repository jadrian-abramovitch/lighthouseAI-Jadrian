export const BYTES_PER_MB = 1024 * 1024;
export const DEFAULT_MAX_UPLOAD_MB = 5;

export interface PhotoUploadLimits {
  maxUploadMb: number;
  uploadTimeoutMs: number;
}
export type PhotoMediaType = "image/jpeg" | "image/png";
export const MAX_TITLE_LENGTH = 120;
export const TITLE_ERROR = `Enter a single-line title of 1–${MAX_TITLE_LENGTH} characters.`;

export function validTitle(title: unknown): title is string {
  return typeof title === "string" && title.trim().length > 0 &&
    Array.from(title.trim()).length <= MAX_TITLE_LENGTH && !/\p{Cc}/u.test(title.trim());
}

const pngSignature = [137, 80, 78, 71, 13, 10, 26, 10];

export function photoMediaType(header: Uint8Array): PhotoMediaType | undefined {
  if (header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) return "image/jpeg";
  if (pngSignature.every((byte, index) => header[index] === byte)) return "image/png";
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
