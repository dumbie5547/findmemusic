import { describe, expect, it } from "vitest";
import { assignPersonas, buildStory, introductions, type StoryInput } from "./story";

const d = (iso: string) => new Date(iso);
const base: StoryInput = {
  members: [
    { id: "a", name: "Ash" },
    { id: "b", name: "Bea" },
    { id: "c", name: "Cy" },
  ],
  drops: [
    { id: "d1", fromId: "a", title: "Lahai", artistIds: ["sampha"], artistName: "Sampha", kind: "album", sharedAt: d("2026-03-01"), reasonText: "Headphones on, lights off.", categories: ["New Release"], hasVoice: true, durationMs: 40 * 60000 },
    { id: "d2", fromId: "b", title: "Starburster", artistIds: ["fdc"], artistName: "Fontaines D.C.", kind: "songs", sharedAt: d("2026-04-01"), reasonText: null, categories: ["Liked a Song"], hasVoice: false, durationMs: 4 * 60000 },
    { id: "old", fromId: "a", title: "Old", artistIds: ["x"], artistName: "X", kind: "songs", sharedAt: d("2025-06-01"), reasonText: null, categories: [], hasVoice: false, durationMs: 60000 },
  ],
  recipients: [
    { dropId: "d1", userId: "b", status: "listened", listenedAt: d("2026-03-02"), heardBefore: false },
    { dropId: "d1", userId: "c", status: "listened", listenedAt: d("2026-03-03"), heardBefore: null },
    { dropId: "d2", userId: "a", status: "listened", listenedAt: d("2026-04-02"), heardBefore: true },
    { dropId: "d2", userId: "c", status: "waiting", listenedAt: null, heardBefore: null },
  ],
  reactions: [
    { dropId: "d1", userId: "b", reaction: "loved" },
    { dropId: "d1", userId: "c", reaction: "liked" },
  ],
  comments: [{ dropId: "d1", userId: "c", hasVoice: false }],
  plays: [
    // Cy already knew Sampha before the drop, so it isn't an introduction for Cy.
    { userId: "c", artistIds: ["sampha"], playedAt: d("2026-01-10") },
    // Bea kept playing Sampha afterwards.
    { userId: "b", artistIds: ["sampha"], playedAt: d("2026-03-05") },
    { userId: "b", artistIds: ["sampha"], playedAt: d("2026-05-05") },
  ],
  topArtists: [],
  finds: [{ userId: "c", confirmedAt: d("2026-06-01") }],
  start: d("2026-01-01"),
  end: d("2027-01-01"),
};

describe("introductions", () => {
  it("counts a first listen of a new artist, with later plays", () => {
    expect(introductions(base)).toEqual([{ fromId: "a", toId: "b", artistId: "sampha", artistName: "Sampha", dropId: "d1", laterPlays: 2 }]);
  });
  it("skips heard-before, already-known and top artists", () => {
    expect(introductions({ ...base, topArtists: [{ userId: "b", artistId: "sampha" }] })).toEqual([]);
  });
});

describe("buildStory", () => {
  const s = buildStory(base);
  it("counts the year only", () => {
    expect(s.totals).toMatchObject({ drops: 2, songs: 1, albums: 1, minutes: 44, listens: 3, voiceNotes: 1, loves: 1, finds: 1, introductions: 1 });
  });
  it("finds the most loved drop and the one that stuck", () => {
    expect(s.top).toMatchObject({ title: "Lahai", from: "Ash", lovedBy: ["Bea"] });
    expect(s.stuck).toEqual({ from: "Ash", to: "Bea", artist: "Sampha", plays: 2 });
    expect(s.links).toEqual([{ from: "a", to: "b", count: 1 }]);
  });
  it("gives everyone a different, positive title", () => {
    const titles = s.people.map((p) => p.persona);
    expect(new Set(titles).size).toBe(3);
    expect(s.people.find((p) => p.id === "a")?.persona).toBe("crowdPleaser");
  });
});

describe("assignPersonas", () => {
  it("falls back to Open Ears for anyone without a claim", () => {
    expect(assignPersonas({ scout: { a: 1 }, crowdPleaser: {}, narrator: {}, digger: {}, chatterbox: {}, openEars: {} }, ["a", "b"])).toEqual({ a: "scout", b: "openEars" });
  });
});

import { yearPlaylistTracks } from "./story";

describe("yearPlaylistTracks", () => {
  const at = (d: number) => new Date(Date.UTC(2026, 0, d));
  it("puts the best loved first and takes favourites from albums", () => {
    const tracks = yearPlaylistTracks([
      { kind: "tracks", trackIds: ["s1", "s2"], favouriteTrackIds: [], score: 1, sharedAt: at(1) },
      { kind: "album", trackIds: ["a1", "a2", "a3"], favouriteTrackIds: ["a3", "a3", "zz"], score: 5, sharedAt: at(2) },
      { kind: "album", trackIds: ["b1", "b2"], favouriteTrackIds: [], score: 1, sharedAt: at(3) },
    ]);
    expect(tracks).toEqual(["a3", "s1", "s2", "b1"]);
  });
  it("drops repeats and caps the length", () => {
    const drops = Array.from({ length: 10 }, (_, i) => ({ kind: "tracks", trackIds: [`t${i}`, "same"], favouriteTrackIds: [], score: 0, sharedAt: at(i + 1) }));
    const tracks = yearPlaylistTracks(drops, 5);
    expect(tracks).toEqual(["t0", "same", "t1", "t2", "t3"]);
  });
});
