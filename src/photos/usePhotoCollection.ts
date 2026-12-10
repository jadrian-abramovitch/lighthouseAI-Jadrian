import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { UploadError, uploadPhoto, type SelectedFile } from "./api.js";
import { photoCollectionQuery, updateCachedPhotos } from "./queries.js";

const DISABLE_MUTATION_GARBAGE_COLLECTION_MS = 0;

export type UploadCard = SelectedFile &
  (
    | { status: "queued" | "sending" }
    | { status: "failed"; message: string; retryable: boolean }
  );

export function usePhotoCollection() {
  const query = useQuery(photoCollectionQuery);
  const client = useQueryClient();
  const [pending, setPending] = useState<UploadCard[]>([]);
  // Retain a card's React key when its preview becomes a saved photo.
  const cardKeys = useRef(new Map<number, string>());
  const photos = query.data?.photos ?? [];
  const uploadLimits = query.data?.uploadLimits;
  const savedCards = photos.map((photo) => ({
    photo,
    key: cardKeys.current.get(photo.id) ?? String(photo.id),
  }));
  const savedKeys = new Set(savedCards.map((card) => card.key));
  const cards = [
    ...pending.filter((card) => !savedKeys.has(card.key)),
    ...savedCards,
  ];
  const retryable = pending.filter(
    (card) => card.status === "failed" && card.retryable,
  );

  const { mutate } = useMutation({
    mutationKey: ["photos", "upload"],
    scope: { id: "photo-uploads" },
    gcTime: DISABLE_MUTATION_GARBAGE_COLLECTION_MS,
    mutationFn: ({
      item,
      timeoutMs,
    }: {
      item: SelectedFile;
      timeoutMs: number;
    }) => {
      setPending((current) =>
        current.map((card) =>
          card.key === item.key ? { ...item, status: "sending" } : card,
        ),
      );
      return uploadPhoto(item, timeoutMs);
    },
    onSuccess: async ({ photo: saved, replayed }, { item }) => {
      cardKeys.current.set(saved.id, item.key);
      await updateCachedPhotos(client, (current) => {
        if (current.some((photo) => photo.id === saved.id)) {
          return current.map((photo) =>
            photo.id === saved.id ? saved : photo,
          );
        }
        return [saved, ...current];
      });

      dismiss(item.key);
      // A replay can retrieve a photo saved before later uploads or reorders.
      if (replayed) await client.invalidateQueries(photoCollectionQuery);
    },
    onError: (error, { item }) => {
      setPending((current) =>
        current.map((card) =>
          card.key === item.key
            ? {
                ...item,
                status: "failed",
                message: error.message,
                retryable: !(error instanceof UploadError) || error.retryable,
              }
            : card,
        ),
      );
    },
  });

  function submit(files: SelectedFile[]) {
    if (!uploadLimits) return;
    const queued = [...files]
      .reverse()
      .map((item): UploadCard => ({ ...item, status: "queued" }));
    setPending((current) => [...queued, ...current]);
    for (const item of files)
      mutate({ item, timeoutMs: uploadLimits.uploadTimeoutMs });
  }

  function retry(files: SelectedFile[]) {
    if (!uploadLimits) return;
    const keys = new Set(files.map((item) => item.key));
    setPending((current) =>
      current.map((card) =>
        keys.has(card.key)
          ? {
              key: card.key,
              file: card.file,
              status: "queued",
            }
          : card,
      ),
    );
    for (const item of files)
      mutate({ item, timeoutMs: uploadLimits.uploadTimeoutMs });
  }

  function dismiss(key: string) {
    setPending((current) => current.filter((card) => card.key !== key));
  }

  return {
    cards,
    photos,
    retryable,
    uploadLimits,
    submit,
    retry,
    dismiss,
    provider: query.data?.provider ?? "",
    providerConfigured: query.data?.providerConfigured,
    loadError: query.isError && !query.data && !query.isFetching,
    reload: query.refetch,
  };
}
