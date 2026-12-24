import { describe, expect, it } from "vitest";
import { hasListened, type Play } from "./listened";

const sharedAt = new Date("2026-12-20T10:00:00Z");
const after = new Date("2026-12-21T10:00:00Z");
const before = new Date("2026-12-19T10:00:00Z");
const plays = (ids: string[], at = after): Play[] => ids.map((trackId) => ({ trackId, playedAt: at }));

describe("hasListened", () => {
  it("counts a single song once it is played after the share", () => {
    const drop = { kind: "songs" as const, trackIds: ["a"], sharedAt };
    expect(hasListened(drop, plays(["a"]))).toBe(true);
    expect(hasListened(drop, plays(["a"], before))).toBe(false);
  });

  it("needs every song in a bundle", () => {
    const drop = { kind: "songs" as const, trackIds: ["a", "b", "c"], sharedAt };
    expect(hasListened(drop, plays(["a", "b"]))).toBe(false);
    expect(hasListened(drop, plays(["a", "b", "c", "a"]))).toBe(true);
  });

  it("counts an album at half its tracks", () => {
    const drop = { kind: "album" as const, trackIds: ["1", "2", "3", "4", "5", "6"], sharedAt };
    expect(hasListened(drop, plays(["1", "2"]))).toBe(false);
    expect(hasListened(drop, plays(["1", "2", "6"]))).toBe(true);
  });

  it("never counts an empty drop", () => {
    expect(hasListened({ kind: "album", trackIds: [], sharedAt }, plays(["x"]))).toBe(false);
  });
});
