/**
 * Demo mode end to end against a real Postgres: the seed builds a group with drops, a demo
 * friend "plays" their To listen playlist, and the sync marks the drops listened and empties it.
 * Runs only when TEST_DATABASE_URL is set.
 */
import { randomBytes } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.TEST_DATABASE_URL;
const run = url ? describe : describe.skip;

run("demo mode", () => {
  const saved = { ...process.env };

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.TOKEN_KEY = randomBytes(32).toString("base64");
    process.env.DEMO_MODE = "1";
    process.env.DEMO_STATE_FILE = join(mkdtempSync(join(tmpdir(), "demo-")), "state.json");
    delete process.env.SPOTIFY_CLIENT_ID;
    delete process.env.SPOTIFY_REDIRECT_URI;
    const { db } = await import("@/lib/db");
    await db.execute(
      "truncate users, groups, spotify_items, recommendations, listening_events, hotlist_picks restart identity cascade" as never,
    );
  });

  afterAll(() => {
    process.env = saved;
  });

  it("seeds a group and runs the listen loop on the simulated Spotify", async () => {
    const { eq } = await import("drizzle-orm");
    const { db, schema } = await import("@/lib/db");
    const { ensureDemoSeed } = await import("@/lib/demo/seed");
    const { playToListen } = await import("@/lib/demo/listen");
    const { fakePlaylistsOf } = await import("@/lib/demo/fakeSpotify");
    const { feedFor } = await import("@/lib/feed");
    const { syncAll } = await import("@/lib/sync");

    await Promise.all([ensureDemoSeed(), ensureDemoSeed()]);
    await ensureDemoSeed(); // a second visit changes nothing
    const users = await db.select().from(schema.users);
    expect(users).toHaveLength(4);
    const [group] = await db.select().from(schema.groups);
    let feed = await feedFor(group.id);
    expect(feed).toHaveLength(4);
    expect(feed.some((d) => d.listened.includes("Robin"))).toBe(true);

    const robinsDrop = feed.find((d) => d.from === "Robin")!;
    expect(robinsDrop.reactions).toEqual(["loved"]);
    expect(robinsDrop.comments).toBe(2);
    const { dropDetail, setReaction, markListened } = await import("@/lib/feedback");
    const jo = users.find((u) => u.spotifyUserId === "demo-jo")!;
    await setReaction(jo.id, robinsDrop.id, "not_for_me");
    await setReaction(jo.id, robinsDrop.id, "liked"); // changing your mind replaces it
    await markListened(jo.id, robinsDrop.id);
    const detail = (await dropDetail(jo.id, robinsDrop.id))!;
    expect(detail.reactions.map((r) => r.reaction).sort()).toEqual(["liked", "loved"]);
    expect(detail.reactions.find((r) => r.name === "Kit")?.favourite).toBe("Dancing Circles");
    expect(detail.me?.detectedBy).toBe("manual");
    feed = await feedFor(group.id);

    const { hotlistFor } = await import("@/lib/hotlist");
    const sasha = users.find((u) => u.spotifyUserId === "demo-sasha")!;
    const hot = await hotlistFor(group.id, sasha.id);
    expect(hot.picks.map((p) => p.from)).toEqual(["Robin"]);
    expect(hot.suggestions.map((p) => p.track?.artistNames[0])).toEqual(["The Last Dinner Party"]);
    const hotlistPl = fakePlaylistsOf("demo-jo").find((p) => p.name === "Crate: Hotlist")!;
    expect(hotlistPl.trackIds).toEqual([hot.picks[0].trackId]);

    const { latestMix } = await import("@/lib/sundayMix");
    const mix = (await latestMix(group.id))!;
    expect(mix.recap.top?.from).toBe("Robin"); // Kit loved Robin's album
    expect(mix.entries[0]).toMatchObject({ source: "drop", trackId: (await import("@/lib/demo/catalogue")).DEMO_ALBUMS[0].trackIds[2] });
    expect(mix.entries.some((e) => e.source === "hotlist")).toBe(true);
    const sundayPl = fakePlaylistsOf("demo-jo").find((p) => p.name === "Crate: Sunday Mix")!;
    expect(sundayPl.trackIds).toEqual(mix.entries.map((e) => e.trackId));

    const { festivalView, makeFestivalPlaylist } = await import("@/lib/festivals");
    const [fest] = await db.select().from(schema.festivals);
    const acts = await db.select().from(schema.festivalActs).where(eq(schema.festivalActs.festivalId, fest.id));
    expect(acts).toHaveLength(8);
    expect(acts.find((a) => a.name === "Black Country, New Road")?.spotifyArtistId).toBeTruthy();
    expect(acts.find((a) => a.name === "The Lantern Moths")?.spotifyArtistId).toBeNull();
    const view = (await festivalView(fest.id, sasha.id))!;
    expect(view.going.sort()).toEqual(["Kit", "Sasha"]);
    expect(view.yours.map((a) => a.name)).toContain("The Last Dinner Party"); // Sasha found them this week
    expect(view.friends.find((a) => a.name === "Khruangbin")?.fans).toEqual(["Robin"]);
    const made = await makeFestivalPlaylist(sasha.id, fest.id);
    expect(made).toBeGreaterThan(0);
    const festPl = fakePlaylistsOf("demo-sasha").find((p) => p.name === "Crate: Green Man 2027")!;
    expect(festPl.trackIds).toHaveLength(made);
    expect(await makeFestivalPlaylist(sasha.id, fest.id)).toBe(made); // refreshing doesn't duplicate
    expect(fakePlaylistsOf("demo-sasha").find((p) => p.name === "Crate: Green Man 2027")!.trackIds).toHaveLength(made);

    const { compareWith } = await import("@/lib/compare");
    const robin = users.find((u) => u.spotifyUserId === "demo-robin")!;
    const cmp = (await compareWith(sasha.id, robin.id))!;
    expect(cmp.onlyMine.map((a) => a.name)).toEqual(["The Last Dinner Party"]);
    expect(cmp.onlyMine[0].trackName).toBe("Burn Alive");
    expect(cmp.onlyTheirs.map((a) => a.name)).toEqual(["Khruangbin"]);
    const outsiderCheck = await compareWith(sasha.id, sasha.id);
    expect(outsiderCheck).toBeNull();

    const kit = users.find((u) => u.spotifyUserId === "demo-kit")!;
    const toListen = () => fakePlaylistsOf("demo-kit").find((p) => p.name === "Crate: To listen")!;
    expect(toListen().trackIds.length).toBeGreaterThan(0);

    expect(await playToListen(kit.id)).toBe(toListen().trackIds.length);
    const report = await syncAll(new Date(Date.now() + 5000));
    expect(report.failures).toEqual([]);
    expect(toListen().trackIds).toEqual([]);

    feed = await feedFor(group.id);
    const fromOthers = feed.filter((d) => d.from !== "Kit");
    expect(fromOthers.every((d) => d.listened.includes("Kit"))).toBe(true);
    const [row] = await db.select().from(schema.playlists).where(eq(schema.playlists.userId, kit.id));
    expect(row).toBeDefined();
  });

  it("makes up a year of demo history and tells the story", async () => {
    const { db, schema } = await import("@/lib/db");
    const { addDemoHistory } = await import("@/lib/demo/history");
    const { storyFor } = await import("@/lib/story");
    const [group] = await db.select().from(schema.groups);
    const now = new Date(Date.UTC(2026, 11, 20));
    const made = await addDemoHistory(group.id, now);
    expect(made).toBeGreaterThan(20);
    expect(await addDemoHistory(group.id, now)).toBe(0); // only once
    const story = await storyFor(group.id, 2026);
    expect(story.totals.introductions).toBeGreaterThan(3);
    expect(story.top?.lovedBy.length).toBeGreaterThan(0);
    expect(story.stuck?.plays).toBeGreaterThan(0);
    expect(new Set(story.people.map((p) => p.persona)).size).toBe(story.people.length);

    const { makeYearPlaylist } = await import("@/lib/story");
    const { fakePlaylistsOf } = await import("@/lib/demo/fakeSpotify");
    const [sasha] = await db.select().from(schema.users).where((await import("drizzle-orm")).eq(schema.users.spotifyUserId, "demo-sasha"));
    const n = await makeYearPlaylist(sasha.id, group.id, 2026);
    expect(n).toBeGreaterThan(10);
    expect(await makeYearPlaylist(sasha.id, group.id, 2026)).toBe(n); // same playlist again, not a second one
    const ours = fakePlaylistsOf("demo-sasha").filter((pl) => pl.name === "Crate: Our 2026");
    expect(ours).toHaveLength(1);
    expect(ours[0].trackIds).toHaveLength(n);
  });

  it("tells you what happened since you were last here", async () => {
    const { eq, and } = await import("drizzle-orm");
    const { db, schema } = await import("@/lib/db");
    const { catchUp } = await import("@/lib/activity");
    const { setReaction } = await import("@/lib/feedback");
    const [group] = await db.select().from(schema.groups);
    const [sasha] = await db.select().from(schema.users).where(eq(schema.users.spotifyUserId, "demo-sasha"));
    const [jo] = await db.select().from(schema.users).where(eq(schema.users.spotifyUserId, "demo-jo"));
    const [mine] = await db.select().from(schema.recommendations).where(and(eq(schema.recommendations.groupId, group.id), eq(schema.recommendations.fromUserId, sasha.id))).limit(1);
    await db.update(schema.groupMembers).set({ lastSeenAt: null }).where(eq(schema.groupMembers.userId, sasha.id));
    expect(await catchUp(sasha.id, group.id)).toBeNull(); // first visit just records the time
    await db.delete(schema.feedback).where(and(eq(schema.feedback.recommendationId, mine.id), eq(schema.feedback.userId, jo.id)));
    await setReaction(jo.id, mine.id, "loved");
    const news = await catchUp(sasha.id, group.id);
    expect(news?.onYours.find((o) => o.dropId === mine.id)?.loved).toEqual(["Jo"]);
    expect(await catchUp(sasha.id, group.id)).toBeNull(); // seen now
  });

  it("gives someone joining late the last fortnight's drops, and rejects bad invites", async () => {
    const { eq } = await import("drizzle-orm");
    const { db, schema } = await import("@/lib/db");
    const { joinOrCreate } = await import("@/lib/groups");
    const [group] = await db.select().from(schema.groups);
    const [late, lost] = await db
      .insert(schema.users)
      .values([{ spotifyUserId: "late", displayName: "Late" }, { spotifyUserId: "lost", displayName: "Lost" }])
      .returning();
    expect(await joinOrCreate(lost.id, "not-a-code")).toBe("invalid_invite");
    expect(await joinOrCreate(lost.id)).toBe("needs_invite");
    expect(await joinOrCreate(late.id, group.inviteCode)).toBe("joined");
    expect(await joinOrCreate(late.id, group.inviteCode)).toBe("member");
    const got = await db.select().from(schema.recipients).where(eq(schema.recipients.userId, late.id));
    const drops = await db.select().from(schema.recommendations).where(eq(schema.recommendations.groupId, group.id));
    const recent = drops.filter((d) => Date.now() - d.createdAt.getTime() < 14 * 86_400_000);
    expect(got).toHaveLength(Math.min(recent.length, 10));
  });

  it("keeps voice notes as a reason, playable only inside the group", async () => {
    const { db, schema } = await import("@/lib/db");
    const { createDrop } = await import("@/lib/drops");
    const { voiceNoteFor } = await import("@/lib/voice");
    const { DEMO_ALBUMS } = await import("@/lib/demo/catalogue");
    const users = await db.select().from(schema.users);
    const [group] = await db.select().from(schema.groups);
    const sasha = users.find((u) => u.spotifyUserId === "demo-sasha")!;
    const jo = users.find((u) => u.spotifyUserId === "demo-jo")!;
    const link = `https://open.spotify.com/track/${DEMO_ALBUMS[2].trackIds[0]}`;

    const none = await createDrop({ userId: sasha.id, groupId: group.id, links: [link], categoryIds: [] });
    expect(none.ok).toBe(false);
    const res = await createDrop({
      userId: sasha.id,
      groupId: group.id,
      links: [link],
      categoryIds: [],
      voice: { data: Buffer.from("fake-audio"), mimeType: "audio/webm", seconds: 4 },
    });
    expect(res.ok).toBe(true);
    const [rec] = await db.select().from(schema.recommendations).where((await import("drizzle-orm")).eq(schema.recommendations.id, res.ok ? res.id : ""));
    expect((await voiceNoteFor(jo.id, rec.voiceNoteId!))?.data?.toString()).toBe("fake-audio");

    const [outsider] = await db.insert(schema.users).values({ spotifyUserId: "outsider", displayName: "Outsider" }).returning();
    expect(await voiceNoteFor(outsider.id, rec.voiceNoteId!)).toBeNull();
  });
});
