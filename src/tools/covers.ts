import { existsSync, statSync } from "node:fs";
import { extname, isAbsolute } from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { LuminousBridgeError, type LuminousBridgeClient } from "../bridge/client.ts";
import type { CoverTarget } from "../bridge/types.ts";
import type { LuminousDatabase } from "../db/connection.ts";
import { resolvePlaylistId } from "../db/playlists.ts";
import { formatMcpResponse } from "../utils/response.ts";
import { WRITE_IDEMPOTENT } from "./annotations.ts";

/** Extensions Luminous accepts for custom covers (src-tauri custom_cover.rs). */
const COVER_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp"]);

function errorResponse(text: string) {
  return { isError: true, content: [{ type: "text" as const, text }] };
}

/** Builds the bridge target from the tool arguments, or throws a message naming what is missing. */
function buildTarget(
  db: LuminousDatabase,
  p: {
    kind: "playlist" | "album" | "artist" | "radio_station";
    playlist_id?: number;
    playlist_name?: string;
    album_key?: string;
    artist?: string;
    station_uuid?: string;
  }
): CoverTarget {
  switch (p.kind) {
    case "playlist":
      if (!db.exists()) throw new Error(db.missingMessage());
      return { kind: "playlist", id: resolvePlaylistId(db.getHandle(), p) };
    case "album":
      if (!p.album_key?.trim()) throw new Error("album_key is required when kind is 'album'.");
      return { kind: "album", album_key: p.album_key };
    case "artist":
      if (!p.artist?.trim()) throw new Error("artist is required when kind is 'artist'.");
      return { kind: "artist", key: p.artist };
    case "radio_station":
      if (!p.station_uuid?.trim()) throw new Error("station_uuid is required when kind is 'radio_station'.");
      return { kind: "radio_station", uuid: p.station_uuid };
  }
}

/**
 * Registers the cover-art tool. Covers are owned by the running Luminous app,
 * so this talks only to the desktop bridge and never writes the library DB.
 */
export function registerCoverTools(
  server: McpServer,
  db: LuminousDatabase,
  bridgeClient: LuminousBridgeClient
): void {
  server.registerTool(
    "set_cover_art",
    {
      title: "Set or Clear Cover Art",
      description:
        "Set a custom cover image for a playlist, album, artist or radio station from a local image file, or clear it by omitting image_path. Requires Luminous to be running. Luminous resizes the image and refreshes its UI. Setting the same image again, or clearing an unset cover, succeeds.",
      inputSchema: {
        kind: z.enum(["playlist", "album", "artist", "radio_station"]).describe("What to set the cover on"),
        playlist_id: z.number().int().optional().describe("Playlist ID (kind=playlist)"),
        playlist_name: z.string().optional().describe("Playlist name, case-insensitive (kind=playlist)"),
        album_key: z.string().optional().describe("Album key as returned by library tools (kind=album)"),
        artist: z.string().optional().describe("Artist name (kind=artist)"),
        station_uuid: z.string().optional().describe("Saved radio station UUID (kind=radio_station)"),
        image_path: z
          .string()
          .optional()
          .describe("Absolute path of a jpg, png, webp, gif or bmp file (max 40 MiB). Omit to clear the cover."),
      },
      annotations: WRITE_IDEMPOTENT,
    },
    async (params) => {
      const imagePath = params.image_path?.trim() ? params.image_path : null;
      if (imagePath !== null) {
        if (!isAbsolute(imagePath)) return errorResponse("image_path must be an absolute path.");
        if (!COVER_EXTENSIONS.has(extname(imagePath).toLowerCase())) {
          return errorResponse(`Unsupported image type. Use one of: ${[...COVER_EXTENSIONS].join(", ")}.`);
        }
        if (!existsSync(imagePath) || !statSync(imagePath).isFile()) {
          return errorResponse(`Image file not found: ${imagePath}`);
        }
      }

      try {
        const target = buildTarget(db, params);
        await bridgeClient.setCoverArt(target, imagePath);
        return formatMcpResponse({ success: true, target, action: imagePath ? "set" : "cleared" });
      } catch (err: any) {
        const prefix = err instanceof LuminousBridgeError ? "" : "Failed to set cover art: ";
        return errorResponse(`${prefix}${err.message ?? String(err)}`);
      }
    }
  );
}
