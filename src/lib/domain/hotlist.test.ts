import { describe, expect, it } from "vitest";
import { hotlistCandidates } from "./hotlist";

const now = new Date("2026-12-20T12:00:00Z");
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000);
const play = (trackId: string, artist: string, d: number) => ({ trackId, artistIds: [artist], playedAt: daysAgo(d) });
const base = { topArtistIds: [], excludeTrackIds: [], excludeArtistIds: [], now };

describe("hotlistCandidates", () => {
  it("suggests the most played track of an artist new this week", () => {
    const plays = [play("t1", "new", 1), play("t2", "new", 2), play("t2", "new", 3)];
    expect(hotlistCandidates({ ...base, plays })).toEqual([{ trackId: "t2", artistId: "new", plays: 3 }]);
  });

  it("ignores a single play", () => {
    expect(hotlistCandidates({ ...base, plays: [play("t1", "new", 1)] })).toEqual([]);
  });

  it("skips artists heard before the week or in top artists", () => {
    const plays = [play("old1", "old", 20), play("t1", "old", 1), play("t1", "old", 2), play("x", "top", 1), play("x", "top", 2)];
    expect(hotlistCandidates({ ...base, topArtistIds: ["top"], plays })).toEqual([]);
  });

  it("skips excluded tracks and artists, and plays older than a week", () => {
    const plays = [play("a", "drop", 1), play("a", "drop", 2), play("b", "x", 1), play("b", "x", 2), play("c", "y", 8), play("c", "y", 9)];
    expect(hotlistCandidates({ ...base, excludeArtistIds: ["drop"], excludeTrackIds: ["b"], plays })).toEqual([]);
  });

  it("caps the number of suggestions, busiest first", () => {
    const plays = ["p", "q", "r", "s"].flatMap((a, i) => Array.from({ length: i + 2 }, () => play(`${a}1`, a, 1)));
    const out = hotlistCandidates({ ...base, plays, max: 2 });
    expect(out.map((c) => c.artistId)).toEqual(["s", "r"]);
  });
});
