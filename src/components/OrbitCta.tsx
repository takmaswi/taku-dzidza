import type { ReactNode } from "react";
import { Link } from "react-router";

/**
 * A round ink call to action inside an asymmetric orbit: a long soft arc and a
 * short honey arc that turn 52 degrees on hover (src/styles/motion.css).
 */
export function OrbitCta({ to, label, children }: { to: string; label: string; children: ReactNode }) {
  return (
    <span className="orbit-cta">
      <svg className="orbit-ring" viewBox="0 0 72 72" aria-hidden="true" focusable="false">
        <circle className="orbit-ink" cx="36" cy="36" r="33" pathLength={100} strokeDasharray="62 38" strokeDashoffset="8" />
        <circle className="orbit-honey" cx="36" cy="36" r="33" pathLength={100} strokeDasharray="16 84" strokeDashoffset="-60" />
      </svg>
      <Link to={to} aria-label={label} title={label}>
        {children}
      </Link>
    </span>
  );
}
