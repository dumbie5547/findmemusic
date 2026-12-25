/**
 * Demo only: makes up a year of history for the demo group, so the Story has something to tell.
 * Everything comes from the demo catalogue and invented reasons; nothing from real people.
 */
import { and, eq, lt } from "drizzle-orm";
import { db, schema } from "../db";
import { createDrop } from "../drops";
import { DEMO_ALBUMS } from "./catalogue";

const REASONS = [
  "Put this on for the drive home and missed my exit.",
  "The second half is where it gets good.",
  "Sounds like a sunny Saturday morning.",
  "Saw them live years ago and it all came back.",
  "Can't stop humming the chorus.",
  "One for headphones and a long walk.",
  "Trust me on this one.",
  "My dad would love this, and so will you.",
  "Weird at first, brilliant by the third listen.",
  "Perfect for cooking to.",
];
const COMMENTS = ["Absolute tune.", "Not my usual thing but I get it.", "Played it twice in a row.", "That bassline!", "On repeat at work all week.", "Thanks for this one."];

/** Small deterministic random numbers, so the demo story is the same every time. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

export async function addDemoHistory(groupId: string, now = new Date()) {
  const monthAgo = new Date(now.getTime() - 30 * 86_400_000);
  const [old] = await db
    .select({ id: schema.recommendations.id })
    .from(schema.recommendations)
    .where(and(eq(schema.recommendations.groupId, groupId), lt(schema.recommendations.createdAt, monthAgo)))
    .limit(1);
  if (old) return 0; // Already has history.

  const members = await db
    .select({ id: schema.users.id })
    .from(schema.groupMembers)
    .innerJoin(schema.users, eq(schema.users.id, schema.groupMembers.userId))
    .where(eq(schema.groupMembers.groupId, groupId))
    .orderBy(schema.users.createdAt);
  const categories = await db.select().from(schema.categories).where(eq(schema.categories.groupId, groupId));
  const rand = rng(2026);
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)];
  let made = 0;
  let tick = 0; // keeps every stored play's timestamp unique per person

  const year = now.getUTCFullYear();
  for (let month = 0; month < now.getUTCMonth(); month++) {
    const dropsThisMonth = 2 + Math.floor(rand() * 2);
    for (let k = 0; k < dropsThisMonth; k++) {
      const from = members[(month + k) % members.length];
      const album = pick(DEMO_ALBUMS);
      const asAlbum = rand() < 0.35;
      const links = asAlbum
        ? [`https://open.spotify.com/album/${album.id}`]
        : album.trackIds.slice(0, 1 + Math.floor(rand() * 2)).map((t) => `https://open.spotify.com/track/${t}`);
      const res = await createDrop({
        userId: from.id,
        groupId,
        links,
        reasonText: rand() < 0.8 ? pick(REASONS) : undefined,
        categoryIds: [pick(categories).id],
      });
      if (!res.ok) continue;
      made++;
      const sharedAt = new Date(Date.UTC(year, month, 2 + Math.floor(rand() * 24), 18, Math.floor(rand() * 60)));
      await db.update(schema.recommendations).set({ createdAt: sharedAt }).where(eq(schema.recommendations.id, res.id));
      const trackIds = asAlbum ? album.trackIds : links.map((l) => l.split("/").pop()!);

      for (const m of members.filter((x) => x.id !== from.id)) {
        if (rand() > 0.75) continue; // Not everyone gets to everything, and that's fine.
        const listenedAt = new Date(sharedAt.getTime() + (1 + Math.floor(rand() * 6)) * 86_400_000);
        await db
          .update(schema.recipients)
          .set({ status: "listened", listenedAt, detectedBy: "spotify" })
          .where(and(eq(schema.recipients.recommendationId, res.id), eq(schema.recipients.userId, m.id)));
        const plays = trackIds.map((trackId) => ({ userId: m.id, trackId, albumId: album.id, artistIds: [album.artistId], playedAt: new Date(listenedAt.getTime() + tick++ * 1000) }));
        // Some introductions stick: they keep coming back to that artist for weeks.
        if (rand() < 0.4) {
          const extra = 3 + Math.floor(rand() * 14);
          for (let i = 0; i < extra; i++) {
            plays.push({ userId: m.id, trackId: pick(album.trackIds), albumId: album.id, artistIds: [album.artistId], playedAt: new Date(listenedAt.getTime() + (i + 1) * 2 * 86_400_000 + tick++ * 1000) });
          }
        }
        await db.insert(schema.listeningEvents).values(plays.filter((p) => p.playedAt < now)).onConflictDoNothing();
        const r = rand();
        const reaction = r < 0.38 ? "loved" : r < 0.8 ? "liked" : r < 0.88 ? "not_for_me" : null;
        if (reaction) await db.insert(schema.feedback).values({ recommendationId: res.id, userId: m.id, reaction, createdAt: listenedAt });
        if (rand() < 0.3) await db.insert(schema.feedback).values({ recommendationId: res.id, userId: m.id, comment: pick(COMMENTS), createdAt: listenedAt });
      }
      // Older drops nobody played have moved to Later.
      await db
        .update(schema.recipients)
        .set({ status: "later" })
        .where(and(eq(schema.recipients.recommendationId, res.id), eq(schema.recipients.status, "waiting")));
    }
  }
  return made;
}
