import { m } from "motion/react";

/** One spring for every sliding active pill: quick, with a whisper of bounce. */
export const PILL_SPRING = { type: "spring", duration: 0.38, bounce: 0.16 } as const;

/**
 * The active pill behind the current item of a group (rail, dock, Labs
 * filter, Settings sections). Rendered only inside the active item; the
 * shared layoutId lets it slide from the item it left.
 */
export function SlidingPill({ id, className = "" }: { id: string; className?: string }) {
  return <m.span layoutId={id} className={`slide-pill ${className}`.trim()} transition={PILL_SPRING} aria-hidden="true" />;
}
