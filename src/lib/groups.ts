import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, schema } from "./db";
import { STARTER_CATEGORIES } from "./db/seed";

/** The group a user belongs to. The app starts with one group; the schema allows more. */
export async function groupFor(userId: string) {
  const [row] = await db
    .select({ id: schema.groups.id, name: schema.groups.name, inviteCode: schema.groups.inviteCode })
    .from(schema.groupMembers)
    .innerJoin(schema.groups, eq(schema.groups.id, schema.groupMembers.groupId))
    .where(eq(schema.groupMembers.userId, userId))
    .limit(1);
  return row ?? null;
}

/** First sign-in with no invite: if no group exists yet, this person starts one. */
export async function joinOrCreate(userId: string, inviteCode?: string) {
  if (await groupFor(userId)) return;
  if (inviteCode) {
    const [g] = await db.select().from(schema.groups).where(eq(schema.groups.inviteCode, inviteCode));
    if (g) {
      await db.insert(schema.groupMembers).values({ groupId: g.id, userId }).onConflictDoNothing();
      return;
    }
  }
  const [any] = await db.select({ id: schema.groups.id }).from(schema.groups).limit(1);
  if (any) return; // Groups exist and this person has no valid invite: they wait for one.
  await db.transaction(async (tx) => {
    const [g] = await tx
      .insert(schema.groups)
      .values({ name: "The Crate", inviteCode: randomBytes(6).toString("base64url"), createdBy: userId })
      .returning();
    await tx.insert(schema.groupMembers).values({ groupId: g.id, userId, role: "owner" });
    await tx.insert(schema.categories).values(STARTER_CATEGORIES.map((c) => ({ ...c, groupId: g.id })));
  });
}
