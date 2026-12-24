"use server";

import { revalidatePath } from "next/cache";
import { createDrop } from "@/lib/drops";
import { groupFor } from "@/lib/groups";
import { getSession } from "@/lib/session";
import { voiceFromForm } from "@/lib/voice";

export interface DropFormState {
  error?: string;
  ok?: boolean;
  okAt?: number;
}

export async function dropAction(_prev: DropFormState, form: FormData): Promise<DropFormState> {
  const { userId } = await getSession();
  if (!userId) return { error: "Sign in first." };
  const group = await groupFor(userId);
  if (!group) return { error: "You're not in a group yet. Ask for an invite link." };

  const voice = await voiceFromForm(form);
  if (voice && "error" in voice) return { error: voice.error };
  const links = String(form.get("links") ?? "").split(/\s+/);
  const result = await createDrop({
    userId,
    groupId: group.id,
    links,
    reasonText: String(form.get("reason") ?? ""),
    categoryIds: form.getAll("category").map(String),
    voice: voice ?? undefined,
  });
  if (!result.ok) return { error: result.error };
  revalidatePath("/");
  return { ok: true, okAt: Date.now() };
}
