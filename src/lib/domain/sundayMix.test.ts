import { describe, expect, it } from "vitest";
import { buildMix, isMixDue, mixWeekOf } from "./sundayMix";

describe("mix week", () => {
  it("runs Monday to Monday in UK time, in winter and summer", () => {
    const winter = mixWeekOf(new Date("2026-12-23T10:00:00Z")); // Wednesday
    expect(winter.label).toBe("2026-12-21");
    expect(winter.start.toISOString()).toBe("2026-12-21T00:00:00.000Z");
    expect(winter.end.toISOString()).toBe("2026-12-28T00:00:00.000Z");
    const summer = mixWeekOf(new Date("2026-07-05T22:30:00Z")); // 23:30 Sunday in London
    expect(summer.label).toBe("2026-06-29");
    expect(summer.start.toISOString()).toBe("2026-06-28T23:00:00.000Z");
  });

  it("is due from 6pm UK time on Sunday", () => {
    expect(isMixDue(new Date("2026-12-27T17:59:00Z"))).toBe(false);
    expect(isMixDue(new Date("2026-12-27T18:00:00Z"))).toBe(true);
    expect(isMixDue(new Date("2026-07-05T17:00:00Z"))).toBe(true); // 6pm BST
    expect(isMixDue(new Date("2026-12-28T09:00:00Z"))).toBe(false);
  });
});

describe("buildMix", () => {
  const at = (h: number) => new Date(Date.UTC(2026, 11, 21, h));
  it("puts the best-received drop first, favourites first, two tracks per drop, then Hotlist finds", () => {
    const mix = buildMix(
      [
        { id: "meh", trackIds: ["m1"], favouriteTrackIds: [], score: 0, sharedAt: at(1) },
        { id: "album", trackIds: ["a1", "a2", "a3", "a4"], favouriteTrackIds: ["a3", "a3", "a4"], score: 4, sharedAt: at(2) },
      ],
      [{ trackId: "h1", confirmedAt: at(3) }, { trackId: "a3", confirmedAt: at(4) }],
    );
    expect(mix.map((e) => e.trackId)).toEqual(["a3", "a4", "m1", "h1"]);
    expect(mix[3]).toEqual({ trackId: "h1", source: "hotlist" });
  });

  it("stops at 20 tracks", () => {
    const drops = Array.from({ length: 15 }, (_, i) => ({ id: `d${i}`, trackIds: [`t${i}a`, `t${i}b`], favouriteTrackIds: [], score: 0, sharedAt: at(i) }));
    expect(buildMix(drops, [])).toHaveLength(20);
  });
});
