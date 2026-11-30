import { ChevronRight, LogIn, Sparkles, UserPlus } from "lucide-react";
import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router";
import { Sheet } from "../components/ui";
import { copy } from "../copy/en";
import { GUEST_OPEN, START_HREF } from "./guestOpen";

/**
 * "Start studying": opens a short choice, so nobody lands in the app unsure
 * whether they need an account. Try Taku free (3 questions on /try, a plain
 * link so it loads afresh with the policy that lets Turnstile run,
 * worker/guest.ts), create a free account, or sign in on a new device.
 * With /try closed it goes straight to sign up.
 */
export function StartLink({ className, children, onClick }: { className?: string; children: ReactNode; onClick?: () => void }) {
  const [open, setOpen] = useState(false);
  const t = copy.guest.start;
  if (!GUEST_OPEN) {
    return (
      <Link to={START_HREF} className={className} onClick={onClick}>
        {children}
      </Link>
    );
  }
  return (
    <>
      <button
        type="button"
        className={className}
        aria-haspopup="dialog"
        onClick={() => {
          onClick?.();
          setOpen(true);
        }}
      >
        {children}
      </button>
      {open &&
        createPortal(
          <Sheet title={t.title} onClose={() => setOpen(false)} testId="start-choice">
            <div className="start-choices">
              <a href="/try" className="start-choice main" data-testid="start-try">
                <span className="start-icon" aria-hidden="true">
                  <Sparkles size={20} />
                </span>
                <span className="start-text">
                  <b>{t.tryTitle}</b>
                  <small>{t.tryLine}</small>
                </span>
                <ChevronRight size={18} aria-hidden="true" />
              </a>
              <Link to="/signin?mode=signUp" className="start-choice" onClick={() => setOpen(false)} data-testid="start-signup">
                <span className="start-icon" aria-hidden="true">
                  <UserPlus size={20} />
                </span>
                <span className="start-text">
                  <b>{t.newTitle}</b>
                  <small>{t.newLine}</small>
                </span>
                <ChevronRight size={18} aria-hidden="true" />
              </Link>
              <Link to="/signin" className="start-choice" onClick={() => setOpen(false)} data-testid="start-signin">
                <span className="start-icon" aria-hidden="true">
                  <LogIn size={20} />
                </span>
                <span className="start-text">
                  <b>{t.haveTitle}</b>
                  <small>{t.haveLine}</small>
                </span>
                <ChevronRight size={18} aria-hidden="true" />
              </Link>
            </div>
          </Sheet>,
          document.body,
        )}
    </>
  );
}
