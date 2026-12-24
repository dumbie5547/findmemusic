/**
 * Quick feedback on a drop. Three reactions instead of the old sheets' 1 to 10 rating: quicker
 * to give, and nobody has to justify a 6. Scores are only used to rank drops in the Sunday Mix.
 */
export const REACTIONS = ["loved", "liked", "not_for_me"] as const;
export type Reaction = (typeof REACTIONS)[number];

export const REACTION_LABEL: Record<Reaction, string> = {
  loved: "Loved it",
  liked: "Liked it",
  not_for_me: "Not for me",
};

export const REACTION_EMOJI: Record<Reaction, string> = { loved: "❤️", liked: "👍", not_for_me: "🤷" };

const SCORE: Record<Reaction, number> = { loved: 2, liked: 1, not_for_me: 0 };

export function isReaction(x: unknown): x is Reaction {
  return typeof x === "string" && (REACTIONS as readonly string[]).includes(x);
}

/** A drop's score from its reactions: loved 2, liked 1, not for me 0. */
export function reactionScore(reactions: readonly Reaction[]): number {
  return reactions.reduce((s, r) => s + SCORE[r], 0);
}

/** Counts per reaction, in display order, leaving out zeros. */
export function reactionCounts(reactions: readonly Reaction[]): { reaction: Reaction; count: number }[] {
  return REACTIONS.map((reaction) => ({ reaction, count: reactions.filter((r) => r === reaction).length })).filter((c) => c.count > 0);
}
