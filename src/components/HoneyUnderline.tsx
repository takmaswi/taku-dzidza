import type { ReactNode } from "react";

/**
 * An accent word with a hand drawn honey brush stroke under it. The stroke
 * draws in once and shimmers gently when motion is allowed; otherwise it is
 * simply there (src/styles/motion.css).
 */
export function HoneyUnderline({ children }: { children: ReactNode }) {
  return (
    <span className="honey-word">
      {children}
      <svg className="honey-stroke" viewBox="0 0 200 20" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <path pathLength={1} d="M4 13 C 38 6, 72 15, 104 10 S 166 5, 196 11" />
      </svg>
    </span>
  );
}
