import { Menu, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { copy } from "../../copy/en";
import { StartLink } from "../../plans/StartLink";
import { BrandMark } from "../BrandMark";

/** The bar turns compact past this much scroll, and back only under the lower figure. */
const COMPACT_ON = 48;
const COMPACT_OFF = 8;

/**
 * The landing page's own top bar: the mark and name, links to the page's
 * sections, Sign in and Start studying. Once scrolled it gains a soft shadow;
 * its height never changes. On a phone the links fold into a sheet menu.
 */
export function LandingHeader() {
  const t = copy.landing.nav;
  const [compact, setCompact] = useState(false);
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Hysteresis: on past 48 px, off only under 8 px, so small scroll jitter near the top cannot toggle it.
    let frame = 0;
    let on = false;
    const check = () => {
      if (frame !== 0) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const y = window.scrollY;
        const next = on ? y > COMPACT_OFF : y > COMPACT_ON;
        if (next === on) return;
        on = next;
        setCompact(next);
      });
    };
    check();
    addEventListener("scroll", check, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("scroll", check);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    sheet.current?.querySelector<HTMLElement>("a")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!sheet.current?.contains(target) && !button.current?.contains(target)) setOpen(false);
    };
    addEventListener("keydown", onKey);
    addEventListener("pointerdown", onDown);
    return () => {
      removeEventListener("keydown", onKey);
      removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  const close = () => setOpen(false);
  const links = (
    <>
      <a href="#learners" onClick={close}>
        {t.learners}
      </a>
      <a href="#institutions" onClick={close}>
        {t.institutions}
      </a>
      <a href="#marketplace" onClick={close}>
        {t.marketplace}
      </a>
      <Link to="/labs" onClick={close}>
        {t.labs}
      </Link>
      <Link to="/pricing" onClick={close}>
        {t.pricing}
      </Link>
      <Link to="/signin" onClick={close}>
        {t.signIn}
      </Link>
    </>
  );

  return (
    <header className={`l-top${compact ? " compact" : ""}`}>
      <div className="l-top-row">
        <Link to="/" className="l-brand" aria-label={t.home}>
          <BrandMark variant="on-cream" className="l-brand-mark" />
          <span aria-hidden="true">
            <b>{copy.appName}</b> <span className="l-by">{copy.byline}</span>
          </span>
        </Link>
        <nav className="l-nav" aria-label={t.label}>
          {links}
        </nav>
        <StartLink className="pill honey l-start">{t.start}</StartLink>
        <button ref={button} type="button" className="icon-button l-menu" aria-expanded={open} aria-controls="l-sheet" aria-label={open ? t.closeMenu : t.menu} onClick={() => setOpen((o) => !o)}>
          {open ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
        </button>
      </div>
      <div ref={sheet} id="l-sheet" className="l-sheet" hidden={!open}>
        <nav aria-label={t.label}>{links}</nav>
      </div>
    </header>
  );
}
