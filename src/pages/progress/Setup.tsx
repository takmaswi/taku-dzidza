import { CalendarDays, Check, ListChecks } from "lucide-react";
import { Link } from "react-router";
import type { Doc } from "../../../convex/_generated/dataModel";
import { copy } from "../../copy/en";
import { AddTopics } from "./AddTopics";

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });

interface SetupProps {
  profile: Doc<"profiles">;
  exam: { label: string; date: string } | null;
  onAdded: (added: number) => void;
}

/**
 * Progress before any topics exist (docs/FIX_ROUND_2.md section 6): one card
 * with two steps, the exam date and the topics, in place of three cards that
 * each asked for something. Today's setup button lands here (#setup).
 */
export function ProgressSetup({ profile, exam, onAdded }: SetupProps) {
  const t = copy.progress;
  return (
    <section id="setup" className="panel progress-setup" aria-labelledby="progress-setup" data-testid="progress-setup">
      <h2 id="progress-setup">{t.setupTitle}</h2>
      <p className="soft">{t.setupLine}</p>
      <ol className="setup-steps">
        <li className={exam !== null ? "setup-step done" : "setup-step"}>
          <span className="setup-num" aria-hidden="true">
            {exam !== null ? <Check size={16} /> : "1"}
          </span>
          <div className="setup-body">
            <h3>
              <CalendarDays size={16} aria-hidden="true" /> {t.stepExam}
            </h3>
            {exam === null ? (
              <>
                <p className="soft">{t.noExam}</p>
                <Link to="/settings#studies" className="pill small">
                  {t.addExam}
                </Link>
              </>
            ) : (
              <>
                <p>{t.examOn(exam.label, DATE.format(new Date(`${exam.date}T00:00:00`)))}</p>
                <Link to="/settings#studies" className="pill ghost small">
                  {t.changeExams}
                </Link>
              </>
            )}
          </div>
        </li>
        <li className="setup-step">
          <span className="setup-num" aria-hidden="true">
            2
          </span>
          <div className="setup-body">
            <h3>
              <ListChecks size={16} aria-hidden="true" /> {t.stepTopics}
            </h3>
            <AddTopics profile={profile} examLabel={exam?.label ?? null} onAdded={onAdded} />
          </div>
        </li>
      </ol>
    </section>
  );
}
