import { describe, expect, it } from "vitest";
import { desiredHotlist, desiredToListen, diffPlaylist, isDueForLater } from "./playlistSync";

const d = (s: string) => new Date(s);

describe("diffPlaylist", () => {
  it("adds what is missing and removes what is no longer wanted", () => {
    expect(diffPlaylist(["a", "b", "c"], ["c", "d", "a"])).toEqual({ add: ["d"], remove: ["b"] });
  });
  it("does nothing when already in sync", () => {
    expect(diffPlaylist(["a"], ["a"])).toEqual({ add: [], remove: [] });
  });
});

describe("desiredToListen", () => {
  it("keeps waiting drops newest first and drops listened or later ones", () => {
    const items = [
      { trackUris: ["old"], status: "waiting" as const, sharedAt: d("2026-12-01") },
      { trackUris: ["heard"], status: "listened" as const, sharedAt: d("2026-12-10") },
      { trackUris: ["new1", "new2"], status: "waiting" as const, sharedAt: d("2026-12-20") },
      { trackUris: ["shelved"], status: "later" as const, sharedAt: d("2026-11-01") },
    ];
    expect(desiredToListen(items)).toEqual(["new1", "new2", "old"]);
  });
});

describe("desiredHotlist", () => {
  it("keeps the last 4 weeks of confirmed picks, newest first", () => {
    const now = d("2026-12-23T12:00:00Z");
    const picks = [
      { trackUri: "recent", confirmedAt: d("2026-12-22") },
      { trackUri: "stale", confirmedAt: d("2026-11-01") },
      { trackUri: "edge", confirmedAt: d("2026-11-25T12:00:00Z") },
    ];
    expect(desiredHotlist(picks, now)).toEqual(["recent", "edge"]);
  });
});

describe("isDueForLater", () => {
  it("moves drops to Later after 4 weeks unplayed", () => {
    expect(isDueForLater(d("2026-11-25"), d("2026-12-23"))).toBe(true);
    expect(isDueForLater(d("2026-12-01"), d("2026-12-23"))).toBe(false);
  });
});
