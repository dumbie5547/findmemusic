import { describe, expect, it } from "vitest";
import { isReaction, reactionCounts, reactionScore } from "./feedback";

describe("feedback", () => {
  it("scores loved above liked above not for me", () => {
    expect(reactionScore(["loved", "liked", "not_for_me"])).toBe(3);
    expect(reactionScore([])).toBe(0);
  });
  it("counts reactions in display order without zeros", () => {
    expect(reactionCounts(["liked", "loved", "liked"])).toEqual([
      { reaction: "loved", count: 1 },
      { reaction: "liked", count: 2 },
    ]);
  });
  it("only accepts known reactions", () => {
    expect(isReaction("loved")).toBe(true);
    expect(isReaction("meh")).toBe(false);
  });
});
