import { sql } from "drizzle-orm";
import type { Database } from "./database.js";

const migrations = [
  // Adopt the pre-ORM journal in place. Older builds added these columns individually.
  (db: Pick<Database, "run" | "all">) => {
    db.run(sql`CREATE TABLE IF NOT EXISTS photos (
      id INTEGER PRIMARY KEY,
      image BLOB NOT NULL,
      mediaType TEXT NOT NULL,
      caption TEXT NOT NULL,
      provider TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      uploadKey TEXT,
      title TEXT,
      deleted INTEGER NOT NULL DEFAULT 0,
      sortPosition INTEGER
    )`);

    // Add columns that were introduced after the first SQLite schema.
    const columns = new Set(
      db
        .all<{
          name: string;
        }>(sql`SELECT name FROM pragma_table_info('photos')`)
        .map((column) => column.name),
    );
    const legacyColumns = {
      uploadKey: sql`ALTER TABLE photos ADD COLUMN uploadKey TEXT`,
      title: sql`ALTER TABLE photos ADD COLUMN title TEXT`,
      deleted: sql`ALTER TABLE photos ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0`,
      sortPosition: sql`ALTER TABLE photos ADD COLUMN sortPosition INTEGER`,
    };

    for (const [name, statement] of Object.entries(legacyColumns)) {
      if (!columns.has(name)) db.run(statement);
    }
    db.run(
      sql`CREATE UNIQUE INDEX IF NOT EXISTS photos_upload_key ON photos(uploadKey) WHERE uploadKey IS NOT NULL`,
    );
  },
];

export function migrateDatabase(db: Database) {
  db.transaction(
    (tx) => {
      const version =
        tx.get<{ user_version: number }>(sql`PRAGMA user_version`)
          ?.user_version ?? 0;

      if (version > migrations.length) {
        throw new Error(
          "This journal was created by a newer version of Fieldnote.",
        );
      }

      // Apply remaining migrations and record the resulting schema version.
      for (const migration of migrations.slice(version)) migration(tx);
      if (version !== migrations.length) {
        // SQLite PRAGMAs cannot take bound parameters. The value comes from this migration list.
        tx.run(
          sql`PRAGMA user_version = ${sql.raw(String(migrations.length))}`,
        );
      }
    },
    { behavior: "immediate" },
  );
}
