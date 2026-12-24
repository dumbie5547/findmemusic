/** Which recorded voice notes the app accepts. Pure, so it can be unit tested. */
export const VOICE_MAX_SECONDS = 60;
export const VOICE_MAX_BYTES = 1_000_000;
const TYPES = ["audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/aac", "audio/x-m4a"];

export type VoiceCheck = { ok: true; mimeType: string } | { ok: false; error: string };

/** Accepts the formats browsers record in (Chrome and Android: webm; iPhone Safari: mp4). */
export function checkVoiceFile(file: { type: string; size: number }): VoiceCheck {
  const mimeType = file.type.split(";")[0].trim().toLowerCase();
  if (!TYPES.includes(mimeType)) return { ok: false, error: "That voice note isn't an audio format we can play back." };
  if (file.size === 0) return { ok: false, error: "That voice note is empty." };
  if (file.size > VOICE_MAX_BYTES) return { ok: false, error: "Voice notes can be up to a minute long." };
  return { ok: true, mimeType };
}
