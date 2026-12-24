"use server";

import { revalidatePath } from "next/cache";
import { updateArea } from "@/lib/compare";
import { getSession } from "@/lib/session";

export async function areaAction(form: FormData) {
  const { userId } = await getSession();
  if (!userId) return;
  await updateArea(userId, String(form.get("homeArea") ?? ""), Number(form.get("radius")) || null);
  revalidatePath("/you");
}
