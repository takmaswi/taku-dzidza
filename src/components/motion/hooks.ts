import { useEffect, useRef, useState, type RefObject } from "react";
import { motionAllowed } from "../../motion";

const seen = new Set<string>();

/**
 * True the first time this key renders in this visit, false after: entrances
 * such as staggered cards and counting numbers play on the first view only.
 * Marked in an effect, so React's double render in development still sees true.
 */
export function useFirstView(key: string): boolean {
  const [first] = useState(() => !seen.has(key));
  useEffect(() => {
    seen.add(key);
  }, [key]);
  return first;
}

const COUNT_MS = 650;

/**
 * Counts a number up from zero once, the first time it is shown, with a
 * strong ease out. Without motion, or after the first view, it is simply the number.
 */
export function useCountUp(target: number | undefined, run: boolean): number | undefined {
  const [shown, setShown] = useState<number | undefined>(() => (run && target !== undefined && motionAllowed() ? 0 : target));
  const counted = useRef(false);
  useEffect(() => {
    if (target === undefined) return;
    if (!run || counted.current || !motionAllowed()) {
      setShown(target);
      return;
    }
    counted.current = true;
    let frame = 0;
    let done = false;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / COUNT_MS);
      setShown(Math.round(target * (1 - (1 - p) ** 3)));
      if (p < 1) frame = requestAnimationFrame(tick);
      else done = true;
    };
    frame = requestAnimationFrame(tick);
    return () => {
      // React's development double run (and a target that arrives late) restarts the count rather than skipping it.
      cancelAnimationFrame(frame);
      if (!done) counted.current = false;
    };
  }, [target, run]);
  return shown;
}

/**
 * Below the fold, a group's items rise in 40 ms apart the first time the group
 * scrolls into view in this visit (src/styles/motion.css, data-stagger). A
 * group already on screen is left to the page entrance. Without motion, or
 * without IntersectionObserver, nothing is hidden.
 */
export function useStaggerIn<T extends HTMLElement>(key: string): RefObject<T | null> {
  const first = useFirstView(key);
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!first || el === null || !motionAllowed() || typeof IntersectionObserver === "undefined") return;
    if (el.getBoundingClientRect().top < window.innerHeight) return;
    el.dataset.stagger = "wait";
    const watch = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        el.dataset.stagger = "go";
        watch.disconnect();
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    watch.observe(el);
    return () => {
      watch.disconnect();
      if (el.dataset.stagger === "wait") delete el.dataset.stagger;
    };
  }, [first]);
  return ref;
}
