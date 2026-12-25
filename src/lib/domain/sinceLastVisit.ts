/**
 * "Since you were last here": new drops from friends, and the love and comments your own drops
 * got. Positive only: a "not for me" shows on the drop itself, not as news. Nothing about what
 * you haven't listened to.
 */
export interface SinceInput {
  me: string;
  since: Date;
  drops: { id: string; title: string; fromId: string; from: string; createdAt: Date }[];
  feedback: { dropId: string; userId: string; user: string; reaction: string | null; hasComment: boolean; createdAt: Date }[];
}

export interface OnYourDrop {
  dropId: string;
  title: string;
  loved: string[];
  liked: string[];
  commented: string[];
}

export interface SinceLastVisit {
  newDrops: number;
  newFrom: string[];
  onYours: OnYourDrop[];
}

export function sinceLastVisit({ me, since, drops, feedback }: SinceInput): SinceLastVisit | null {
  const fresh = drops.filter((d) => d.fromId !== me && d.createdAt > since);
  const mine = new Map(drops.filter((d) => d.fromId === me).map((d) => [d.id, d]));
  const byDrop = new Map<string, OnYourDrop>();
  for (const f of feedback) {
    const drop = mine.get(f.dropId);
    if (!drop || f.userId === me || f.createdAt <= since) continue;
    const entry = byDrop.get(f.dropId) ?? { dropId: f.dropId, title: drop.title, loved: [], liked: [], commented: [] };
    const add = (xs: string[]) => !xs.includes(f.user) && xs.push(f.user);
    if (f.reaction === "loved") add(entry.loved);
    if (f.reaction === "liked") add(entry.liked);
    if (f.hasComment) add(entry.commented);
    if (entry.loved.length + entry.liked.length + entry.commented.length) byDrop.set(f.dropId, entry);
  }
  const onYours = [...byDrop.values()];
  if (!fresh.length && !onYours.length) return null;
  return { newDrops: fresh.length, newFrom: [...new Set(fresh.map((d) => d.from))], onYours };
}
