import { randomBytes } from "node:crypto";
import { and, desc, eq, gte, ne } from "drizzle-orm";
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

export type JoinResult = "member" | "joined" | "created" | "invalid_invite" | "needs_invite";

/** Someone joining late still gets the last fortnight's drops (up to 10), not an empty playlist. */
export const BACKFILL_DAYS = 14;
export const BACKFILL_MAX = 10;

async function backfillRecentDrops(groupId: string, userId: string) {
  const recent = await db
    .select({ id: schema.recommendations.id })
    .from(schema.recommendations)
    .where(
      and(
        eq(schema.recommendations.groupId, groupId),
        ne(schema.recommendations.fromUserId, userId),
        gte(schema.recommendations.createdAt, new Date(Date.now() - BACKFILL_DAYS * 24 * 60 * 60 * 1000)),
      ),
    )
    .orderBy(desc(schema.recommendations.createdAt))
    .limit(BACKFILL_MAX);
  if (recent.length) {
    await db.insert(schema.recipients).values(recent.map((r) => ({ recommendationId: r.id, userId }))).onConflictDoNothing();
  }
}

/** First sign-in with no invite: if no group exists yet, this person starts one. */
export async function joinOrCreate(userId: string, inviteCode?: string): Promise<JoinResult> {
  if (await groupFor(userId)) return "member";
  if (inviteCode) {
    const [g] = await db.select().from(schema.groups).where(eq(schema.groups.inviteCode, inviteCode));
    if (g) {
      await db.insert(schema.groupMembers).values({ groupId: g.id, userId }).onConflictDoNothing();
      await backfillRecentDrops(g.id, userId);
      return "joined";
    }
  }
  const [any] = await db.select({ id: schema.groups.id }).from(schema.groups).limit(1);
  if (any) return inviteCode ? "invalid_invite" : "needs_invite"; // They wait for a working invite.
  await db.transaction(async (tx) => {
    const [g] = await tx
      .insert(schema.groups)
      .values({ name: "The Crate", inviteCode: randomBytes(6).toString("base64url"), createdBy: userId })
      .returning();
    await tx.insert(schema.groupMembers).values({ groupId: g.id, userId, role: "owner" });
    await tx.insert(schema.categories).values(STARTER_CATEGORIES.map((c) => ({ ...c, groupId: g.id })));
  });
  return "created";
}
