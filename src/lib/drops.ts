import { eq } from "drizzle-orm";
import { db, schema } from "./db";
import { cacheAlbum, cacheTracks } from "./catalogue";
import { dropShape, songsShareArtist } from "./domain/drop";
import { parseSpotifyLink } from "./spotify/links";
import { clientFor } from "./spotify/tokens";

export interface NewDrop {
  userId: string;
  groupId: string;
  links: string[];
  reasonText?: string;
  categoryIds: string[];
  voice?: { data: Buffer; mimeType: string; seconds: number };
}

export type DropResult = { ok: true; id: string } | { ok: false; error: string };

export async function createDrop(input: NewDrop): Promise<DropResult> {
  const refs = input.links.map((l) => l.trim()).filter(Boolean).map(parseSpotifyLink);
  if (refs.some((r) => r === null)) return { ok: false, error: "One of those isn't a Spotify song or album link." };
  const shape = dropShape(refs.filter((r) => r !== null));
  if (!shape.ok) return shape;

  const reason = input.reasonText?.trim().slice(0, 500);
  const groupCategories = input.categoryIds.length
    ? await db.select({ id: schema.categories.id }).from(schema.categories).where(eq(schema.categories.groupId, input.groupId))
    : [];
  const categoryIds = input.categoryIds.filter((id) => groupCategories.some((c) => c.id === id));
  if (!reason && categoryIds.length === 0 && !input.voice) {
    return { ok: false, error: "Add a reason: a category, a line of text or a voice note." };
  }

  const client = await clientFor(input.userId);
  let itemIds: string[];
  let total: number;
  if (shape.kind === "album") {
    const album = await cacheAlbum(client, shape.albumId);
    itemIds = [album.spotifyId];
    total = album.durationMs ?? 0;
  } else {
    const tracks = await cacheTracks(client, shape.trackIds);
    if (!songsShareArtist(tracks)) return { ok: false, error: "Several songs need to be by the same artist." };
    itemIds = tracks.map((t) => t.spotifyId);
    total = tracks.reduce((s, t) => s + (t.durationMs ?? 0), 0);
  }

  return db.transaction(async (tx) => {
    let voiceNoteId: string | undefined;
    if (input.voice) {
      const [note] = await tx
        .insert(schema.voiceNotes)
        .values({ ownerId: input.userId, storagePath: "db", mimeType: input.voice.mimeType, data: input.voice.data, durationSeconds: input.voice.seconds })
        .returning({ id: schema.voiceNotes.id });
      voiceNoteId = note.id;
    }
    const [rec] = await tx
      .insert(schema.recommendations)
      .values({
        groupId: input.groupId,
        fromUserId: input.userId,
        kind: shape.kind,
        reasonText: reason || null,
        voiceNoteId,
        totalDurationMs: total,
      })
      .returning({ id: schema.recommendations.id });
    await tx
      .insert(schema.recommendationItems)
      .values(itemIds.map((spotifyId, position) => ({ recommendationId: rec.id, spotifyId, position })));
    if (categoryIds.length) {
      await tx
        .insert(schema.recommendationCategories)
        .values(categoryIds.map((categoryId) => ({ recommendationId: rec.id, categoryId })));
    }
    // Everyone else in the group gets it in their To listen playlist (Crate default: whole group).
    const members = await tx
      .select({ userId: schema.groupMembers.userId })
      .from(schema.groupMembers)
      .where(eq(schema.groupMembers.groupId, input.groupId));
    const others = members.filter((m) => m.userId !== input.userId);
    if (others.length) {
      await tx.insert(schema.recipients).values(others.map((m) => ({ recommendationId: rec.id, userId: m.userId })));
    }
    return { ok: true as const, id: rec.id };
  });
}
