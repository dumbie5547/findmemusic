/**
 * Fills an empty demo database: four friends in one group, a few drops with reasons, and one
 * friend who has already played something, so the first look shows the whole loop.
 */
import { eq, inArray } from "drizzle-orm";
import { db, schema } from "../db";
import { createDrop } from "../drops";
import { groupFor, joinOrCreate } from "../groups";
import { addComment, setFavourite, setReaction } from "../feedback";
import { createFestival, setGoing } from "../festivals";
import { confirmPick } from "../hotlist";
import { buildWeeklyMix } from "../sundayMix";
import { saveTokens } from "../spotify/tokens";
import { syncAll } from "../sync";
import { DEMO_ALBUMS, DEMO_FRIENDS } from "./catalogue";
import { fakePlay, resetFakeSpotify } from "./fakeSpotify";

const albumLink = (i: number) => `https://open.spotify.com/album/${DEMO_ALBUMS[i].id}`;
const trackLink = (albumIndex: number, trackIndex: number) =>
  `https://open.spotify.com/track/${DEMO_ALBUMS[albumIndex].trackIds[trackIndex]}`;

const SAMPLE_DROPS: { from: number; links: string[]; reason: string; categories: string[] }[] = [
  { from: 1, links: [albumLink(0)], reason: "Best thing I heard this year. Put it on with headphones.", categories: ["New Release"] },
  { from: 2, links: [trackLink(1, 1)], reason: "Two minutes, just try it.", categories: ["Liked a Song", "Glasto Lineup"] },
  { from: 3, links: [trackLink(3, 0), trackLink(3, 3)], reason: "Start with these two before the whole album.", categories: ["Artist Back Catalog"] },
  { from: 0, links: [trackLink(5, 2)], reason: "Reminded me of that summer.", categories: ["Everyone Should Hear Once"] },
];

let seeding: Promise<void> | null = null;

export function ensureDemoSeed(): Promise<void> {
  seeding ??= seed().finally(() => (seeding = null));
  return seeding;
}

async function seed() {
  const ids = DEMO_FRIENDS.map((f) => f.id);
  const existing = await db.select().from(schema.users).where(inArray(schema.users.spotifyUserId, ids));
  if (existing.length === ids.length) return;

  resetFakeSpotify();
  const users = [];
  for (const f of DEMO_FRIENDS) {
    const profile = { spotifyUserId: f.id, displayName: f.name };
    const [u] = await db
      .insert(schema.users)
      .values(profile)
      .onConflictDoUpdate({ target: schema.users.spotifyUserId, set: profile })
      .returning();
    await saveTokens(u.id, { access_token: `access-${f.id}`, refresh_token: `refresh-${f.id}`, expires_in: 3600, scope: "demo" });
    users.push(u);
  }

  await joinOrCreate(users[0].id);
  const group = await groupFor(users[0].id);
  if (!group) throw new Error("Demo group was not created. Is another group already in this database?");
  for (const u of users.slice(1)) await joinOrCreate(u.id, group.inviteCode);

  const categories = await db.select().from(schema.categories).where(eq(schema.categories.groupId, group.id));
  for (const d of SAMPLE_DROPS) {
    const res = await createDrop({
      userId: users[d.from].id,
      groupId: group.id,
      links: d.links,
      reasonText: d.reason,
      categoryIds: categories.filter((c) => d.categories.includes(c.name)).map((c) => c.id),
    });
    if (!res.ok) throw new Error(`Demo drop failed: ${res.error}`);
  }

  // Some feedback to look at: Kit loved Robin's album and said so.
  const [robinsAlbum] = await db.select().from(schema.recommendations).where(eq(schema.recommendations.fromUserId, users[1].id));
  await setReaction(users[3].id, robinsAlbum.id, "loved");
  await setFavourite(users[3].id, robinsAlbum.id, DEMO_ALBUMS[0].trackIds[2]);
  await addComment(users[3].id, robinsAlbum.id, "Dancing Circles is unreal. Saving this for the train.");
  await addComment(users[1].id, robinsAlbum.id, "Told you! Wait till you get to the last track.");

  // Robin has already played Jo's song, so one drop shows "Listened" straight away.
  fakePlay(DEMO_FRIENDS[1].id, [DEMO_ALBUMS[1].trackIds[1]], Date.now() + 1000);
  // Robin and Sasha have each found a new artist this week, for the Hotlist.
  const khruangbin = DEMO_ALBUMS[6].trackIds;
  const lastDinnerParty = DEMO_ALBUMS[7].trackIds;
  fakePlay(DEMO_FRIENDS[1].id, [khruangbin[0], khruangbin[1], khruangbin[0]], Date.now() + 1100);
  fakePlay(DEMO_FRIENDS[0].id, [lastDinnerParty[0], lastDinnerParty[0], lastDinnerParty[2]], Date.now() + 1100);
  await syncAll(new Date(Date.now() + 2000));

  // Robin shares theirs, so the Hotlist starts with one song; Sasha's stays a suggestion to try.
  const [robinPick] = await db.select().from(schema.hotlistPicks).where(eq(schema.hotlistPicks.userId, users[1].id));
  if (robinPick) await confirmPick(users[1].id, robinPick.id, "Perfect for a Sunday morning.");
  // A festival two of them are going to, with a lineup that mixes known and unknown acts.
  const festival = await createFestival({
    userId: users[0].id,
    groupId: group.id,
    name: "Green Man 2027",
    startsOn: "2027-08-19",
    place: "Brecon Beacons",
    lineup: "FRIDAY\nThe Last Dinner Party\nKhruangbin\nSATURDAY\nSampha\nWet Leg\nBlack Country, New Road\nSUNDAY\nArlo Parks • Fontaines D.C. • The Lantern Moths",
  });
  if (festival.ok) await setGoing(users[3].id, festival.id, true);

  await buildWeeklyMix(group.id, new Date(Date.now() + 3000), true);
  await syncAll(new Date(Date.now() + 3000));
}

/** Demo only: wipe everything and start again from the seed on the next sign-in. */
export async function resetDemo() {
  await db.execute(
    "truncate users, groups, spotify_items, recommendations, listening_events, hotlist_picks, voice_notes, sunday_mixes, festivals restart identity cascade" as never,
  );
  resetFakeSpotify();
}
