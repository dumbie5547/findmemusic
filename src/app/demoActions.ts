"use server";

import { revalidatePath } from "next/cache";
import { playToListen } from "@/lib/demo/listen";
import { getSession } from "@/lib/session";
import { demoMode } from "@/lib/spotify/transport";
import { syncAll } from "@/lib/sync";

/** Demo only: play everything in your To listen playlist, then run the sync the schedule would run. */
export async function demoListenAction() {
  const { userId } = await getSession();
  if (!demoMode() || !userId) return;
  await playToListen(userId);
  await syncAll();
  revalidatePath("/");
}

/** Demo only: run the 30-minute sync now. */
export async function demoSyncAction() {
  if (!demoMode()) return;
  await syncAll();
  revalidatePath("/");
}
