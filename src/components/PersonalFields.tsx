import { Check, Plus, X } from "lucide-react";
import { useState } from "react";
import { MAX_EXAM_DATES, MAX_PREFS, MAX_SUBJECTS, STUDY_PREFS, STUDYING_SUGGESTIONS, SUBJECT_SUGGESTIONS, inferStudyingFor, type ExamDate, type StudyPref } from "../../convex/accounts/personal";
import { copy } from "../copy/en";

/**
 * The answers that shape a learner's sessions (convex/accounts/personal.ts),
 * shared by onboarding and Settings: what they study, subjects, exam dates and
 * how they like to study. Suggestions are a tap; typing is always allowed.
 */

export function StudyingField({ value, onChange, id = "studying" }: { value: string; onChange: (v: string) => void; id?: string }) {
  const t = copy.onboarding;
  return (
    <div className="field">
      <label htmlFor={id}>{t.studyingLabel}</label>
      <input id={id} type="text" maxLength={80} enterKeyHint="next" placeholder={t.studyingPlaceholder} value={value} onChange={(e) => onChange(e.target.value)} />
      <div className="chips" role="group" aria-label={t.suggestions}>
        {STUDYING_SUGGESTIONS.map((s) => (
          <button key={s} type="button" className="chip" aria-pressed={value === s} onClick={() => onChange(s)}>
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}

export function SubjectsField({ studying, value, onChange, id = "subjects" }: { studying: string; value: string[]; onChange: (v: string[]) => void; id?: string }) {
  const t = copy.onboarding;
  const [draft, setDraft] = useState("");
  const add = (s: string) => {
    const subject = s.trim();
    if (subject === "" || value.length >= MAX_SUBJECTS || value.some((v) => v.toLowerCase() === subject.toLowerCase())) return;
    onChange([...value, subject]);
    setDraft("");
  };
  const suggestions = SUBJECT_SUGGESTIONS[inferStudyingFor(studying)].filter((s) => !value.includes(s));
  return (
    <div className="field">
      <label htmlFor={id}>{t.subjectsLabel}</label>
      {value.length > 0 && (
        <ul className="chips picked-subjects">
          {value.map((s) => (
            <li key={s}>
              <button type="button" className="chip on" aria-label={t.removeSubject(s)} onClick={() => onChange(value.filter((v) => v !== s))}>
                {s} <X size={14} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="inline-add">
        <input
          id={id}
          type="text"
          maxLength={60}
          enterKeyHint="done"
          placeholder={t.subjectsPlaceholder}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add(draft);
            }
          }}
        />
        <button type="button" className="pill small ghost" onClick={() => add(draft)}>
          <Plus size={15} aria-hidden="true" /> {t.addSubject}
        </button>
      </div>
      <div className="chips" role="group" aria-label={t.suggestions}>
        {suggestions.slice(0, 8).map((s) => (
          <button key={s} type="button" className="chip" onClick={() => add(s)}>
            <Plus size={13} aria-hidden="true" /> {s}
          </button>
        ))}
      </div>
    </div>
  );
}

export function DatesField({ value, onChange }: { value: ExamDate[]; onChange: (v: ExamDate[]) => void }) {
  const t = copy.onboarding;
  const rows = value.length === 0 ? [{ label: "", date: "" }] : value;
  const set = (i: number, patch: Partial<ExamDate>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  return (
    <div className="stack-tight">
      {rows.map((r, i) => (
        <div key={i} className="date-row">
          <div className="field">
            <label htmlFor={`exam-label-${i}`}>{t.dateLabel}</label>
            <input id={`exam-label-${i}`} type="text" maxLength={60} enterKeyHint="next" placeholder={t.datePlaceholder} value={r.label} onChange={(e) => set(i, { label: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor={`exam-date-${i}`}>{t.dateDay}</label>
            <input id={`exam-date-${i}`} type="date" value={r.date} onChange={(e) => set(i, { date: e.target.value })} />
          </div>
          {rows.length > 1 && (
            <button type="button" className="icon-button" aria-label={t.removeDate} onClick={() => onChange(rows.filter((_, j) => j !== i))}>
              <X size={18} aria-hidden="true" />
            </button>
          )}
        </div>
      ))}
      {rows.length < MAX_EXAM_DATES && (
        <button type="button" className="pill small ghost" onClick={() => onChange([...rows, { label: "", date: "" }])}>
          <Plus size={15} aria-hidden="true" /> {t.addDate}
        </button>
      )}
    </div>
  );
}

/** Dates with both a name and a day, the only ones worth saving. */
export function completeDates(rows: ExamDate[]): ExamDate[] {
  return rows.filter((r) => r.label.trim() !== "" && r.date !== "");
}

export function PrefsField({ value, onChange }: { value: StudyPref[]; onChange: (v: StudyPref[]) => void }) {
  const t = copy.onboarding;
  const toggle = (p: StudyPref) => {
    if (value.includes(p)) onChange(value.filter((v) => v !== p));
    else if (value.length < MAX_PREFS) onChange([...value, p]);
    else onChange([...value.slice(1), p]);
  };
  return (
    <div className="choices three" role="group" aria-label={t.howTitle}>
      {STUDY_PREFS.map((p, i) => (
        <button key={p} type="button" className="choice rise" style={{ ["--i" as string]: i }} aria-pressed={value.includes(p)} onClick={() => toggle(p)}>
          <b>{t.prefs[p].name}</b>
          <span>{t.prefs[p].line}</span>
          <span className="ct-tick">
            <Check size={14} aria-hidden="true" />
          </span>
        </button>
      ))}
    </div>
  );
}
