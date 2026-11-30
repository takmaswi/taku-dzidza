import { useMutation, useQuery } from "convex/react";
import { KeyRound } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router";
import { api } from "../../convex/_generated/api";
import { errorText } from "../access";
import { Sheet } from "../components/ui";
import { copy } from "../copy/en";

/**
 * Access codes on the learner's side (convex/plans/codes.ts). At sign up the
 * code waits in this browser and is used once the account is ready (setup,
 * consent and onboarding done), with a sheet saying what it gave. On the
 * Upgrade screen a learner can enter one at any time.
 */

export const PENDING_CODE_KEY = "takudzidza-access-code";
const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });

/** The sign up form's "I have an access code" line: a link that opens a field. The value goes in with the form as accessCode. */
export function AccessCodeField() {
  const t = copy.codes;
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button type="button" className="code-toggle" onClick={() => setOpen(true)} data-testid="code-toggle">
        <KeyRound size={15} aria-hidden="true" /> {t.have}
      </button>
    );
  }
  return (
    <div className="field">
      <label htmlFor="accessCode">{t.label}</label>
      <input id="accessCode" name="accessCode" type="text" autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder={t.placeholder} maxLength={32} autoFocus />
      <small>{t.signUpHint}</small>
    </div>
  );
}

/** Keeps a code typed at sign up until the account is ready. */
export function rememberCode(raw: FormDataEntryValue | null) {
  const code = String(raw ?? "").trim();
  try {
    if (code !== "") localStorage.setItem(PENDING_CODE_KEY, code);
  } catch {
    // Private browsing: the learner can enter it on the Upgrade screen instead.
  }
}

/** Uses a code kept from sign up, once, and shows what it gave or why it did not work. */
export function PendingCode() {
  const redeem = useMutation(api.plans.codes.redeem);
  const [result, setResult] = useState<{ ok: true; text: string } | { ok: false; text: string } | null>(null);
  const t = copy.codes;
  useEffect(() => {
    let code: string | null = null;
    try {
      code = localStorage.getItem(PENDING_CODE_KEY);
      localStorage.removeItem(PENDING_CODE_KEY);
    } catch {
      return;
    }
    if (code === null) return;
    void redeem({ code })
      .then((r) => setResult({ ok: true, text: t.applied(r.planName, r.days, DATE.format(r.endsAt)) }))
      .catch((e: unknown) => setResult({ ok: false, text: errorText(e, copy.errors.generic) }));
  }, [redeem, t]);
  if (result === null) return null;
  return createPortal(
    <Sheet title={result.ok ? t.appliedTitle : t.failedTitle} onClose={() => setResult(null)} testId="code-result">
      <div className="stack-tight">
        <p>{result.text}</p>
        {!result.ok && <p className="soft">{t.tryAgain}</p>}
        <div className="actions">
          <button type="button" className="pill" onClick={() => setResult(null)}>
            {t.startStudying}
          </button>
          {!result.ok && (
            <Link to="/upgrade#code" className="pill ghost" onClick={() => setResult(null)}>
              {t.enterAgain}
            </Link>
          )}
        </div>
      </div>
    </Sheet>,
    document.body,
  );
}

/** The Upgrade screen's access code box, with any plans running from codes. */
export function AccessCodePanel() {
  const t = copy.codes;
  const redeem = useMutation(api.plans.codes.redeem);
  const mine = useQuery(api.plans.codes.mine);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (code.trim() === "" || busy) return;
    setBusy(true);
    setError(null);
    setDone(null);
    void redeem({ code })
      .then((r) => {
        setDone(t.applied(r.planName, r.days, DATE.format(r.endsAt)));
        setCode("");
      })
      .catch((err: unknown) => setError(errorText(err, copy.errors.generic)))
      .finally(() => setBusy(false));
  };
  return (
    <section className="panel stack-tight code-panel" id="code" aria-labelledby="code-title">
      <h2 id="code-title">
        <KeyRound size={18} aria-hidden="true" /> {t.title}
      </h2>
      <p className="soft">{t.lead}</p>
      {(mine ?? []).map((m) => (
        <p key={m.endsAt} className="code-active">
          {t.running(m.planName, DATE.format(m.endsAt))}
        </p>
      ))}
      <form className="code-form" onSubmit={submit}>
        <label htmlFor="code-input" className="sr-only">
          {t.label}
        </label>
        <input id="code-input" value={code} onChange={(e) => setCode(e.target.value)} placeholder={t.placeholder} autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={32} />
        <button type="submit" className="pill" disabled={busy || code.trim() === ""}>
          {busy ? copy.auth.working : t.apply}
        </button>
      </form>
      {done !== null && (
        <p className="notice" role="status">
          {done}
        </p>
      )}
      {error !== null && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
