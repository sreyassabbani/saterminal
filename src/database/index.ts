import { mkdirSync } from "node:fs";
import { stat } from "node:fs/promises";
import { dirname } from "node:path";
import { Database } from "bun:sqlite";
import { dataDirectory, databasePath } from "@/local-data/paths.ts";
import { migrate } from "@/database/migrations.ts";

const connections = new Map<string, Database>();

export function openDatabase(path = databasePath): Database {
  const existing = connections.get(path);
  if (existing) return existing;
  mkdirSync(dirname(path), { recursive: true });
  const database = new Database(path);
  database.exec("pragma journal_mode = WAL; pragma foreign_keys = ON; pragma busy_timeout = 5000;");
  migrate(database);
  connections.set(path, database);
  return database;
}

export function usingDatabase<T>(path: string, work: (database: Database) => T): T {
  return work(openDatabase(path));
}

export function closeDatabase(path = databasePath): void {
  connections.get(path)?.close();
  connections.delete(path);
}

export function closeAllDatabases(): void {
  for (const path of [...connections.keys()]) closeDatabase(path);
}

process.on("exit", closeAllDatabases);

export function ensureDatabase(path = databasePath): void {
  usingDatabase(path, () => {});
}

export async function dataDirectoryExists(path = dataDirectory): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}
