import { BookOpenText, Calculator, Briefcase, CloudSun, FlaskConical, Landmark, PenLine, Scale, Sigma, Sparkles } from "lucide-react";
import { useFirstView } from "../../components/motion/hooks";
import { prettyPlain } from "../../components/math";
import { starterSubject, type StarterSubject } from "./starterSubject";

const ICONS: Record<StarterSubject, typeof Sparkles> = {
  maths: Sigma,
  science: FlaskConical,
  history: Landmark,
  geography: CloudSun,
  accounting: Calculator,
  business: Briefcase,
  writing: PenLine,
  law: Scale,
  general: BookOpenText,
};

/**
 * The starter questions on an empty Ask Taku page as small cards with a
 * subject icon. They rise in 40 ms apart the first time the page opens in a
 * visit, lift on hover and catch a soft glow under the pointer.
 */
export function StarterCards({ starters, onPick, disabled }: { starters: readonly string[]; onPick: (question: string) => void; disabled: boolean }) {
  const first = useFirstView("chat-starters");
  return (
    <div className={`chips starter-cards${first ? " stagger-in" : ""}`}>
      {starters.map((s) => {
        const Icon = ICONS[starterSubject(s)];
        return (
          <button key={s} type="button" className="starter-card lift spotlight" onClick={() => onPick(s)} disabled={disabled}>
            <span className="starter-icon" aria-hidden="true">
              <Icon size={16} />
            </span>
            <span>{prettyPlain(s)}</span>
          </button>
        );
      })}
    </div>
  );
}
