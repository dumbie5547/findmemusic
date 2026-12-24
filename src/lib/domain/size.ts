/** Drop sizes shown in the Crate, set from total listening time, never picked by the sharer. */
export type DropSize = "snack" | "side" | "full";

const TEN_MINUTES = 10 * 60 * 1000;
const THIRTY_MINUTES = 30 * 60 * 1000;

export function dropSize(totalDurationMs: number): DropSize {
  if (totalDurationMs < TEN_MINUTES) return "snack";
  if (totalDurationMs <= THIRTY_MINUTES) return "side";
  return "full";
}

export const DROP_SIZE_LABEL: Record<DropSize, string> = {
  snack: "Snack · under 10 min",
  side: "Side · 10 to 30 min",
  full: "Full · 30+ min",
};
