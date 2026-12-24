import { describe, expect, it } from "vitest";
import { compareListening } from "./compare";

describe("compareListening", () => {
  const mine = new Map([["a", 10], ["b", 3], ["c", 1], ["s", 4]]);
  const theirs = new Map([["s", 6], ["b", 1], ["z", 5]]);
  it("finds artists only one of you plays, ignoring one-off plays", () => {
    const c = compareListening(mine, theirs);
    expect(c.onlyMine).toEqual([{ artistId: "a", plays: 10 }]); // b: they've played it once, c: one-off
    expect(c.onlyTheirs).toEqual([{ artistId: "z", plays: 5 }]);
    expect(c.shared).toEqual([{ artistId: "s", mine: 4, theirs: 6 }]);
  });
});
