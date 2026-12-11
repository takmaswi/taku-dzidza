import { useAuthActions } from "@convex-dev/auth/react";
import { useQuery } from "convex/react";
import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { api } from "../../convex/_generated/api";
import { errorText } from "../access";
import { Cutout } from "../components/Art";
import { Layout } from "../components/Layout";
import { copy } from "../copy/en";
import { GUEST_OPEN } from "../plans/guestOpen";
import { AccessCodeField, rememberCode } from "../plans/AccessCode";

type Step = "form" | "verify" | "forgot" | "reset";

export default function SignIn() {
  const { signIn } = useAuthActions();
  const options = useQuery(api.accounts.authOptions.available);
  const [params] = useSearchParams();
  const [mode, setMode] = useState<"signIn" | "signUp">(params.get("mode") === "signUp" ? "signUp" : "signIn");
  const [step, setStep] = useState<Step>("form");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const t = copy.auth;

  const run = async (work: () => Promise<void>, fallback: string) => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await work();
    } catch (e) {
      const text = errorText(e, "");
      setError(text !== "" ? text : fallback);
    } finally {
      setBusy(false);
    }
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    form.set("flow", mode);
    if (mode === "signUp") rememberCode(form.get("accessCode"));
    form.delete("accessCode");
    const address = String(form.get("email") ?? "").trim();
    void run(async () => {
      const result = await signIn("password", form);
      // No session yet means a code is on its way to confirm the address.
      if (!result.signingIn) {
        setEmail(address);
        setStep("verify");
      }
    }, mode === "signIn" ? t.wrong : t.failed);
  };

  const verify = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get("code") ?? "").trim();
    void run(async () => {
      await signIn("password", { email, code, flow: "email-verification" });
    }, t.badCode);
  };

  const resend = () =>
    void run(async () => {
      await signIn("password", { email, flow: "email-verification" });
      setNotice(t.codeResent);
    }, t.failed);

  const forgot = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const address = String(new FormData(event.currentTarget).get("email") ?? "").trim();
    void run(async () => {
      // The same reply whether or not the address has an account, so this page cannot be used to find out.
      await signIn("password", { email: address, flow: "reset" }).catch(() => undefined);
      setEmail(address);
      setStep("reset");
    }, t.failed);
  };

  const reset = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void run(async () => {
      await signIn("password", { email, code: String(form.get("code") ?? "").trim(), newPassword: String(form.get("newPassword") ?? ""), flow: "reset-verification" });
    }, t.badCode);
  };

  const feedback = (
    <>
      {notice !== null && <p className="notice">{notice}</p>}
      {error !== null && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </>
  );

  return (
    <Layout white>
      <div className="split-page">
        <div className="panel rise auth-card">
          <span className="eyebrow">{copy.appName} {copy.byline}</span>
          {step === "form" && (
            <>
              <div className="auth-tabs" role="tablist" aria-label={copy.appName}>
                {(["signIn", "signUp"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="tab"
                    aria-selected={mode === m}
                    className="auth-tab"
                    data-testid={`auth-tab-${m}`}
                    onClick={() => {
                      setMode(m);
                      setError(null);
                      setNotice(null);
                    }}
                  >
                    {m === "signIn" ? t.tabSignIn : t.tabSignUp}
                  </button>
                ))}
              </div>
              <h1>{mode === "signIn" ? t.signInTitle : t.signUpTitle}</h1>
              {options?.google === true && (
                <button type="button" className="pill ghost auth-wide" disabled={busy} onClick={() => void run(async () => void (await signIn("google")), t.failed)}>
                  {t.google}
                </button>
              )}
              <form onSubmit={submit} key={mode}>
                <div className="field">
                  <label htmlFor="email">{t.email}</label>
                  <input id="email" name="email" type="email" autoComplete="email" inputMode="email" enterKeyHint="next" required />
                </div>
                <div className="field">
                  <label htmlFor="password">{t.password}</label>
                  <input id="password" name="password" type="password" autoComplete={mode === "signIn" ? "current-password" : "new-password"} enterKeyHint="done" required minLength={10} />
                  {mode === "signUp" && <small>{t.passwordHint}</small>}
                  {mode === "signIn" && options?.emailCodes === true && (
                    <button className="auth-forgot" type="button" onClick={() => setStep("forgot")}>
                      {t.forgot}
                    </button>
                  )}
                </div>
                {mode === "signUp" && <AccessCodeField />}
                {feedback}
                <button className="pill auth-wide" type="submit" disabled={busy}>
                  {busy ? t.working : mode === "signIn" ? t.signIn : t.signUp}
                </button>
              </form>
              {mode === "signUp" && (
                <p className="soft small-text">
                  {t.agreeStart} <Link to="/terms">{copy.legal.termsLink}</Link> {t.agreeAnd} <Link to="/privacy">{copy.legal.privacyLink}</Link>.
                </p>
              )}
              {GUEST_OPEN && (
                <>
                  <div className="auth-or" aria-hidden="true">
                    <span>{t.or}</span>
                  </div>
                  {/* A plain link: /try loads afresh, with the policy that lets Turnstile run (worker/guest.ts). */}
                  <a href="/try" className="pill ghost auth-wide">
                    {t.tryNoAccount}
                  </a>
                </>
              )}
            </>
          )}

          {step === "verify" && (
            <>
              <h1>{t.verifyTitle}</h1>
              <p>{t.verifyBody(email)}</p>
              <form onSubmit={verify}>
                <div className="field">
                  <label htmlFor="code">{t.code}</label>
                  <input id="code" name="code" type="text" inputMode="numeric" autoComplete="one-time-code" enterKeyHint="done" required />
                </div>
                {feedback}
                <div className="actions">
                  <button className="pill" type="submit" disabled={busy}>
                    {busy ? t.working : t.confirm}
                  </button>
                  <button className="pill ghost small" type="button" disabled={busy} onClick={resend}>
                    {t.resend}
                  </button>
                </div>
              </form>
            </>
          )}

          {step === "forgot" && (
            <>
              <h1>{t.forgotTitle}</h1>
              <p>{t.forgotBody}</p>
              <form onSubmit={forgot}>
                <div className="field">
                  <label htmlFor="email">{t.email}</label>
                  <input id="email" name="email" type="email" autoComplete="email" enterKeyHint="done" required />
                </div>
                {feedback}
                <div className="actions">
                  <button className="pill" type="submit" disabled={busy}>
                    {busy ? t.working : t.sendCode}
                  </button>
                  <button className="pill ghost small" type="button" onClick={() => setStep("form")}>
                    {t.back}
                  </button>
                </div>
              </form>
            </>
          )}

          {step === "reset" && (
            <>
              <h1>{t.resetTitle}</h1>
              <p>{t.resetBody(email)}</p>
              <form onSubmit={reset}>
                <div className="field">
                  <label htmlFor="code">{t.code}</label>
                  <input id="code" name="code" type="text" inputMode="numeric" autoComplete="one-time-code" enterKeyHint="next" required />
                </div>
                <div className="field">
                  <label htmlFor="newPassword">{t.newPassword}</label>
                  <input id="newPassword" name="newPassword" type="password" autoComplete="new-password" enterKeyHint="done" required minLength={10} />
                  <small>{t.passwordHint}</small>
                </div>
                {feedback}
                <div className="actions">
                  <button className="pill" type="submit" disabled={busy}>
                    {busy ? t.working : t.setPassword}
                  </button>
                  <button className="pill ghost small" type="button" onClick={() => setStep("form")}>
                    {t.back}
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
        <div className="split-photo rise" style={{ ["--i" as string]: 2 }}>
          <Cutout slug="onboarding-2-senior-student" alt="A student revising with his phone and textbook" sizes="(min-width: 960px) 480px, 0px" eager />
          <div className="raised float-card">
            <span className="eyebrow">Taku</span>
            {copy.landing.floatCard}
          </div>
        </div>
      </div>
    </Layout>
  );
}
