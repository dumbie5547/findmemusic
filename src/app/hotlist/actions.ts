"use server";

import { revalidatePath } from "next/cache";
import { confirmPick, dismissPick } from "@/lib/hotlist";
import { getSession } from "@/lib/session";

export async function sharePickAction(form: FormData) {
  const { userId } = await getSession();
  if (!userId) return;
  await confirmPick(userId, String(form.get("pickId")), String(form.get("reason") ?? ""));
  revalidatePath("/hotlist");
}

export async function dismissPickAction(form: FormData) {
  const { userId } = await getSession();
  if (!userId) return;
  await dismissPick(userId, String(form.get("pickId")));
  revalidatePath("/hotlist");
}
