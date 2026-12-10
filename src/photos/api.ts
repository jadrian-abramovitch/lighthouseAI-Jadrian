import {
  isApiErrorResponse,
  isPhotoCollectionResponse,
  isSavedPhoto,
  type PhotoCollectionResponse,
  type PhotoOrderRequest,
  type PhotoTitleRequest,
} from "../../shared/photoApi.js";
import { MAX_TITLE_LENGTH, type SavedPhoto } from "../../shared/photos.js";
import {
  HTTP_STATUS_BAD_REQUEST,
  HTTP_STATUS_GONE,
  HTTP_STATUS_OK,
  HTTP_STATUS_PAYLOAD_TOO_LARGE,
  HTTP_STATUS_UNPROCESSABLE_ENTITY,
  HTTP_STATUS_UNSUPPORTED_MEDIA_TYPE,
} from "../../shared/httpStatus.js";

export interface SelectedFile {
  key: string;
  file: File;
}

export class PhotoApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export class UploadError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
  }
}

const photosUrl = "/api/photos";
const METADATA_REQUEST_TIMEOUT_MS = 15_000;
const NON_RETRYABLE_UPLOAD_STATUSES = [
  HTTP_STATUS_BAD_REQUEST,
  HTTP_STATUS_GONE,
  HTTP_STATUS_PAYLOAD_TOO_LARGE,
  HTTP_STATUS_UNSUPPORTED_MEDIA_TYPE,
  HTTP_STATUS_UNPROCESSABLE_ENTITY,
];

export function photoImageUrl(id: number) {
  return `${photosUrl}/${id}/image`;
}

async function readJson(response: Response): Promise<unknown> {
  return response.json().catch(() => undefined);
}

async function requireOk(response: Response, fallback: string) {
  if (response.ok) return;
  const body = await readJson(response);
  throw new PhotoApiError(
    isApiErrorResponse(body) ? body.error : fallback,
    response.status,
  );
}

async function readResponse<T>(
  response: Response,
  isValid: (value: unknown) => value is T,
  fallback: string,
): Promise<T> {
  await requireOk(response, fallback);
  const body = await readJson(response);
  if (!isValid(body)) throw new Error(fallback);
  return body;
}

export async function loadPhotos(
  signal: AbortSignal,
): Promise<PhotoCollectionResponse> {
  const response = await fetch(photosUrl, {
    signal: AbortSignal.any([
      signal,
      AbortSignal.timeout(METADATA_REQUEST_TIMEOUT_MS),
    ]),
  });
  return readResponse(
    response,
    isPhotoCollectionResponse,
    "Couldn’t load your collection.",
  );
}

export async function renamePhoto(
  id: number,
  title: string,
): Promise<SavedPhoto> {
  const body: PhotoTitleRequest = { title };
  const response = await fetch(`${photosUrl}/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(METADATA_REQUEST_TIMEOUT_MS),
  }).catch(() => {
    throw new Error(
      "Couldn’t confirm the title change. Check your connection and try saving again.",
    );
  });
  return readResponse(
    response,
    isSavedPhoto,
    "Couldn’t save the title. Try again.",
  );
}

export async function deletePhoto(id: number) {
  const response = await fetch(`${photosUrl}/${id}`, {
    method: "DELETE",
    signal: AbortSignal.timeout(METADATA_REQUEST_TIMEOUT_MS),
  }).catch(() => {
    throw new Error(
      "Couldn’t confirm the deletion. Check your connection and try again.",
    );
  });
  await requireOk(response, "Couldn’t delete the photo. Try again.");
}

export async function savePhotoOrder(order: PhotoOrderRequest) {
  const response = await fetch(`${photosUrl}/order`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(order),
    signal: AbortSignal.timeout(METADATA_REQUEST_TIMEOUT_MS),
  }).catch(() => {
    throw new Error(
      "Couldn’t confirm the photo order. Check your connection and try again.",
    );
  });
  await requireOk(response, "Couldn’t save the photo order. Try again.");
}

export async function uploadPhoto(
  { key, file }: SelectedFile,
  timeoutMs: number,
): Promise<{ photo: SavedPhoto; replayed: boolean }> {
  try {
    const stem = file.name
      .replace(/\.[^.]+$/, "")
      .replace(/\p{Cc}/gu, " ")
      .trim();
    const title = Array.from(stem).slice(0, MAX_TITLE_LENGTH).join("");
    const response = await fetch(photosUrl, {
      method: "POST",
      body: file,
      headers: {
        "Idempotency-Key": key,
        ...(title && { "Photo-Title": encodeURIComponent(title) }),
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const photo = await readResponse(
      response,
      isSavedPhoto,
      "The upload failed. Try again.",
    );
    return { photo, replayed: response.status === HTTP_STATUS_OK };
  } catch (error) {
    if (error instanceof PhotoApiError) {
      throw new UploadError(
        error.message,
        !NON_RETRYABLE_UPLOAD_STATUSES.includes(error.status),
      );
    }
    throw new UploadError(
      "Couldn’t confirm the save. The photo may already be in your collection. Retry to check.",
      true,
    );
  }
}
