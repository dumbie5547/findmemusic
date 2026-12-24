import { getSession } from "@/lib/session";
import { voiceNoteFor } from "@/lib/voice";

/** Plays back a voice note to people in the same group as whoever recorded it. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { userId } = await getSession();
  const { id } = await params;
  if (!userId || !/^[0-9a-f-]{36}$/.test(id)) return new Response("Not found", { status: 404 });
  const note = await voiceNoteFor(userId, id);
  if (!note?.data) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(note.data), {
    headers: { "Content-Type": note.mimeType, "Content-Length": String(note.data.length), "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff" },
  });
}
