import type { ReactNode } from "react";
import { Link } from "react-router";
import { GUEST_OPEN, START_HREF } from "./guestOpen";

/**
 * "Start studying": straight into the app as a guest when /try is open
 * (src/plans/GuestTry.tsx), else to sign up. /try is a plain link so it loads
 * afresh with the policy that lets Turnstile run (worker/guest.ts).
 */
export function StartLink({ className, children, onClick }: { className?: string; children: ReactNode; onClick?: () => void }) {
  if (GUEST_OPEN) {
    return (
      <a href={START_HREF} className={className} onClick={onClick}>
        {children}
      </a>
    );
  }
  return (
    <Link to={START_HREF} className={className} onClick={onClick}>
      {children}
    </Link>
  );
}
