import { describe, expect, it } from "vitest";
import { dropSize } from "./size";

const min = (m: number) => m * 60 * 1000;

describe("dropSize", () => {
  it("labels a single song a snack", () => expect(dropSize(min(3.5))).toBe("snack"));
  it("labels a few songs a side, inclusive of 10 and 30 minutes", () => {
    expect(dropSize(min(10))).toBe("side");
    expect(dropSize(min(30))).toBe("side");
  });
  it("labels an album full", () => expect(dropSize(min(42))).toBe("full"));
});
