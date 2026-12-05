import { homedir } from "node:os";
import { isAbsolute, join, sep } from "node:path";

function resolveDirectory(base: string | undefined, fallback: string): string {
  return join(base && isAbsolute(base) ? base : fallback, "saterminal");
}

const home = homedir();
export const dataDirectory = resolveDirectory(process.env.XDG_DATA_HOME, join(home, ".local", "share"));
const configDirectory = resolveDirectory(process.env.XDG_CONFIG_HOME, join(home, ".config"));
const cacheDirectory = resolveDirectory(process.env.XDG_CACHE_HOME, join(home, ".cache"));
export const databasePath = join(dataDirectory, "sat.db");
export const preferencesPath = join(configDirectory, "preferences.json");
export const questionBankCachePath = join(cacheDirectory, "question-bank.json");

export function displayPath(path: string, home = homedir()): string {
  if (path === home) return "~";
  return path.startsWith(`${home}${sep}`) ? `~${path.slice(home.length)}` : path;
}
