import { X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router";
import { Cutout } from "../components/Art";
import { BrandMark } from "../components/BrandMark";
import { copy } from "../copy/en";
import { GUEST_OPEN, START_HREF } from "./guestOpen";

/**
 * "Start studying": a centred welcome, the way study and AI apps greet a new
 * visitor. Create a free account is the main way in, Log in sits under it,
 * and trying 3 questions without an account is a quiet link (a plain link,
 * so /try loads afresh with the policy that lets Turnstile run,
 * worker/guest.ts). With /try closed it goes straight to sign up.
 */
export function StartLink({ className, children, onClick }: { className?: string; children: ReactNode; onClick?: () => void }) {
  const [open, setOpen] = useState(false);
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
      {open && createPortal(<StartDialog onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

function StartDialog({ onClose }: { onClose: () => void }) {
  const t = copy.guest.start;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    box.current?.focus();
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = before;
    };
  }, [onClose]);
  return (
    <div className="start-layer">
      <div className="start-scrim" onClick={onClose} />
      <div className="start-dialog" role="dialog" aria-modal="true" aria-labelledby="start-title" tabIndex={-1} ref={box} data-testid="start-choice">
        <div className="start-art" aria-hidden="true">
          <Cutout slug="learner-snap-notes" alt="" sizes="(min-width: 760px) 300px, 0px" eager />
        </div>
        <div className="start-body">
          <button type="button" className="start-close" aria-label={t.close} onClick={onClose}>
            <X size={20} aria-hidden="true" />
          </button>
          <BrandMark className="start-mark" />
          <h2 id="start-title">{t.title}</h2>
          <p className="start-lead">{t.lead}</p>
          <Link to="/signin?mode=signUp" className="start-primary" onClick={onClose} data-testid="start-signup">
            {t.create}
          </Link>
          <Link to="/signin" className="start-secondary" onClick={onClose} data-testid="start-signin">
            {t.logIn}
          </Link>
          <a href="/try" className="start-try" data-testid="start-try">
            {t.tryFirst}
          </a>
        </div>
      </div>
    </div>
  );
}
