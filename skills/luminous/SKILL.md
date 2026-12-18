---
name: luminous
description: Install, configure, and use the Luminous MCP server to query a local Luminous Music Player library, inspect listening analytics, manage playlists, curate artist/album metadata, and control live playback.
---

# Luminous MCP

Luminous MCP connects AI assistants (Claude Desktop, Claude Code, Antigravity, Cursor, Zed, OpenClaw, Ollama) to a local [Luminous Music Player](https://github.com/esoltys/luminous) library and running desktop instance. It reads the local SQLite library (`luminous.db`) and communicates with the desktop player over loopback for live transport control and UI sync.

## What the user must provide

- [Luminous Music Player](https://github.com/esoltys/luminous) installed with a music library scanned.
- For source, Claude Code plugin, or SSE installs: [Bun](https://bun.sh) v1.1+ on `PATH`. (Not required for the self-contained `.mcpb` bundle.)
- For **portable Luminous installs** (where a `portable` or `luminous.portable` file, or a `data/` folder, sits next to the Luminous executable): the path to `<luminous folder>/data` so you can set `LUMINOUS_DATA_DIR` (or `LUMINOUS_DB_PATH`).

## 1. Install and configure the MCP server

Choose the installation method that matches the user's client and environment:

### Option A: Claude Desktop (one-click `.mcpb`)

1. Download the signed `.mcpb` for the user's OS/architecture from [GitHub Releases](https://github.com/esoltys/luminous-mcp/releases).
2. Open Claude Desktop, go to **Settings > Extensions > Advanced settings**, and click **Install Extension...** (or drag the `.mcpb` file into **Settings > Extensions**), then click **Install**.

### Option B: Claude Code plugin

`luminous-mcp` includes `.claude-plugin/plugin.json`, `.mcp.json`, and `skills/luminous/SKILL.md` for direct installation as a Claude Code plugin from `https://github.com/esoltys/luminous-mcp` (requires `bun` v1.1+).

### Option C: Manual `stdio` config (Antigravity, Cursor, Zed, Claude Desktop)

Clone and build:

```bash
git clone https://github.com/esoltys/luminous-mcp.git
cd luminous-mcp
bun install
bun run build
```

Add `luminous` to the client's MCP config (`claude_desktop_config.json` or equivalent):

```json
{
  "mcpServers": {
    "luminous": {
      "command": "bun",
      "args": ["run", "/path/to/luminous-mcp/src/index.ts"]
    }
  }
}
```

### Option D: Containers, WSL, or remote hosts (SSE transport)

When the agent runs inside Docker, WSL, or a remote sandbox, run Luminous MCP natively on the host with SSE HTTP transport:

```bash
bun run start:sse
```

By default this listens on `http://0.0.0.0:21850/sse` (override with `LUMINOUS_MCP_PORT` and `LUMINOUS_MCP_HOST`) and exposes `GET /health`.

Connect your client using the SSE URL:

```json
{
  "mcpServers": {
    "luminous": {
      "url": "http://<host-ip>:21850/sse"
    }
  }
}
```

For OpenClaw in WSL or Docker:

```bash
openclaw mcp add luminous --url http://<host-ip>:21850/sse --transport sse
```

### Portable Luminous installs

If Luminous runs in portable mode, pass the data directory or database path via environment variables in the MCP server config:

- `LUMINOUS_DATA_DIR=<luminous folder>/data`
- or `LUMINOUS_DB_PATH=<luminous folder>/data/luminous.db`

Optional environment variables:

- `LUMINOUS_PRETTY_JSON=1`: enable indented JSON responses (compact JSON is used by default to save tokens).
- `LUMINOUS_ARTIST_TAG_VOCAB=/path/to/vocab.json`: replace the default artist tag vocabulary rules.

## 2. Available MCP tools

### System
- `ping`: quick connectivity check.
- `get_server_info`: server version, database path, and runtime status.

### Playback & Transport Control
- `get_playback_state`: currently playing track, playback status (`playing`, `paused`, `stopped`), progress position, volume, and shuffle/repeat modes.
- `control_playback`: transport actions (`play`, `pause`, `resume`, `play_pause`, `next`, `previous`, `seek`, `set_volume`, `set_shuffle`, `set_repeat`).
- `play_tracks`: replace the queue with an array of track IDs and start playback.
- `pause_after_track`: pause cleanly when the current track finishes.

### Library Search & Discovery
- `search_library`: FTS5 full-text search with filters (`genre`, `year_min`, `year_max`, `bpm_min`, `bpm_max`, `loudness_lufs_max`), `detail_level` (`"compact"` or `"full"`), and `limit`/`offset` pagination.
- `get_track_details`: audio specs (format, sample rate, bit depth, LUFS, dynamic range) and optional lyrics (`include_lyrics: true`).
- `list_artists`: enumerate library artists with `has_profile` flag and `country` filter.
- `get_artist_summary`: catalog statistics, albums owned, top tracks, collaborators, composers, and producers.

### Listening Analytics & History
- `get_listening_stats`: top tracks, top artists, forgotten favorites, and skip ratios.
- `get_recent_history`: historical log of completed plays with context and duration.

### Playlist Management
- `list_playlists`: all playlists and their track counts.
- `get_playlist_tracks`: tracks and order for a playlist.
- `create_playlist`: create a new playlist.
- `add_tracks_to_playlist`: add track IDs to an existing playlist.

### Metadata Hygiene & Curation
- `audit_metadata`: find tracks missing genres, release years, album art, lyrics, or MusicBrainz IDs, or using compound genre tags.
- `get_genre_hierarchy`: inspect custom genre taxonomy.
- `update_track_metadata`: update track metadata fields.
- `get_artist_profile` / `update_artist_profile` / `update_artist_profiles`: read and curate artist bios, external links, and attribute tags.
- `get_artist_events`: cached upcoming concerts (populated only after the artist has been opened in Luminous with Online mode on).
- `find_artists_by_tag` / `list_artist_tags` / `get_tag_policy`: query artist attribute tags and inspect tag rules.
- `get_album_profile` / `update_album_profile`: read and curate album descriptions and review citations.
- `lookup_musicbrainz`: look up MusicBrainz metadata.

## 3. Tool usage guidelines

- **Now Playing:** ALWAYS use `get_playback_state` to check what is currently playing. NEVER call `get_recent_history` for current playback — it only returns previously completed songs.
- **Lyrics & token efficiency:** Keep `search_library` at default compact detail unless full metadata is needed, and only pass `include_lyrics: true` to `get_track_details` when lyrics are specifically requested.
- **Artist tag policy:** `update_artist_profile` and `update_artist_profiles` only accept curated attribute tags (e.g., nationality like `Canadian` or awards like `Grammy Award`); genre and decade/era tags are rejected. Call `get_tag_policy` or `list_artist_tags` if unsure.
- **Concerts:** `get_artist_events` returns empty until the user has opened that artist's page in Luminous with Online mode enabled.

## 4. Verify and troubleshoot

- **Check MCP connectivity:** call `ping` and `get_server_info` to confirm the server is running and connected to the expected `luminous.db`.
- **Check SSE health:** `curl http://<host-ip>:21850/health`
- **Database not found / empty library:** verify Luminous has scanned the library, and for portable installs set `LUMINOUS_DATA_DIR` or `LUMINOUS_DB_PATH`.
- **Playback tools fail:** ensure the Luminous desktop app is running on the same machine for loopback transport control.
- **Custom tag vocab startup failure:** if `LUMINOUS_ARTIST_TAG_VOCAB` points to a missing or invalid JSON file, the server stops at startup; verify the file path and schema.
