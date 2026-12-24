import { describe, expect, it } from "vitest";
import { dropShape, songsShareArtist } from "./drop";

const t = (id: string) => ({ kind: "track" as const, id });

describe("dropShape", () => {
  it("accepts one album", () => {
    expect(dropShape([{ kind: "album", id: "A" }])).toEqual({ ok: true, kind: "album", albumId: "A" });
  });
  it("accepts 1 to 5 songs and removes duplicates", () => {
    expect(dropShape([t("1"), t("2"), t("1")])).toEqual({ ok: true, kind: "songs", trackIds: ["1", "2"] });
  });
  it("rejects more than 5 songs, mixed albums and songs, artist pages and nothing", () => {
    expect(dropShape(["1", "2", "3", "4", "5", "6"].map(t)).ok).toBe(false);
    expect(dropShape([{ kind: "album", id: "A" }, t("1")]).ok).toBe(false);
    expect(dropShape([{ kind: "artist", id: "X" }]).ok).toBe(false);
    expect(dropShape([]).ok).toBe(false);
  });
});

describe("songsShareArtist", () => {
  it("allows features as long as one artist is on every song", () => {
    expect(songsShareArtist([{ artistIds: ["a"] }, { artistIds: ["b", "a"] }])).toBe(true);
    expect(songsShareArtist([{ artistIds: ["a"] }, { artistIds: ["b"] }])).toBe(false);
  });
});
