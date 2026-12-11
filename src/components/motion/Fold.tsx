import { AnimatePresence, m } from "motion/react";
import type { ReactNode } from "react";

const EASE_OUT = [0.23, 1, 0.32, 1] as const;

/** Shows or folds its content away with a short height and fade animation (the trial strip, the Today panel). */
export function Fold({ show, children, className }: { show: boolean; children: ReactNode; className?: string }) {
  return (
    <AnimatePresence initial={false}>
      {show && (
        <m.div
          key="fold"
          className={className}
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1, transition: { duration: 0.24, ease: EASE_OUT } }}
          exit={{ height: 0, opacity: 0, transition: { duration: 0.2, ease: EASE_OUT } }}
          style={{ overflow: "hidden" }}
        >
          {children}
        </m.div>
      )}
    </AnimatePresence>
  );
}
