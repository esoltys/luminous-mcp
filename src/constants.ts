export const SERVER_NAME = "luminous-mcp";
export const SERVER_VERSION = "1.13.0";

/**
 * Oldest Luminous schema version this server supports (the loved flag and
 * offline mode arrived in 61). A database below it is reported incompatible.
 * Newer columns are probed with `hasColumn`, so older libraries degrade rather
 * than fail.
 */
export const MIN_SUPPORTED_SCHEMA_VERSION = 61;

/**
 * Newest Luminous schema version this server has been checked against
 * (Luminous 2026.12.1 is 109). Informational only: Luminous migrations are
 * additive, so a newer database is still reported compatible, with
 * `newerThanTested` set. Bump it when you verify a newer release; nothing
 * breaks if you don't.
 *
 * Notable: 83 made `artist_profiles.artist_key` case-insensitive, 84 and 85
 * added `country` to `artist_profiles` and `artist_context_enrichment`, and 87
 * added `playlists.is_system`, which `list_playlists` uses to hide built-in
 * auto-playlists.
 */
export const KNOWN_SCHEMA_VERSION = 109;

/**
 * SongSource discriminant for files opened directly from outside watched folders
 * (Luminous schema v72, #1842). Excluded from browsable library queries, but
 * included in listening history and stats.
 */
export const OPENED_FILE_SOURCE_ID = 12;

/**
 * Database filename within the app data directory.
 */
export const DB_FILENAME = "luminous.db";

/**
 * Platform app identifiers.
 *
 * On Windows, Luminous uses the Microsoft Store MSIX package identity
 * "39231EricJamesSoltys.LuminousMusicPlayer" as defined in tauri.windows.conf.json.
 * The base identifier "org.luminous.music" serves as a fallback.
 */
export const WINDOWS_IDENTIFIER = "39231EricJamesSoltys.LuminousMusicPlayer";
export const WINDOWS_FALLBACK_IDENTIFIER = "org.luminous.music";
export const MACOS_IDENTIFIER = "org.luminous.music";
export const LINUX_IDENTIFIER = "org.luminous.music";

/**
 * Default loopback host, port, and URL for Luminous desktop communication bridge.
 */
export const DEFAULT_BRIDGE_HOST = "127.0.0.1";
export const DEFAULT_BRIDGE_PORT = 21849;
export const DEFAULT_BRIDGE_URL = `http://${DEFAULT_BRIDGE_HOST}:${DEFAULT_BRIDGE_PORT}`;

/**
 * Default host and port for the Luminous MCP SSE/HTTP transport server.
 */
export const DEFAULT_SSE_HOST = "0.0.0.0";
export const DEFAULT_SSE_PORT = 21850;

