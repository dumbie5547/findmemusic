import { describe, expect, it } from "vitest";
import { normaliseActName, parseLineup, pickArtistMatch } from "./lineup";

describe("parseLineup", () => {
  it("splits lines, commas and bullets, and drops day and stage headers", () => {
    const text = "FRIDAY\nSampha • Fontaines D.C.\n- Wet Leg\nMain Stage\n1. Khruangbin\nsampha\nBlack Country, New Road\n";
    expect(parseLineup(text)).toEqual(["Sampha", "Fontaines D.C.", "Wet Leg", "Khruangbin", "Black Country, New Road"]);
  });
  it("splits on commas when the lineup is pasted as one line", () => {
    expect(parseLineup("Wet Leg, Arlo Parks, Sampha")).toEqual(["Wet Leg", "Arlo Parks", "Sampha"]);
  });
  it("keeps names with slashes and ampersands whole", () => {
    expect(parseLineup("AC/DC\nFlorence + the Machine\nSimon & Garfunkel")).toEqual(["AC/DC", "Florence + the Machine", "Simon & Garfunkel"]);
  });
});

describe("matching acts to Spotify artists", () => {
  it("normalises case, accents, 'the' and '&'", () => {
    expect(normaliseActName("The Beyoncé & Friends!")).toBe("beyonce and friends");
  });
  it("only accepts an exact name match", () => {
    const results = [{ id: "1", name: "Sampha the Great" }, { id: "2", name: "SAMPHA" }];
    expect(pickArtistMatch("Sampha", results)?.id).toBe("2");
    expect(pickArtistMatch("Wet Leg", results)).toBeNull();
  });
});
