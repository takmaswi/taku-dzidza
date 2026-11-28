import { Sparkles } from "lucide-react";
import { copy } from "../../copy/en";

/**
 * "Personal from the first question": a sample of what a learner said at sign
 * up, and the first session Taku built from it: its opening message and the
 * suggested first steps. Static, so it reads the same with less motion.
 */
export function StartCard() {
  const t = copy.landing.start;
  return (
    <div className="st raised">
      <span className="eyebrow">{t.card}</span>
      <dl className="st-answers">
        {t.answers.map((a) => (
          <div key={a.label}>
            <dt>{a.label}</dt>
            <dd>{a.value}</dd>
          </div>
        ))}
      </dl>
      <p className="st-taku">
        <Sparkles size={16} aria-hidden="true" />
        <span>{t.opening}</span>
      </p>
      <ul className="st-next" aria-label={t.nextLabel}>
        {t.next.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
    </div>
  );
}
