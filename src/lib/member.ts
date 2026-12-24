import { groupFor } from "./groups";
import { getSession } from "./session";

/** The signed-in person and their group, or null if either is missing. */
export async function currentMember() {
  const { userId } = await getSession();
  if (!userId) return null;
  const group = await groupFor(userId);
  return group ? { userId, group } : null;
}
