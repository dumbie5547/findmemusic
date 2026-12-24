import { describe, expect, it } from "vitest";
import { parseSpotifyLink, spotifyUri } from "./links";

describe("parseSpotifyLink", () => {
  it("reads an album link with a share token, as pasted in the album a day sheets", () => {
    expect(
      parseSpotifyLink("https://open.spotify.com/album/2vxXavw8SrYsHR707Novja?si=hRB7XUBzS0Kwa9DsuKucpg"),
    ).toEqual({ kind: "album", id: "2vxXavw8SrYsHR707Novja" });
  });

  it("reads track links, locale-prefixed links and URIs", () => {
    expect(parseSpotifyLink("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC")).toEqual({
      kind: "track",
      id: "4uLU6hMCjMI75M1A2tKUQC",
    });
    expect(parseSpotifyLink("https://open.spotify.com/intl-en/artist/5mMkUZv8uUrlH0SHX89BeS")?.kind).toBe("artist");
    expect(parseSpotifyLink(" spotify:track:4uLU6hMCjMI75M1A2tKUQC ")?.id).toBe("4uLU6hMCjMI75M1A2tKUQC");
  });

  it("rejects playlists, other sites and malformed ids", () => {
    expect(parseSpotifyLink("https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M")).toBeNull();
    expect(parseSpotifyLink("https://iliantape.bandcamp.com/album/itlp09-pool")).toBeNull();
    expect(parseSpotifyLink("https://open.spotify.com/track/short")).toBeNull();
    expect(parseSpotifyLink("not a link")).toBeNull();
  });

  it("round-trips to a URI", () => {
    expect(spotifyUri({ kind: "track", id: "4uLU6hMCjMI75M1A2tKUQC" })).toBe("spotify:track:4uLU6hMCjMI75M1A2tKUQC");
  });
});
