import type { Focus } from "@/questions/focus.ts";
import { defaultFocus, normalizeFocus } from "@/questions/focus.ts";
import { databasePath } from "@/local-data/paths.ts";
import { usingDatabase } from "@/database/index.ts";

export function loadFocus(path = databasePath): Focus {
  return usingDatabase(path, (database) => {
    const row = database.query("select new_only, difficulties, skills from focus where id = 1").get() as { new_only: number; difficulties: string; skills: string } | null;
    return row ? normalizeFocus({ newOnly: row.new_only === 1, difficulties: JSON.parse(row.difficulties), skills: JSON.parse(row.skills) }) : defaultFocus;
  });
}

export function saveFocus(focus: Focus, path = databasePath): void {
  const normalized = normalizeFocus(focus);
  usingDatabase(path, (database) => {
    database.query(`insert into focus (id, new_only, difficulties, skills, updated_at) values (1, ?, ?, ?, ?)
      on conflict(id) do update set new_only = excluded.new_only, difficulties = excluded.difficulties, skills = excluded.skills, updated_at = excluded.updated_at`)
      .run(normalized.newOnly ? 1 : 0, JSON.stringify(normalized.difficulties), JSON.stringify(normalized.skills), new Date().toISOString());
  });
}
