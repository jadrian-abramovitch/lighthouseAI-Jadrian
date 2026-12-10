import {
  queryOptions,
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import type { SavedPhoto } from "../../shared/photos.js";
import { HTTP_STATUS_CONFLICT } from "../../shared/httpStatus.js";
import {
  deletePhoto,
  loadPhotos,
  renamePhoto,
  savePhotoOrder,
  PhotoApiError,
} from "./api.js";

const PHOTO_COLLECTION_STALE_TIME_MS = 30_000;
const UNRANKED_POSITION = -1;

export const photoCollectionQuery = queryOptions({
  queryKey: ["photos", "collection"],
  queryFn: ({ signal }) => loadPhotos(signal),
  staleTime: PHOTO_COLLECTION_STALE_TIME_MS,
});

export async function updateCachedPhotos(
  client: QueryClient,
  update: (photos: SavedPhoto[]) => SavedPhoto[],
) {
  await client.cancelQueries(photoCollectionQuery);
  client.setQueryData(
    photoCollectionQuery.queryKey,
    (current) => current && { ...current, photos: update(current.photos) },
  );
}

export function useRenamePhoto() {
  const client = useQueryClient();
  return useMutation({
    mutationKey: ["photos", "rename"],
    mutationFn: ({ id, title }: { id: number; title: string }) =>
      renamePhoto(id, title),
    onSuccess: (updated) =>
      updateCachedPhotos(client, (photos) =>
        photos.map((photo) => (photo.id === updated.id ? updated : photo)),
      ),
  });
}

export function useDeletePhoto() {
  const client = useQueryClient();
  return useMutation({
    mutationKey: ["photos", "delete"],
    mutationFn: deletePhoto,
    onSuccess: (_, id) =>
      updateCachedPhotos(client, (photos) =>
        photos.filter((photo) => photo.id !== id),
      ),
  });
}

export function useReorderPhotos() {
  const client = useQueryClient();
  return useMutation({
    mutationKey: ["photos", "reorder"],
    mutationFn: savePhotoOrder,
    onSuccess: (_, { ids }) => {
      const ranks = new Map(ids.map((id, index) => [id, index]));
      return updateCachedPhotos(client, (photos) =>
        [...photos].sort(
          (first, second) =>
            (ranks.get(first.id) ?? UNRANKED_POSITION) -
            (ranks.get(second.id) ?? UNRANKED_POSITION),
        ),
      );
    },
    onError: async (error) => {
      if (
        error instanceof PhotoApiError &&
        error.status === HTTP_STATUS_CONFLICT
      ) {
        await client.invalidateQueries(photoCollectionQuery);
      }
    },
  });
}
