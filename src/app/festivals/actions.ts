"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { addActs, createFestival, makeFestivalPlaylist, setGoing } from "@/lib/festivals";
import { currentMember } from "@/lib/member";

export interface FestivalFormState {
  error?: string;
}

export async function createFestivalAction(_prev: FestivalFormState, form: FormData): Promise<FestivalFormState> {
  const member = await currentMember();
  if (!member) return { error: "Sign in first." };
  const res = await createFestival({
    userId: member.userId,
    groupId: member.group.id,
    name: String(form.get("name") ?? ""),
    startsOn: String(form.get("startsOn") ?? ""),
    place: String(form.get("place") ?? ""),
    lineup: String(form.get("lineup") ?? ""),
  });
  if (!res.ok) return { error: res.error };
  revalidatePath("/festivals");
  redirect(`/festivals/${res.id}`);
}

const festivalIdOf = (form: FormData) => String(form.get("festivalId") ?? "");

export async function goingAction(form: FormData) {
  const member = await currentMember();
  if (!member) return;
  const id = festivalIdOf(form);
  await setGoing(member.userId, id, form.get("going") === "yes");
  revalidatePath("/festivals");
  revalidatePath(`/festivals/${id}`);
}

export async function addActsAction(form: FormData) {
  const member = await currentMember();
  if (!member) return;
  const id = festivalIdOf(form);
  await addActs(member.userId, id, String(form.get("lineup") ?? ""));
  revalidatePath(`/festivals/${id}`);
}

export async function festivalPlaylistAction(form: FormData) {
  const member = await currentMember();
  if (!member) return;
  const id = festivalIdOf(form);
  await makeFestivalPlaylist(member.userId, id);
  revalidatePath(`/festivals/${id}`);
}
