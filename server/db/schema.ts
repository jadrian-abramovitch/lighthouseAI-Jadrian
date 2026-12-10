import { isNotNull } from "drizzle-orm";
import {
  blob,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import type { PhotoMediaType } from "../../shared/photos.js";

export const photos = sqliteTable(
  "photos",
  {
    id: integer("id").primaryKey(),
    image: blob("image", { mode: "buffer" }).notNull(),
    mediaType: text("mediaType").$type<PhotoMediaType>().notNull(),
    caption: text("caption").notNull(),
    provider: text("provider").notNull(),
    createdAt: text("createdAt").notNull(),
    uploadKey: text("uploadKey"),
    title: text("title"),
    deleted: integer("deleted", { mode: "boolean" }).notNull().default(false),
    sortPosition: integer("sortPosition"),
  },
  (table) => [
    uniqueIndex("photos_upload_key")
      .on(table.uploadKey)
      .where(isNotNull(table.uploadKey)),
  ],
);
