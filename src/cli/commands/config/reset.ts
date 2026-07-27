import { displayPath, preferencesPath } from "@/local-data/paths.ts";
import { defaultPreferences, savePreferences } from "@/preferences/index.ts";

export const description = "Restore default preferences";

export async function resetConfig(): Promise<string> {
  await savePreferences(defaultPreferences);
  return `Reset ${displayPath(preferencesPath)} to the defaults.`;
}
