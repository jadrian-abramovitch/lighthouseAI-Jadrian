import { queryOptions, useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { SavedPhoto } from "../../shared/photos.js";
import { deletePhoto, loadPhotos, renamePhoto, savePhotoOrder, PhotoApiError } from "./api.js";

export const photoCollectionQuery = queryOptions({
  queryKey: ["photos", "collection"],
  queryFn: ({ signal }) => loadPhotos(signal),
  staleTime: 30_000,
});

export async function updateCachedPhotos(client: QueryClient, update: (photos: SavedPhoto[]) => SavedPhoto[]) {
  await client.cancelQueries(photoCollectionQuery);
  client.setQueryData(photoCollectionQuery.queryKey, current =>
    current && { ...current, photos: update(current.photos) });
}

export function useRenamePhoto() {
  const client = useQueryClient();
  return useMutation({
    mutationKey: ["photos", "rename"],
    mutationFn: ({ id, title }: { id: number; title: string }) => renamePhoto(id, title),
    onSuccess: updated => updateCachedPhotos(client, photos =>
      photos.map(photo => photo.id === updated.id ? updated : photo)),
  });
}

export function useDeletePhoto() {
  const client = useQueryClient();
  return useMutation({
    mutationKey: ["photos", "delete"],
    mutationFn: deletePhoto,
    onSuccess: (_, id) => updateCachedPhotos(client, photos => photos.filter(photo => photo.id !== id)),
  });
}

export function useReorderPhotos() {
  const client = useQueryClient();
  return useMutation({
    mutationKey: ["photos", "reorder"],
    mutationFn: savePhotoOrder,
    onSuccess: (_, { ids }) => {
      const ranks = new Map(ids.map((id, index) => [id, index]));
      return updateCachedPhotos(client, photos => [...photos].sort((first, second) =>
        (ranks.get(first.id) ?? -1) - (ranks.get(second.id) ?? -1)));
    },
    onError: async error => {
      if (error instanceof PhotoApiError && error.status === 409) {
        await client.invalidateQueries(photoCollectionQuery);
      }
    },
  });
}
