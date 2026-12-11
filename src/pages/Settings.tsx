import { useAuthActions } from "@convex-dev/auth/react";
import { useMutation, useQuery } from "convex/react";
import { Check, Eye, Lightbulb } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { api } from "../../convex/_generated/api";
import type { Doc } from "../../convex/_generated/dataModel";
import { ADULT_AGE, ageOn } from "../../convex/accounts/age";
import { supportSettings, VOICES, voiceOf, type SupportNeed } from "../../convex/accounts/voices";
import { errorText } from "../access";
import { AppShell } from "../components/Layout";
import { SettingsClasses } from "../classes/SettingsClasses";
import { SettingsMoney } from "../market/SettingsMoney";
import { SettingsOrgs } from "../orgs/SettingsOrgs";
import { SupportPicker } from "../components/SupportPicker";
import { SettingsStudies } from "../components/SettingsStudies";
import { Switch } from "../components/Switch";
import { ThemePicker } from "../components/ThemePicker";
import { copy } from "../copy/en";
import { previewContrast } from "../theme";

type Access = Doc<"profiles">["accessibility"];
// High contrast is its own switch here, on top of whichever look is picked in Appearance.
const ACCESS_KEYS: (keyof Access)[] = ["highContrast", "dyslexia", "largeText", "readAloud", "shortChunks", "reducedMotion"];

