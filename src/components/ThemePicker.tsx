import { Check } from "lucide-react";
import { copy } from "../copy/en";
import { LOOKS, lookOf, setSurface, setThemeMode, type Look } from "../theme";
import { useSurface, useThemeMode } from "./ThemeToggle";

/**
 * Four looks as small pictures of the app: Daylight (the default), Obsidian,
 * Paper and Linen. Their ids stay kyoto-light and kyoto-obsidian inside the
 * code; only the names the learner reads changed (docs/UI_RESCUE_PLAN.md section 1). A look is light or dark on a clean or textured
 * surface, both kept on this device. High contrast is not a look: it is an
 * accessibility switch in Settings that sits on top of whichever look is picked.
 */
export function ThemePicker() {
  const t = copy.theme;
  const mode = useThemeMode();
  const surface = useSurface();
  const current: Look = lookOf(mode, surface);

  const pick = (o: (typeof LOOKS)[number]) => {
    if (o.surface !== surface) setSurface(o.surface);
    if (o.mode !== mode) setThemeMode(o.mode);
  };

  return (
    <div className="looks" role="radiogroup" aria-label={t.pickTitle}>
      {LOOKS.map((o) => {
        const on = o.look === current;
        return (
          <button key={o.look} type="button" role="radio" aria-checked={on} className="look" aria-label={t.looks[o.look].name} title={t.looks[o.look].line} onClick={() => pick(o)} data-testid={`look-${o.look}`}>
            <span className={`look-art look-${o.look}`} aria-hidden="true">
              <span className="la-rail" />
              <span className="la-card">
                <span className="la-line w1" />
                <span className="la-line w2" />
                <span className="la-pill" />
              </span>
              <span className="la-bubble" />
            </span>
            <span className="look-name">
              <b>{t.looks[o.look].name}</b>
            </span>
            {on && (
              <span className="look-tick">
                <Check size={13} aria-hidden="true" />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** The first time the app opens on a device: choose a look, then carry on. Esc or Continue keeps whatever is picked. */
export function ThemeWelcome({ onDone }: { onDone: () => void }) {
  const t = copy.theme;
  return (
    <>
      <div className="scrim" />
      <div className="look-dialog" role="dialog" aria-modal="true" aria-labelledby="look-title" data-testid="look-dialog" onKeyDown={(e) => e.key === "Escape" && onDone()}>
        <h2 id="look-title">{t.pickTitle}</h2>
        <p className="soft">{t.pickLead}</p>
        <ThemePicker />
        <div className="actions">
          <button type="button" className="pill" onClick={onDone} autoFocus>
            {t.pickDone}
          </button>
        </div>
      </div>
    </>
  );
}
