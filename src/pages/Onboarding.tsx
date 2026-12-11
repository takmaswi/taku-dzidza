import { useMutation } from "convex/react";
import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Doc } from "../../convex/_generated/dataModel";
import { recommendedMode, type ExamDate, type StudyPref } from "../../convex/accounts/personal";
import type { SupportNeed } from "../../convex/accounts/voices";
import { BrandMark } from "../components/BrandMark";
import { useAppShellMarker } from "../components/Layout";
import { completeDates, DatesField, PrefsField, StudyingField, SubjectsField } from "../components/PersonalFields";
import { SupportPicker, SupportSentence } from "../components/SupportPicker";
import { useFlags } from "../classes/flags";
import { OrgCodeBox } from "../orgs/OrgCodeBox";
import { OrgSearch } from "../orgs/OrgSearch";
import { orgTypesFor } from "../orgs/types";
import { copy } from "../copy/en";

type Step = "what" | "dates" | "how" | "where" | "support";

/**
 * Onboarding after sign up (DECISIONS.md, 28 November 2026), one short
 * question per screen with a progress bar: what you are studying and your
 * subjects, exam or deadline dates, how you like to study, an optional "Where
 * do you study?" (while TEACHER_MODE is on), then what gets in the way, which
 * recommends a mode. Every step has Skip this, and Skip at the top ends it.
 * Each answer is saved as the learner moves on, and shapes the first session
 * (convex/accounts/personal.ts): Taku's opening on the home page, the
 * suggested first steps, the order of the study tools and the study mode.
 */
export default function Onboarding({ profile }: { profile: Doc<"profiles"> }) {
  const t = copy.onboarding;
  // Signed in, so the steps take the learner's look (Daylight on a new device), like the rest of the app.
  useAppShellMarker();
  const setPersonal = useMutation(api.accounts.profiles.setPersonal);
  const finish = useMutation(api.accounts.profiles.finishOnboarding);
  const skip = useMutation(api.accounts.profiles.skipOnboarding);
  const flags = useFlags();
  const steps: readonly Step[] = flags.teacher ? ["what", "dates", "how", "where", "support"] : ["what", "dates", "how", "support"];
  const total = steps.length;
  const [step, setStep] = useState(0);
  const [studying, setStudying] = useState(profile.studying ?? "");
  const [subjects, setSubjects] = useState<string[]>(profile.subjects ?? []);
  const [dates, setDates] = useState<ExamDate[]>(profile.examDates ?? []);
  const [prefs, setPrefs] = useState<StudyPref[]>(profile.studyPrefs ?? []);
  const [support, setSupport] = useState<SupportNeed[]>(profile.support ?? []);
  const [error, setError] = useState<string | null>(null);
  const next = () => setStep((s) => Math.min(s + 1, total - 1));
  const save = (patch: Parameters<typeof setPersonal>[0]) => {
    setError(null);
    void setPersonal(patch)
      .then(next)
      .catch(() => setError(copy.errors.generic));
  };
  const mode = recommendedMode({ studyPrefs: prefs, support, examDates: completeDates(dates) });
  const current = steps[step];

  const footer = (onNext: () => void) => (
    <div className="actions">
      <button type="button" className="pill" onClick={onNext}>
        {current === "support" ? t.start : t.next}
      </button>
      {current !== "support" && (
        <button type="button" className="pill ghost" onClick={next}>
          {t.skipStep}
        </button>
      )}
    </div>
  );

  return (
    <div className="steps-shell">
      <header className="steps-top">
        {step > 0 ? (
          <button type="button" className="icon-button" aria-label={t.back} onClick={() => setStep(step - 1)}>
            <ArrowLeft size={20} aria-hidden="true" />
          </button>
        ) : (
          <BrandMark />
        )}
        <div className="progress" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={step + 1} aria-label={t.stepLabel(step + 1, total)}>
          <span style={{ width: `${((step + 1) / total) * 100}%` }} />
        </div>
        <button type="button" className="pill ghost small" onClick={() => void skip({})}>
          {t.skip}
        </button>
      </header>

      {current === "what" && (
        <section className="step-body step-in" key="what">
          <div>
            <span className="eyebrow">{t.stepLabel(step + 1, total)}</span>
            <h1>{t.whatTitle}</h1>
            <p className="lead soft">{t.whatLead}</p>
          </div>
          <StudyingField value={studying} onChange={setStudying} />
          <SubjectsField studying={studying} value={subjects} onChange={setSubjects} />
          {footer(() => save({ studying, subjects }))}
        </section>
      )}

      {current === "dates" && (
        <section className="step-body step-in" key="dates">
          <div>
            <span className="eyebrow">{t.stepLabel(step + 1, total)}</span>
            <h1>{t.datesTitle}</h1>
            <p className="lead soft">{t.datesLead}</p>
          </div>
          <DatesField value={dates} onChange={setDates} />
          {footer(() => save({ examDates: completeDates(dates) }))}
        </section>
      )}

      {current === "how" && (
        <section className="step-body step-in" key="how">
          <div>
            <span className="eyebrow">{t.stepLabel(step + 1, total)}</span>
            <h1>{t.howTitle}</h1>
            <p className="lead soft">{t.howLead}</p>
          </div>
          <PrefsField value={prefs} onChange={setPrefs} />
          {prefs.length > 0 && <p className="soft">{t.modeLine(copy.study.modes[mode].name)}</p>}
          {footer(() => save({ studyPrefs: prefs }))}
        </section>
      )}

      {current === "where" && (
        <section className="step-body step-in" key="where">
          <div>
            <span className="eyebrow">{t.stepLabel(step + 1, total)}</span>
            <h1>{t.whereTitle}</h1>
            <p className="lead soft">{t.whereLead}</p>
          </div>
          <OrgSearch types={orgTypesFor(profile.studyingFor)} />
          <OrgCodeBox />
          {footer(next)}
        </section>
      )}

      {current === "support" && (
        <section className="step-body step-in" key="support">
          <div>
            <span className="eyebrow">{t.stepLabel(step + 1, total)}</span>
            <h1>{copy.support.title}</h1>
            <p className="lead soft">{copy.support.lead}</p>
          </div>
          <SupportPicker value={support} onChange={setSupport} label={copy.support.title} />
          <SupportSentence value={support} />
          <p className="soft">{t.modeLine(copy.study.modes[mode].name)}</p>
          {footer(() => void finish({ support }).catch(() => setError(copy.errors.generic)))}
        </section>
      )}
      {error !== null && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
