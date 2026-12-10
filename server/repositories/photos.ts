import { and, asc, desc, eq } from "drizzle-orm";
import {
  samePhotoOrder,
  type PhotoOrderRequest,
} from "../../shared/photoApi.js";
import type { PhotoMediaType, SavedPhoto } from "../../shared/photos.js";
import type { Database } from "../db/database.js";
import { photos } from "../db/schema.js";

const summary = {
  id: photos.id,
  title: photos.title,
  caption: photos.caption,
  provider: photos.provider,
  createdAt: photos.createdAt,
};

const EMPTY_IMAGE = Buffer.alloc(0);

function toSavedPhoto(
  row: Omit<SavedPhoto, "title"> & { title: string | null },
): SavedPhoto {
  return { ...row, title: row.title ?? `Photo ${row.id}` };
}

const active = eq(photos.deleted, false);
const collectionOrder = [asc(photos.sortPosition), desc(photos.id)];

interface SavePhotoInput {
  image: Buffer;
  mediaType: PhotoMediaType;
  caption: string;
  provider: string;
  uploadKey?: string;
  title?: string;
}

export function createPhotoRepository(db: Database) {
  return {
    save(photo: SavePhotoInput) {
      const row = db
        .insert(photos)
        .values({
          ...photo,
          createdAt: new Date().toISOString(),
        })
        .returning(summary)
        .get();
      return toSavedPhoto(row);
    },

    rename(id: number, title: string) {
      const row = db
        .update(photos)
        .set({ title })
        .where(and(eq(photos.id, id), active))
        .returning(summary)
        .get();
      return row && toSavedPhoto(row);
    },

    findUpload(key: string, bytes: Buffer) {
      const row = db
        .select({
          ...summary,
          deleted: photos.deleted,
          matches: eq(photos.image, bytes).mapWith(Boolean),
        })
        .from(photos)
        .where(eq(photos.uploadKey, key))
        .get();

      if (!row) return undefined;
      const { matches, deleted, ...photo } = row;
      return { ...toSavedPhoto(photo), matches, deleted };
    },

    remove(id: number) {
      // Keep the ID and retry key so a deleted photo cannot return through an upload retry.
      db.update(photos)
        .set({
          deleted: true,
          image: EMPTY_IMAGE,
          caption: "",
          title: null,
        })
        .where(and(eq(photos.id, id), active))
        .run();
    },

    list() {
      return db
        .select(summary)
        .from(photos)
        .where(active)
        .orderBy(...collectionOrder)
        .all()
        .map(toSavedPhoto);
    },

    reorder({ ids, expectedIds }: PhotoOrderRequest) {
      return db.transaction(
        (tx) => {
          const current = tx
            .select({ id: photos.id })
            .from(photos)
            .where(active)
            .orderBy(...collectionOrder)
            .all()
            .map((row) => row.id);
          const members = new Set(current);
          if (
            ids.length !== members.size ||
            !ids.every((id) => members.delete(id))
          )
            return false;

          if (samePhotoOrder(ids, current)) return true;
          if (!samePhotoOrder(expectedIds, current)) return false;

          ids.forEach((id, position) => {
            tx.update(photos)
              .set({ sortPosition: position })
              .where(eq(photos.id, id))
              .run();
          });
          return true;
        },
        { behavior: "immediate" },
      );
    },

    image(id: number) {
      return db
        .select({ image: photos.image, mediaType: photos.mediaType })
        .from(photos)
        .where(and(eq(photos.id, id), active))
        .get();
    },
  };
}

export type PhotoRepository = ReturnType<typeof createPhotoRepository>;
