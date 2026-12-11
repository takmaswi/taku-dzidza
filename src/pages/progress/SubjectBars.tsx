import { useFirstView } from "../../components/motion/hooks";
import { copy } from "../../copy/en";
import { subjectBars } from "./subjectStats";
import type { TopicView } from "./TopicList";

const MAX_BARS = 8;

/**
 * Covered by subject: one bar per subject on a quiet track, soft bars, and
 * the strongest subject in ink with its value on a honey cap. Each bar also
 * carries its subject and count as text, so nothing rests on colour alone.
 * One series, so no legend. Hidden when there is only one subject: the bar
 * above already says it.
 */
export function SubjectBars({ topics }: { topics: readonly TopicView[] }) {
  const t = copy.progress;
  // The bars grow from the baseline with a spring on their first view in a visit (src/styles/motion.css, .bar-grow).
  const first = useFirstView("subject-bars");
  const all = subjectBars(topics);
  if (all.length < 2) return null;
  const bars = all.slice(0, MAX_BARS);
  const peak = Math.max(...bars.map((b) => b.percent));
  const peakIndex = peak > 0 ? bars.findIndex((b) => b.percent === peak) : -1;
  return (
    <figure className="subject-bars" aria-labelledby="subject-bars-title">
      <figcaption id="subject-bars-title" className="progress-label">
        {t.subjectsTitle}
      </figcaption>
      <ul className="sb-plot" style={{ ["--bars" as string]: bars.length }}>
        {bars.map((b, i) => (
          <li key={b.subject} className={`sb-col${i === peakIndex ? " peak" : ""}`} title={t.subjectLine(b.subject, b.percent, b.covered, b.total)}>
            <span className="sr-only">{t.subjectLine(b.subject, b.percent, b.covered, b.total)}</span>
            <span className="sb-track" aria-hidden="true">
              <span className={`sb-fill${first ? " bar-grow" : ""}`} style={{ height: `${b.percent}%`, ["--i" as string]: i }}>
                {i === peakIndex && <span className="sb-cap">{b.percent}%</span>}
              </span>
            </span>
            <span className="sb-name" aria-hidden="true">
              {b.subject}
            </span>
            <span className="sb-value" aria-hidden="true">
              {t.subjectValue(b.covered, b.total)}
            </span>
          </li>
        ))}
      </ul>
      {all.length > MAX_BARS && <p className="soft small-text">{t.subjectsMore(all.length - MAX_BARS)}</p>}
    </figure>
  );
}
