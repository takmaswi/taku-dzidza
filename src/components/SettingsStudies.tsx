import { useMutation } from "convex/react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Doc } from "../../convex/_generated/dataModel";
import type { ExamDate, StudyPref } from "../../convex/accounts/personal";
import { errorText } from "../access";
import { copy } from "../copy/en";
import { completeDates, DatesField, PrefsField, StudyingField, SubjectsField } from "./PersonalFields";

/** Settings > Your studies: the sign up answers that shape each session, to change at any time. */
export function SettingsStudies({ profile }: { profile: Doc<"profiles"> }) {
  const t = copy.personal;
  const save = useMutation(api.accounts.profiles.setPersonal);
  const [studying, setStudying] = useState(profile.studying ?? "");
  const [subjects, setSubjects] = useState<string[]>(profile.subjects ?? []);
  const [dates, setDates] = useState<ExamDate[]>(profile.examDates ?? []);
  const [prefs, setPrefs] = useState<StudyPref[]>(profile.studyPrefs ?? []);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const touch = <T,>(set: (v: T) => void) => (v: T) => (set(v), setSaved(false));
  return (
    <section className="panel stack" id="studies" aria-labelledby="settings-studies">
      <h2 id="settings-studies">{t.settingsTitle}</h2>
      <p className="soft small-text">{t.settingsLine}</p>
      <StudyingField id="settings-studying" value={studying} onChange={touch(setStudying)} />
      <SubjectsField id="settings-subjects" studying={studying} value={subjects} onChange={touch(setSubjects)} />
      <h3>{copy.onboarding.datesTitle}</h3>
      <DatesField value={dates} onChange={touch(setDates)} />
      <h3>{copy.onboarding.howTitle}</h3>
      <PrefsField value={prefs} onChange={touch(setPrefs)} />
      <div className="actions">
        <button
          type="button"
          className="pill small"
          onClick={() => {
            setError(null);
            void save({ studying, subjects, examDates: completeDates(dates), studyPrefs: prefs })
              .then(() => setSaved(true))
              .catch((e: unknown) => setError(errorText(e, copy.errors.generic)));
          }}
        >
          {saved ? t.saved : t.save}
        </button>
      </div>
      {error !== null && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
