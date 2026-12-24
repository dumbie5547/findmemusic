"use server";

import { revalidatePath } from "next/cache";
import { createDrop } from "@/lib/drops";
import { groupFor } from "@/lib/groups";
import { getSession } from "@/lib/session";

export interface DropFormState {
  error?: string;
  ok?: boolean;
}

export async function dropAction(_prev: DropFormState, form: FormData): Promise<DropFormState> {
  const { userId } = await getSession();
  if (!userId) return { error: "Sign in first." };
  const group = await groupFor(userId);
  if (!group) return { error: "You're not in a group yet. Ask for an invite link." };

  const links = String(form.get("links") ?? "").split(/\s+/);
  const result = await createDrop({
    userId,
    groupId: group.id,
    links,
    reasonText: String(form.get("reason") ?? ""),
    categoryIds: form.getAll("category").map(String),
  });
  if (!result.ok) return { error: result.error };
  revalidatePath("/");
  return { ok: true };
}
