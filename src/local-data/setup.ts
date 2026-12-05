import { ensureDatabase } from "@/database/index.ts";
import { databasePath, preferencesPath } from "@/local-data/paths.ts";
import { ensurePreferences } from "@/preferences/index.ts";

export async function ensureLocalData(database = databasePath, preferences = preferencesPath): Promise<void> {
  ensureDatabase(database);
  await ensurePreferences(preferences);
}
