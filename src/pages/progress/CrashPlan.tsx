import { useAction, useMutation } from "convex/react";
import { CheckCircle2, Circle, Zap } from "lucide-react";
import { useState } from "react";
import { api } from "../../../convex/_generated/api";
import type { Doc } from "../../../convex/_generated/dataModel";
import { errorText } from "../../access";
import { copy } from "../../copy/en";

const DAY = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "long", timeZone: "UTC" });
const LONG = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
const SHOWN = 7;

const fmt = (f: Intl.DateTimeFormat, day: string) => f.format(new Date(`${day}T00:00:00Z`));

/** The button that builds a crash plan. Primary when the pace does not fit. */
export function CrashButton({ primary, label = copy.progress.crash }: { primary: boolean; label?: string }) {
  const build = useAction(api.study.crash.build);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await build({});
      if (!r.ok) setError(r.message);
    } catch (e) {
      setError(errorText(e, copy.errors.generic));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="crash-build">
      <button type="button" className={primary ? "pill" : "pill ghost"} onClick={() => void go()} disabled={busy}>
        <Zap size={16} aria-hidden="true" /> {busy ? copy.progress.crashBusy : label}
      </button>
      <small className="soft">{copy.progress.crashUses}</small>
      {error !== null && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** A saved crash plan: the days from today, each ticked off when done. */
export function CrashPlan({ plan, examDate, today }: { plan: Doc<"studyPlans">; examDate: string | null; today: string }) {
  const t = copy.progress;
  const tick = useMutation(api.study.crash.tick);
  const [all, setAll] = useState(false);
  const days = plan.days.map((d, i) => ({ ...d, i }));
  const ahead = days.filter((d) => d.date >= today || !d.done);
  const shown = all ? days : ahead.slice(0, SHOWN);
  const done = plan.days.filter((d) => d.done).length;
  const old = examDate !== plan.examDate;

  return (
    <section className="panel crash-plan" aria-labelledby="crash-title">
      <span className="progress-label" id="crash-title">
        <Zap size={16} aria-hidden="true" /> {t.crashTitle}
      </span>
      <p className="lead">{t.crashFor(plan.examLabel, fmt(LONG, plan.examDate))}</p>
      <p className="soft">{t.crashProgress(done, plan.days.length)}</p>
      {old && <p>{t.crashOld}</p>}
      <ol className="crash-days">
        {shown.map((d) => {
          const name = d.date === today ? t.crashToday : fmt(DAY, d.date);
          return (
            <li key={d.i} className={d.done ? "is-done" : undefined}>
              <button type="button" className="topic-tick" aria-pressed={d.done} aria-label={d.done ? t.crashMarkTodo(name) : t.crashMarkDone(name)} onClick={() => void tick({ planId: plan._id, index: d.i, done: !d.done })}>
                {d.done ? <CheckCircle2 size={20} aria-hidden="true" /> : <Circle size={20} aria-hidden="true" />}
              </button>
              <span className="crash-day">
                <b>
                  {t.crashDay(d.i + 1)}, {name}
                </b>
                <span>{d.topics.length > 0 ? d.topics.join(", ") : t.crashGeneral}</span>
                <small className="soft">{d.focus ?? (d.kind === "learn" ? t.crashLearn : t.crashRevise)}</small>
              </span>
              <span className="topic-status">{d.done ? t.crashDone : t.crashTodo}</span>
            </li>
          );
        })}
      </ol>
      {days.length > SHOWN && (
        <button type="button" className="link-quiet" onClick={() => setAll(!all)}>
          {all ? t.crashFewer : t.crashAll(days.length)}
        </button>
      )}
      {(old || done === plan.days.length) && <CrashButton primary={old} label={t.crashAgain} />}
    </section>
  );
}
