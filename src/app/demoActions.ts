"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { addDemoHistory } from "@/lib/demo/history";
import { resetDemo } from "@/lib/demo/seed";
import { playSomethingNew, playToListen } from "@/lib/demo/listen";
import { getSession } from "@/lib/session";
import { demoMode } from "@/lib/spotify/transport";
import { currentMember } from "@/lib/member";
import { buildWeeklyMix } from "@/lib/sundayMix";
import { syncAll } from "@/lib/sync";

/** Demo only: play everything in your To listen playlist, then run the sync the schedule would run. */
export async function demoListenAction() {
  const { userId } = await getSession();
  if (!demoMode() || !userId) return;
  await playToListen(userId);
  await syncAll();
  revalidatePath("/", "layout");
}

/** Demo only: run the 30-minute sync now. */
export async function demoSyncAction() {
  if (!demoMode()) return;
  await syncAll();
  revalidatePath("/", "layout");
}

/** Demo only: discover a new artist, play them a few times, and sync so the Hotlist can suggest them. */
export async function demoPlayNewAction() {
  const { userId } = await getSession();
  if (!demoMode() || !userId) return;
  await playSomethingNew(userId);
  await syncAll();
  revalidatePath("/hotlist");
}

/** Demo only: build this week's Sunday Mix now instead of on Sunday evening, then sync playlists. */
export async function demoBuildMixAction() {
  const member = await currentMember();
  if (!demoMode() || !member) return;
  await buildWeeklyMix(member.group.id, new Date(), true);
  await syncAll();
  revalidatePath("/mix");
}

/** Demo only: wipe the demo and sign out, so the next sign-in starts from fresh sample data. */
export async function demoResetAction() {
  if (!demoMode()) return;
  await resetDemo();
  (await getSession()).destroy();
  redirect("/");
}

/** Demo only: make up a year of history so the Story has something to tell. */
export async function demoHistoryAction() {
  const member = await currentMember();
  if (!demoMode() || !member) return;
  await addDemoHistory(member.group.id);
  revalidatePath("/story");
}
