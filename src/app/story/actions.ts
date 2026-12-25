"use server";

import { currentMember } from "@/lib/member";
import { makeYearPlaylist } from "@/lib/story";

export interface YearPlaylistState {
  done?: number;
  error?: string;
}

export async function yearPlaylistAction(_prev: YearPlaylistState, form: FormData): Promise<YearPlaylistState> {
  const member = await currentMember();
  if (!member) return { error: "Sign in first." };
  const year = Number(form.get("year"));
  if (!Number.isInteger(year) || year < 2020 || year > 2100) return { error: "That year doesn't look right." };
  try {
    const done = await makeYearPlaylist(member.userId, member.group.id, year);
    return done ? { done } : { error: "No drops that year yet." };
  } catch (e) {
    console.error("year playlist", e);
    return { error: "Spotify didn't take it. Try again in a minute." };
  }
}
