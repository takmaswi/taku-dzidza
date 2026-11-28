import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router";
import { GUEST, QUESTION_MAX_CHARS } from "../../convex/plans/config";
import { Layout } from "../components/Layout";
import { Markdown } from "../components/Markdown";
import { copy } from "../copy/en";
import { deviceId } from "../device";
import { GUEST_OPEN, TURNSTILE_SITE_KEY as SITE_KEY } from "./guestOpen";

/**
 * Ask Taku before signing up (/try, convex/plans/guest.ts). Shown only when
 * the build has VITE_GUEST_MODE "on" and VITE_TURNSTILE_SITE_KEY; the Worker
 * serves this page with a policy that lets Turnstile load (worker/guest.ts),
 * so links to it are plain links that load the page afresh.
 */

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

type Turnstile = { render(el: HTMLElement, opts: { sitekey: string; callback: (token: string) => void; "expired-callback": () => void }): string; reset(id: string): void };
type Reply = { ok: true; kind: string; text: string; left: number } | { ok: false; message: string; left: number };

function useTurnstile(onToken: (token: string | null) => void): { reset: () => void; box: React.RefObject<HTMLDivElement | null> } {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  useEffect(() => {
    if (!GUEST_OPEN) return;
    const mount = () => {
      const t = (window as unknown as { turnstile?: Turnstile }).turnstile;
      if (t === undefined || box.current === null || widget.current !== null) return;
      widget.current = t.render(box.current, { sitekey: SITE_KEY, callback: (token) => onToken(token), "expired-callback": () => onToken(null) });
    };
    if ((window as unknown as { turnstile?: Turnstile }).turnstile !== undefined) return mount();
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.async = true;
    script.onload = mount;
    document.head.appendChild(script);
  }, [onToken]);
  return {
    box,
    reset: () => {
      const t = (window as unknown as { turnstile?: Turnstile }).turnstile;
      onToken(null);
      if (t !== undefined && widget.current !== null) t.reset(widget.current);
    },
  };
}

export default function GuestTry() {
  const t = copy.guest;
  const [question, setQuestion] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState<number>(GUEST.fast);
  const [answers, setAnswers] = useState<{ q: string; a: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const { box, reset } = useTurnstile(setToken);
  useEffect(() => {
    document.getElementById("prerender")?.remove();
  }, []);
  if (!GUEST_OPEN) return <Navigate to="/" replace />;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (q === "" || token === null || busy || left === 0) return;
    setBusy(true);
    setError(null);
    void fetch("/api/guest", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: q, token, device: deviceId() }) })
      .then(async (res) => (await res.json()) as Reply)
      .then((r) => {
        setLeft(r.left);
        if (!r.ok) return setError(r.message);
        setAnswers((all) => [...all, { q, a: r.text }]);
        setQuestion("");
      })
      .catch(() => setError(t.failed))
      .finally(() => {
        setBusy(false);
        reset();
      });
  };

  return (
    <Layout white>
      <div className="narrow stack guest-try">
        <h1>{t.title}</h1>
        <p className="lead soft">{t.lead(GUEST.fast)}</p>
        {answers.map((x) => (
          <article key={x.q} className="panel stack-tight">
            <p>
              <b>{x.q}</b>
            </p>
            <Markdown text={x.a} />
          </article>
        ))}
        {left > 0 ? (
          <form className="panel stack-tight" onSubmit={submit}>
            <label htmlFor="guest-q">{t.label}</label>
            <textarea id="guest-q" rows={3} maxLength={QUESTION_MAX_CHARS} value={question} placeholder={t.placeholder} onChange={(e) => setQuestion(e.target.value)} />
            <div ref={box} />
            <p className="soft small-text">{t.check}</p>
            <div className="actions">
              <button type="submit" className="pill" disabled={busy || token === null || question.trim() === ""}>
                {busy ? t.asking : t.ask}
              </button>
              <span className="soft">{t.left(left)}</span>
            </div>
          </form>
        ) : null}
        {error !== null && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <p>
          <Link to="/signin" className="pill ghost">
            {t.signUp}
          </Link>
        </p>
      </div>
    </Layout>
  );
}
