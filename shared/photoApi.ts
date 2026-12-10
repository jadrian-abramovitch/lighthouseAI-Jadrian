import {
  validTitle,
  type PhotoUploadLimits,
  type SavedPhoto,
} from "./photos.js";

const MIN_POSITIVE_INTEGER = 1;
const MIN_ERROR_MESSAGE_LENGTH = 1;

export interface PhotoCollectionResponse {
  photos: SavedPhoto[];
  provider: string;
  providerConfigured: boolean;
  uploadLimits: PhotoUploadLimits;
}

export interface PhotoOrderRequest {
  ids: number[];
  expectedIds: number[];
}

export interface PhotoTitleRequest {
  title: string;
}

export interface ApiErrorResponse {
  error: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPositiveInteger(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= MIN_POSITIVE_INTEGER
  );
}

function isPhotoIdList(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.every(isPositiveInteger) &&
    new Set(value).size === value.length
  );
}

export function isPhotoOrderRequest(
  value: unknown,
): value is PhotoOrderRequest {
  return (
    isRecord(value) &&
    isPhotoIdList(value.ids) &&
    isPhotoIdList(value.expectedIds)
  );
}

export function isPhotoTitleRequest(
  value: unknown,
): value is PhotoTitleRequest {
  return isRecord(value) && validTitle(value.title);
}

export function isSavedPhoto(value: unknown): value is SavedPhoto {
  return (
    isRecord(value) &&
    isPositiveInteger(value.id) &&
    typeof value.title === "string" &&
    typeof value.caption === "string" &&
    typeof value.provider === "string" &&
    typeof value.createdAt === "string" &&
    Number.isFinite(Date.parse(value.createdAt))
  );
}

export function isPhotoCollectionResponse(
  value: unknown,
): value is PhotoCollectionResponse {
  return (
    isRecord(value) &&
    Array.isArray(value.photos) &&
    value.photos.every(isSavedPhoto) &&
    typeof value.provider === "string" &&
    typeof value.providerConfigured === "boolean" &&
    isRecord(value.uploadLimits) &&
    isPositiveInteger(value.uploadLimits.maxUploadMb) &&
    isPositiveInteger(value.uploadLimits.uploadTimeoutMs)
  );
}

export function isApiErrorResponse(value: unknown): value is ApiErrorResponse {
  return (
    isRecord(value) &&
    typeof value.error === "string" &&
    value.error.length >= MIN_ERROR_MESSAGE_LENGTH
  );
}

export function samePhotoOrder(
  first: readonly number[],
  second: readonly number[],
) {
  return (
    first.length === second.length &&
    first.every((id, index) => id === second[index])
  );
}
