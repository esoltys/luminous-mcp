import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { LuminousBridgeClient } from "../src/bridge/client.ts";
import { KNOWN_SCHEMA_VERSION } from "../src/constants.ts";
import { createMcpServer } from "../src/server.ts";

let dir: string;
let client: Client;
let ctx: ReturnType<typeof createMcpServer>;
let imagePath: string;
let calls: { url: string; body: any }[] = [];
let respond: () => Response | Promise<Response> = () => Response.json({ success: true });

const stubFetch = (async (url: string, init: RequestInit) => {
  calls.push({ url: String(url), body: JSON.parse(String(init.body)) });
  return respond();
}) as unknown as typeof fetch;

beforeAll(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "luminous-mcp-covers-test-"));
  const dbPath = path.join(dir, "luminous.db");
  const db = new Database(dbPath);
  db.run("CREATE TABLE schema_version (version INTEGER PRIMARY KEY);");
  db.run(`INSERT INTO schema_version (version) VALUES (${KNOWN_SCHEMA_VERSION});`);
  db.run("CREATE TABLE playlists (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, dynamic_enabled BOOLEAN NOT NULL DEFAULT 0, dynamic_spec TEXT, created INTEGER, updated INTEGER);");
  db.run("INSERT INTO playlists (id, name) VALUES (237, 'AOTY 2026');");
  db.close();

  imagePath = path.join(dir, "cover.jpg");
  fs.writeFileSync(imagePath, "not really a jpeg; Luminous validates content");

  const bridgeClient = new LuminousBridgeClient({ baseUrl: "http://stub", fetchFn: stubFetch });
  ctx = createMcpServer({ dbPath, bridgeClient });
  const [c, s] = InMemoryTransport.createLinkedPair();
  await ctx.server.connect(s);
  client = new Client({ name: "covers-test", version: "1.0.0" });
  await client.connect(c);
});

afterAll(async () => {
  await client.close();
  await ctx.server.close();
  ctx.db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

async function call(args: Record<string, unknown>) {
  calls = [];
  const res: any = await client.callTool({ name: "set_cover_art", arguments: args });
  return { res, text: res.content[0].text as string };
}

describe("set_cover_art", () => {
  test("sets a playlist cover resolved by name", async () => {
    respond = () => Response.json({ success: true });
    const { res } = await call({ kind: "playlist", playlist_name: "aoty 2026", image_path: imagePath });
    expect(res.isError).toBeFalsy();
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe("http://stub/covers/custom");
    expect(calls[0]!.body).toEqual({ target: { kind: "playlist", id: 237 }, file_path: imagePath });
  });

  test("clears a cover when image_path is omitted", async () => {
    const { res, text } = await call({ kind: "playlist", playlist_id: 237 });
    expect(res.isError).toBeFalsy();
    expect(calls[0]!.body.file_path).toBeNull();
    expect(text).toContain("cleared");
  });

  test("maps album, artist and radio_station targets", async () => {
    await call({ kind: "album", album_key: "k1", image_path: imagePath });
    expect(calls[0]!.body.target).toEqual({ kind: "album", album_key: "k1" });
    await call({ kind: "artist", artist: "Tinashe", image_path: imagePath });
    expect(calls[0]!.body.target).toEqual({ kind: "artist", key: "Tinashe" });
    await call({ kind: "radio_station", station_uuid: "u-1", image_path: imagePath });
    expect(calls[0]!.body.target).toEqual({ kind: "radio_station", uuid: "u-1" });
  });

  test.each([
    ["unknown playlist id", () => ({ kind: "playlist", playlist_id: 999, image_path: imagePath }), "not found"],
    ["no playlist reference", () => ({ kind: "playlist", image_path: imagePath }), "playlist_id or playlist_name"],
    ["album without key", () => ({ kind: "album", image_path: imagePath }), "album_key is required"],
    ["relative path", () => ({ kind: "playlist", playlist_id: 237, image_path: "relative.jpg" }), "absolute"],
    ["unsupported extension", () => ({ kind: "playlist", playlist_id: 237, image_path: path.join(dir, "a.tiff") }), "Unsupported image type"],
    ["missing file", () => ({ kind: "playlist", playlist_id: 237, image_path: path.join(dir, "missing.png") }), "not found"],
  ])("rejects bad input: %s", async (_name, makeArgs, msg) => {
    const { res, text } = await call(makeArgs());
    expect(res.isError).toBe(true);
    expect(text).toContain(msg);
    expect(calls).toHaveLength(0);
  });

  test("surfaces Luminous validation errors unchanged", async () => {
    respond = () => Response.json({ error: "not a supported image" }, { status: 400 });
    const { res, text } = await call({ kind: "playlist", playlist_id: 237, image_path: imagePath });
    expect(res.isError).toBe(true);
    expect(text).toBe("not a supported image");
  });

  test("tells the user to update Luminous on 404", async () => {
    respond = () => new Response("nope", { status: 404 });
    const { res, text } = await call({ kind: "playlist", playlist_id: 237, image_path: imagePath });
    expect(res.isError).toBe(true);
    expect(text).toContain("Update Luminous");
  });

  test("reports Luminous not running when the bridge is unreachable", async () => {
    respond = () => {
      throw Object.assign(new Error("fetch failed"), { code: "ECONNREFUSED" });
    };
    const { res, text } = await call({ kind: "playlist", playlist_id: 237, image_path: imagePath });
    expect(res.isError).toBe(true);
    expect(text).toContain("not currently running");
  });
});
