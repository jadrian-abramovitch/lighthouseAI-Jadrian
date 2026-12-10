import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { drizzle } from "drizzle-orm/node-sqlite";
import { migrateDatabase } from "./migrations.js";

export function openDatabase(filename: string) {
  if (filename !== ":memory:")
    mkdirSync(dirname(filename), { recursive: true });
  const client = new DatabaseSync(filename);
  const db = drizzle({ client });

  try {
    migrateDatabase(db);
  } catch (error) {
    client.close();
    throw error;
  }

  return { db, close: () => client.close() };
}

export type Database = ReturnType<typeof openDatabase>["db"];
