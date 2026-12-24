import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "./db";
import { VOICE_MAX_SECONDS, checkVoiceFile } from "./domain/voice";

/** Reads an optional voice note from a form. Returns null when none was recorded. */
export async function voiceFromForm(form: FormData): Promise<{ data: Buffer; mimeType: string; seconds: number } | { error: string } | null> {
  const file = form.get("voice");
  if (!(file instanceof Blob) || file.size === 0) return null;
  const check = checkVoiceFile(file);
  if (!check.ok) return { error: check.error };
  const seconds = Math.min(VOICE_MAX_SECONDS, Math.max(1, Math.round(Number(form.get("voiceSeconds")) || 1)));
  return { data: Buffer.from(await file.arrayBuffer()), mimeType: check.mimeType, seconds };
}

/** A voice note, if the viewer shares a group with whoever recorded it. */
export async function voiceNoteFor(viewerId: string, id: string) {
  const [note] = await db.select().from(schema.voiceNotes).where(eq(schema.voiceNotes.id, id));
  if (!note?.data) return null;
  const viewerGroups = db.select({ g: schema.groupMembers.groupId }).from(schema.groupMembers).where(eq(schema.groupMembers.userId, viewerId));
  const [shared] = await db
    .select({ g: schema.groupMembers.groupId })
    .from(schema.groupMembers)
    .where(and(eq(schema.groupMembers.userId, note.ownerId), inArray(schema.groupMembers.groupId, viewerGroups)))
    .limit(1);
  return shared ? note : null;
}
