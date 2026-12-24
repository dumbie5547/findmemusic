import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { SpotifyClient } from "../spotify/client";
import { exchangeCode } from "../spotify/auth";
import { parseSpotifyLink } from "../spotify/links";
import { DEMO_ALBUMS, DEMO_TRACKS } from "./catalogue";
import { fakePlay, resetFakeSpotify } from "./fakeSpotify";

describe("simulated Spotify (demo mode)", () => {
  beforeEach(() => {
    process.env.DEMO_MODE = "1";
    process.env.DEMO_STATE_FILE = join(mkdtempSync(join(tmpdir(), "fake-spotify-")), "state.json");
    delete process.env.SPOTIFY_CLIENT_ID;
    delete process.env.SPOTIFY_REDIRECT_URI;
    resetFakeSpotify();
  });

  it("has ids that pass the real link parser", () => {
    const a = DEMO_ALBUMS[0];
    expect(parseSpotifyLink(`https://open.spotify.com/album/${a.id}`)).toEqual({ kind: "album", id: a.id });
    expect(new Set([...DEMO_TRACKS.keys()]).size).toBe(DEMO_TRACKS.size);
  });

  it("signs in a demo friend and answers the calls the sync makes", async () => {
    const tokens = await exchangeCode("demo-jo", "verifier");
    const client = new SpotifyClient(tokens.access_token);
    expect((await client.me()).display_name).toBe("Jo");

    const album = await client.album(DEMO_ALBUMS[2].id);
    expect(album.tracks.items).toHaveLength(DEMO_ALBUMS[2].trackIds.length);

    const { id } = await client.createPlaylist("Crate: To listen", "");
    const uris = album.tracks.items.map((t) => t.uri);
    await client.addItems(id, uris);
    await client.removeItems(id, [uris[0]]);
    expect(await client.playlistItemUris(id)).toEqual(uris.slice(1));

    const before = Date.now() - 1;
    fakePlay("demo-jo", [album.tracks.items[0].id]);
    const { items } = await client.recentlyPlayed(before);
    expect(items.map((i) => i.track.id)).toEqual([album.tracks.items[0].id]);
    expect((await client.recentlyPlayed(Date.now() + 1000)).items).toEqual([]);
  });

  it("keeps one friend out of another's playlists", async () => {
    const jo = new SpotifyClient((await exchangeCode("demo-jo", "v")).access_token);
    const kit = new SpotifyClient((await exchangeCode("demo-kit", "v")).access_token);
    const { id } = await jo.createPlaylist("Crate: Hotlist", "");
    await expect(kit.playlistItemUris(id)).rejects.toMatchObject({ status: 403 });
    await expect(exchangeCode("someone-else", "v")).rejects.toThrow();
  });
});