export default function Settings({ profile, email }: { profile: Doc<"profiles">; email: string }) {
  const owner = useQuery(api.plans.codes.isOwner);
  const t = copy.settings;
  const setVoice = useMutation(api.accounts.profiles.setVoice);
  const saveSupport = useMutation(api.accounts.profiles.setSupport);
  const setAnswerMode = useMutation(api.accounts.profiles.setAnswerMode);
  const setAccessibility = useMutation(api.accounts.profiles.setAccessibility);
  const setDisplayName = useMutation(api.accounts.profiles.setDisplayName);
  const deleteMyAccount = useMutation(api.accounts.deletion.deleteMyAccount);
  const setAnalytics = useMutation(api.analytics.setConsent);
  const { signOut } = useAuthActions();
  const [name, setName] = useState(profile.displayName);
  const [saved, setSaved] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Switches move at once; the server copy follows (and the theme with it).
  const [access, setAccess] = useState<Access>(profile.accessibility);
  const [analytics, setAnalyticsOn] = useState(profile.analyticsConsent === true);
  const [support, setSupport] = useState<SupportNeed[]>(profile.support ?? []);
  const voice = voiceOf(profile);
  const adult = ageOn(profile.birthYear, profile.birthMonth, new Date()) >= ADULT_AGE;

  return (
    <AppShell title={t.title}>
      <div className="page">
        <h1>{t.title}</h1>
        <div className="settings-grid">
        <div className="settings-col">
        <section className="panel">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void setDisplayName({ displayName: name }).then(() => setSaved(true));
            }}
          >
            <div className="field">
              <label htmlFor="name">{t.name}</label>
              <input id="name" type="text" enterKeyHint="done" value={name} maxLength={40} onChange={(e) => (setName(e.target.value), setSaved(false))} />
            </div>
            <button className="pill small" type="submit">
              {saved ? t.saved : t.save}
            </button>
          </form>
        </section>

        <section className="panel">
          <h2>{t.voiceTitle}</h2>
          <p className="soft small-text">{t.voiceLine}</p>
          <div className="choices three" role="radiogroup" aria-label={t.voiceTitle}>
            {VOICES.map((v) => (
              <button key={v} type="button" role="radio" aria-checked={voice === v} className="choice" onClick={() => void setVoice({ voice: v })}>
                <b>{copy.voices[v].name}</b>
                <span>{copy.voices[v].line}</span>
                <span className="ct-tick">
                  <Check size={14} aria-hidden="true" />
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className="panel">
          <h2>{t.answersTitle}</h2>
          <div className="choices">
            {(["answer", "guide"] as const).map((m) => {
              const Icon = m === "answer" ? Eye : Lightbulb;
              return (
                <button key={m} type="button" className="choice" aria-pressed={profile.answerMode === m} onClick={() => void setAnswerMode({ answerMode: m })}>
                  <span className="ct-icon">
                    <Icon size={20} aria-hidden="true" />
                  </span>
                  <b>{t[m].name}</b>
                  <span>{t[m].line}</span>
                  <span className="ct-tick">
                    <Check size={14} aria-hidden="true" />
                  </span>
                </button>
              );
            })}
          </div>
        </section>
        <SettingsStudies profile={profile} />
        <SettingsClasses profile={profile} adult={adult} />
        <SettingsOrgs adult={adult} />
        <SettingsMoney />
        </div>

        <div className="settings-col">
        <section className="panel">
          <h2>{copy.theme.appearance}</h2>
          <p className="soft small-text">{copy.theme.appearanceLine}</p>
          <ThemePicker />
        </section>

        <section className="panel">
          <h2>{copy.support.settingsTitle}</h2>
          <p className="soft small-text">{copy.support.settingsLine}</p>
          <SupportPicker
            value={support}
            label={copy.support.settingsTitle}
            onChange={(next) => {
              // The same switches the server turns on, so the accessibility list below moves at once.
              const added = next.filter((n) => !support.includes(n));
              setAccess(supportSettings(added, { accessibility: access, voice }).accessibility);
              setSupport(next);
              void saveSupport({ support: next });
            }}
          />
        </section>

        <section className="panel">
          <h2>{t.accessTitle}</h2>
          {ACCESS_KEYS.map((key) => (
            <div className="toggle-row" key={key}>
              <label htmlFor={`a-${key}`} style={{ margin: 0 }}>
                {t.access[key].name}
                <small className="soft" style={{ display: "block", fontWeight: 400 }}>
                  {t.access[key].line}
                </small>
              </label>
              <Switch
                id={`a-${key}`}
                label={t.access[key].name}
                checked={access[key]}
                onChange={(value) => {
                  const next = { ...access, [key]: value };
                  setAccess(next);
                  // High contrast shows at once; the account copy follows.
                  if (key === "highContrast") previewContrast(value);
                  void setAccessibility({ accessibility: next });
                }}
              />
            </div>
          ))}
        </section>

        <section className="panel">
          <h2>{t.accountTitle}</h2>
          <p className="soft">{t.signedInAs(email)}</p>
          {adult && (
            <div className="toggle-row">
              <label htmlFor="analytics" style={{ margin: 0 }}>
                {t.analyticsTitle}
                <small className="soft" style={{ display: "block", fontWeight: 400 }}>
                  {t.analyticsLine}
                </small>
              </label>
              <Switch
                id="analytics"
                label={t.analyticsTitle}
                checked={analytics}
                onChange={(value) => {
                  setAnalyticsOn(value);
                  void setAnalytics({ consent: value });
                }}
              />
            </div>
          )}
          <div className="actions" style={{ marginTop: "1rem" }}>
            <Link to="/upgrade" className="pill ghost small">{copy.plans.title}</Link>
            <Link to="/upgrade#code" className="pill ghost small">{copy.codes.settingsLink}</Link>
            {owner === true && <Link to="/owner/codes" className="pill ghost small">{copy.codes.owner.link}</Link>}
            <Link to="/contact" className="pill ghost small">{copy.menu.help}</Link>
            <Link to="/privacy" className="pill ghost small">{copy.legal.privacyLink}</Link>
            <Link to="/terms" className="pill ghost small">{copy.legal.termsLink}</Link>
          </div>
          <button type="button" className="pill ghost" onClick={() => void signOut()}>
            {copy.menu.signOut}
          </button>
        </section>

        <section className="panel danger-zone">
          <h2>{t.deleteTitle}</h2>
          <p>{t.deleteBody}</p>
          <div className="field">
            <label htmlFor="confirmEmail">{t.deleteConfirm}</label>
            <input id="confirmEmail" type="email" enterKeyHint="done" value={confirm} placeholder={email} onChange={(e) => setConfirm(e.target.value)} />
          </div>
          {error !== null && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button
            className="pill danger"
            type="button"
            disabled={confirm.trim().toLowerCase() !== email.toLowerCase()}
            onClick={() =>
              void deleteMyAccount({ confirmEmail: confirm }).then(
                // The session rows are already gone; signing out clears the browser copy.
                () => signOut().catch(() => undefined).finally(() => window.location.assign("/")),
                (e) => setError(errorText(e, copy.errors.generic)),
              )
            }
          >
            {t.deleteButton}
          </button>
        </section>
        </div>
        </div>
      </div>
    </AppShell>
  );
}
