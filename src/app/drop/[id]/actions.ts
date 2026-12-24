"use server";

import { revalidatePath } from "next/cache";
import { addComment, markListened, setFavourite, setHeardBefore, setReaction } from "@/lib/feedback";
import { getSession } from "@/lib/session";
import { voiceFromForm } from "@/lib/voice";

async function who(form: FormData) {
  const { userId } = await getSession();
  const recommendationId = String(form.get("recommendationId") ?? "");
  return userId && recommendationId ? { userId, recommendationId } : null;
}

function refresh(recommendationId: string) {
  revalidatePath(`/drop/${recommendationId}`);
  revalidatePath("/");
}

export async function reactAction(form: FormData) {
  const w = await who(form);
  if (!w) return;
  const reaction = String(form.get("reaction") ?? "");
  await setReaction(w.userId, w.recommendationId, reaction === "none" ? null : reaction);
  refresh(w.recommendationId);
}

export async function favouriteAction(form: FormData) {
  const w = await who(form);
  if (!w) return;
  await setFavourite(w.userId, w.recommendationId, String(form.get("trackId") ?? "") || null);
  refresh(w.recommendationId);
}

export interface CommentState {
  error?: string;
  okAt?: number;
}

export async function commentAction(_prev: CommentState, form: FormData): Promise<CommentState> {
  const w = await who(form);
  if (!w) return { error: "Sign in first." };
  const voice = await voiceFromForm(form);
  if (voice && "error" in voice) return { error: voice.error };
  const text = String(form.get("comment") ?? "");
  if (!text.trim() && !voice) return { error: "Write something or record a voice note." };
  await addComment(w.userId, w.recommendationId, text, voice ?? undefined);
  refresh(w.recommendationId);
  return { okAt: Date.now() };
}

export async function listenedAction(form: FormData) {
  const w = await who(form);
  if (!w) return;
  await markListened(w.userId, w.recommendationId);
  refresh(w.recommendationId);
}

export async function heardBeforeAction(form: FormData) {
  const w = await who(form);
  if (!w) return;
  await setHeardBefore(w.userId, w.recommendationId, form.get("heardBefore") === "yes");
  refresh(w.recommendationId);
}
