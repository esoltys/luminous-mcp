import type { Database } from "bun:sqlite";
import { hasColumn, hasTable } from "./filters.ts";

/**
 * The tables and columns the tools cannot work without. A Luminous migration
 * that renames or drops one of them breaks this server whatever its schema
 * version says, so `get_server_info` checks for them directly instead of
 * trusting the version number.
 *
 * Only core columns belong here; anything optional is probed where it is used
 * (`hasColumn`), so older libraries degrade instead of failing. `required`
 * tables must exist; the others (playlists, which a bare library lacks) are
 * checked only when present.
 */
const REQUIRED_SCHEMA: ReadonlyArray<{
  table: string;
  required: boolean;
  columns: readonly string[];
}> = [
  { table: "songs", required: true, columns: ["id", "title", "artist", "album", "path"] },
  {
    table: "playlists",
    required: false,
    columns: ["id", "name", "dynamic_enabled", "dynamic_spec", "created"],
  },
  { table: "playlist_items", required: false, columns: ["playlist_id", "song_id", "position"] },
];

/** Reported by callers when the database can't be opened to check it at all. */
export const UNREADABLE_DATABASE = "unreadable database";

/**
 * Lists what is missing from `db` as `table` or `table.column` entries; empty
 * when the database has everything the tools rely on.
 */
export function findSchemaProblems(db: Database): string[] {
  const problems: string[] = [];
  for (const { table, required, columns } of REQUIRED_SCHEMA) {
    if (!hasTable(db, table)) {
      if (required) problems.push(table);
      continue;
    }
    for (const column of columns) {
      if (!hasColumn(db, table, column)) problems.push(`${table}.${column}`);
    }
  }
  return problems;
}
