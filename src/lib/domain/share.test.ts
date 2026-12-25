import { describe, expect, it } from "vitest";
import { dropShareText } from "./share";

describe("dropShareText", () => {
  it("uses the reason when there is one", () => {
    expect(dropShareText({ title: "Lahai", artist: "Sampha", reason: " Sunday morning record ", categories: ["New Release"] })).toBe(
      'Just dropped Lahai by Sampha in the Crate: "Sunday morning record". It\'s in your "Crate: To listen" playlist.',
    );
  });
  it("falls back to the category, and skips the artist when it's the title", () => {
    expect(dropShareText({ title: "Wet Leg", artist: "Wet Leg", reason: null, categories: ["Cool Name"] })).toBe(
      'Just dropped Wet Leg in the Crate (Cool Name). It\'s in your "Crate: To listen" playlist.',
    );
  });
});
