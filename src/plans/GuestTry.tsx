import { Sparkles } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate } from "react-router";
import { GUEST } from "../../convex/plans/config";
import { AttachButton, AttachTray, SentAttachments } from "../components/Attach";
import { Composer, type AnswerMode } from "../components/Composer";
import { AppShell, type LockedTab } from "../components/Layout";
import { Markdown } from "../components/Markdown";
import { prettyPlain } from "../components/math";
import { useStudyMode } from "../components/studySession";
import { CopyAndRead, LearnerBubble, TakuMessage, Thread, Typing } from "../components/Thread";
import { Sheet } from "../components/ui";
import { prepareFiles, type Attached } from "../components/useAttach";
import { copy } from "../copy/en";
import { deviceId } from "../device";
import { GUEST_CHAT_KEY as CHAT_KEY, GUEST_OPEN, GUEST_TOKEN_KEY, TURNSTILE_SITE_KEY as SITE_KEY } from "./guestOpen";

/**
 * The real app for signed out visitors (/try, convex/plans/guest.ts): the
 * same shell, Home composer and chat as a learner, with GUEST.fast Fast
 * questions and one attachment of up to 5 pages. Notebooks, Review, Market,
 * Settings and Smart or Deep study show a lock and open the sign up prompt.
 *
 * Shown only when the build has VITE_GUEST_MODE "on" and
 * VITE_TURNSTILE_SITE_KEY; the Worker serves this page with a policy that
 * lets Turnstile load (worker/guest.ts), so links to it are plain links that
 * load the page afresh. Turnstile runs on send and stays out of sight unless
 * it needs the visitor to tap. The conversation is kept on the server under a
 * random token in this browser, and becomes the learner's first chat when
 * they sign up (src/App.tsx, useClaimGuestChat).
 */

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const SIGN_UP = "/signin?mode=signUp";

type TurnstileOptions = {
  sitekey: string;
  theme: "light";
  appearance: "interaction-only";
  execution: "execute";
  callback: (token: string) => void;
  "error-callback": () => void;
  "expired-callback": () => void;
};
type Turnstile = { render(el: HTMLElement, opts: TurnstileOptions): string; reset(id: string): void; execute(id: string): void };
type Reply = { ok: true; kind: string; text: string; left: number; fileLeft: number } | { ok: false; message: string; left: number; fileLeft: number };
type GuestFile = { name: string; kind: string; preview: string | null };
type GuestMessage = { role: "learner" | "taku"; kind: string; text: string; file?: GuestFile };
type Saved = { messages: GuestMessage[]; left: number; fileLeft: number };
type Prompt = LockedTab | "depth" | "used";

const turnstile = () => (window as unknown as { turnstile?: Turnstile }).turnstile;

/** A token from Turnstile for each send: invisible unless Cloudflare needs the visitor to tap, in the light theme. */
function useTurnstile(): { box: React.RefObject<HTMLDivElement | null>; getToken: () => Promise<string> } {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const waiting = useRef<{ resolve: (t: string) => void; reject: () => void } | null>(null);
  useEffect(() => {
    if (!GUEST_OPEN) return;
    const mount = () => {
      const t = turnstile();
      if (t === undefined || box.current === null || widget.current !== null) return;
      widget.current = t.render(box.current, {
        sitekey: SITE_KEY,
        theme: "light",
        appearance: "interaction-only",
        execution: "execute",
        callback: (token) => (waiting.current?.resolve(token), (waiting.current = null)),
        "error-callback": () => (waiting.current?.reject(), (waiting.current = null)),
        "expired-callback": () => undefined,
      });
    };
    if (turnstile() !== undefined) return mount();
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.async = true;
    script.onload = mount;
    document.head.appendChild(script);
  }, []);
  const getToken = useCallback(
    () =>
      new Promise<string>((resolve, reject) => {
        const t = turnstile();
        if (t === undefined || widget.current === null) return reject(new Error("turnstile"));
        waiting.current = { resolve, reject: () => reject(new Error("turnstile")) };
        t.reset(widget.current);
        t.execute(widget.current);
      }),
    [],
  );
  return { box, getToken };
}

/** The random token that finds this browser's guest chat on the server. Kept until the chat is claimed. */
function chatToken(): string {
  const saved = localStorage.getItem(GUEST_TOKEN_KEY);
  if (saved !== null && /^[A-Za-z0-9_-]{22,64}$/.test(saved)) return saved;
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const token = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  localStorage.setItem(GUEST_TOKEN_KEY, token);
  return token;
}

function loadSaved(): Saved {
  try {
    const raw = JSON.parse(localStorage.getItem(CHAT_KEY) ?? "null") as Partial<Saved> | null;
    if (raw !== null && Array.isArray(raw.messages)) return { messages: raw.messages, left: raw.left ?? GUEST.fast, fileLeft: raw.fileLeft ?? 1 };
  } catch {
    // A broken copy starts afresh.
  }
  return { messages: [], left: GUEST.fast, fileLeft: 1 };
}

function today(): string {
  return new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
}

export default function GuestTry() {
  const t = copy.guest;
  const [saved, setSaved] = useState<Saved>(loadSaved);
  const { messages, left, fileLeft } = saved;
  const [tab, setTab] = useState<"home" | "chat">(() => (saved.messages.length > 0 ? "chat" : "home"));
  const [text, setText] = useState("");
  const [file, setFile] = useState<Attached | null>(null);
  const [pending, setPending] = useState<{ text: string; file: GuestFile | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [answerMode, setAnswerMode] = useState<AnswerMode>("answer");
  const [studyMode, setStudyMode] = useStudyMode({});
  const { box, getToken } = useTurnstile();

  useEffect(() => {
    document.getElementById("prerender")?.remove();
  }, []);
  useEffect(() => {
    // Pictures picked this visit are not kept: on another visit the attachment shows by name.
    localStorage.setItem(CHAT_KEY, JSON.stringify({ ...saved, messages: saved.messages.map((m) => (m.file === undefined ? m : { ...m, file: { ...m.file, preview: null } })) }));
  }, [saved]);
  if (!GUEST_OPEN) return <Navigate to="/" replace />;

  const pick = async (files: File[]) => {
    setError(null);
    const { ready, problem } = await prepareFiles(files, file === null ? 0 : 1, 1);
    if (problem !== null) setError(`${problem} ${t.attachOne}`);
    if (ready[0] !== undefined) setFile(ready[0]);
  };

  const send = async (raw: string) => {
    const q = raw.trim();
    if ((q === "" && file === null) || pending !== null) return;
    if (left === 0) return setPrompt("used");
    const sent = file;
    const shown: GuestFile | null = sent === null ? null : { name: sent.name, kind: sent.kind, preview: sent.preview };
    setPending({ text: q, file: shown });
    setTab("chat");
    setText("");
    setFile(null);
    setError(null);
    try {
      const form = new FormData();
      form.append("question", q);
      form.append("token", await getToken());
      form.append("device", deviceId());
      form.append("chatToken", chatToken());
      form.append("answerMode", answerMode);
      form.append("studyMode", studyMode);
      if (sent !== null) form.append("file", sent.file, sent.name);
      const res = await fetch("/api/guest", { method: "POST", body: form });
      const r = (await res.json()) as Reply;
      if (!r.ok) {
        setSaved((s) => ({ ...s, left: Math.min(s.left, r.left), fileLeft: Math.min(s.fileLeft, r.fileLeft) }));
        setError(r.message);
        setText(q);
        if (sent !== null && r.fileLeft > 0) setFile(sent);
        return;
      }
      setSaved((s) => ({
        left: r.left,
        fileLeft: r.fileLeft,
        messages: [...s.messages, { role: "learner", kind: "question", text: q, ...(shown === null ? {} : { file: shown }) }, { role: "taku", kind: r.kind, text: r.text }],
      }));
    } catch {
      setError(t.failed);
      setText(q);
      if (sent !== null) setFile(sent);
    } finally {
      setPending(null);
    }
  };

  const usedUp = left === 0 && pending === null;
  const composer = usedUp ? (
    <div className="panel guest-used stack-tight" role="status">
      <b>{t.usedUp}</b>
      <p className="soft">{t.usedUpBody}</p>
      <div className="actions">
        <Link to={SIGN_UP} className="pill">
          {t.prompt.go}
        </Link>
        <Link to="/signin" className="pill ghost">
          {t.signIn}
        </Link>
      </div>
    </div>
  ) : (
    <Composer
      id={tab === "home" ? "guest-home-ask" : "guest-chat-ask"}
      label={t.label}
      placeholder={t.askPlaceholder}
      value={text}
      onChange={setText}
      onSend={() => void send(text)}
      busy={pending !== null}
      sendLabel={copy.home.send}
      answerMode={answerMode}
      onAnswerMode={setAnswerMode}
      studyMode={studyMode}
      onStudyMode={setStudyMode}
      guest={{ onLocked: () => setPrompt("depth") }}
      counter={
        <span className="guest-left" aria-label={t.leftLabel(left)} title={t.leftLabel(left)}>
          {t.leftShort(left)}
        </span>
      }
      attach={fileLeft > 0 ? <AttachButton onFiles={(f) => void pick(f)} disabled={pending !== null} up={tab === "chat"} /> : undefined}
      tray={<AttachTray items={file === null ? [] : [file]} onRemove={() => setFile(null)} local />}
      hasAttachment={file !== null}
    />
  );
  const errorLine = error !== null && (
    <p className="error" role="alert">
      {error}
    </p>
  );
  const latest = messages.length - 1;

  return (
    <AppShell guest={{ tab, onTab: setTab, onLocked: setPrompt }} scroll={tab === "chat" ? "panes" : "page"} title={tab === "chat" ? copy.nav.chat : copy.nav.home}>
      {tab === "home" ? (
        <div className="home">
          <section className="home-hero">
            <div className="home-ask rise">
              <div className="home-head">
                <span className="eyebrow">{today()}</span>
                <h1>
                  {t.greeting} <span className="highlight">{t.greetingWord}</span>
                </h1>
                <p className="soft">{t.lead(GUEST.fast)}</p>
              </div>
              {composer}
              {errorLine}
            </div>
          </section>
          <section className="home-section">
            <h2>{copy.home.startersTitle}</h2>
            <div className="chips">
              {copy.home.starters.learning.map((s, i) => (
                <button key={s} type="button" className="chip rise" style={{ ["--i" as string]: i }} onClick={() => void send(s)} disabled={pending !== null || usedUp}>
                  <Sparkles size={14} aria-hidden="true" /> {prettyPlain(s)}
                </button>
              ))}
            </div>
          </section>
        </div>
      ) : (
        <div className="workspace chat-workspace guest-chat">
          <section className="ws-center">
            <div className="chat-pane">
              <Thread follow={`${messages.length}:${pending?.text ?? ""}`} testId="guest-thread" pin={messages.length > 0 || pending !== null}>
                {messages.length === 0 && pending === null && (
                  <div className="chat-empty rise">
                    <h2>{copy.chat.emptyTitle}</h2>
                    <p className="lead soft">{t.lead(GUEST.fast)}</p>
                  </div>
                )}
                {messages.map((m, i) =>
                  m.role === "learner" ? (
                    <LearnerBubble key={i} text={m.text} testId="guest-learner" attachments={m.file === undefined ? undefined : <SentAttachments items={[{ _id: `f${i}`, kind: m.file.kind, name: m.file.name, pages: null, url: m.file.preview, notebookId: null }]} />} />
                  ) : (
                    <TakuMessage key={i} testId="guest-taku" latest={i === latest}>
                      <Markdown text={m.text} />
                      {m.kind === "help" && (
                        <Link to="/contact#safety" className="pill small">
                          {copy.chat.getHelp}
                        </Link>
                      )}
                      {m.kind === "answer" && (
                        <div className="answer-actions">
                          <span className="general-note">{copy.chat.general}</span>
                          <span className="answer-tools">
                            <CopyAndRead text={m.text} />
                          </span>
                        </div>
                      )}
                    </TakuMessage>
                  ),
                )}
                {pending !== null && (
                  <>
                    <LearnerBubble text={pending.text} testId="guest-learner-pending" attachments={pending.file === null ? undefined : <SentAttachments items={[{ _id: "pending", kind: pending.file.kind, name: pending.file.name, pages: null, url: pending.file.preview, notebookId: null }]} />} />
                    <TakuMessage testId="guest-pending">
                      <Typing />
                    </TakuMessage>
                  </>
                )}
              </Thread>
              <div className="dock">
                {composer}
                {errorLine}
              </div>
            </div>
          </section>
        </div>
      )}
      <div ref={box} className="guest-check" />
      {prompt !== null && (
        <Sheet title={t.prompt.title} onClose={() => setPrompt(null)} testId="guest-prompt">
          <div className="stack-tight">
            <p>{prompt === "used" ? t.prompt.used : t.prompt[prompt]}</p>
            {messages.length > 0 && <p className="soft">{t.prompt.keep}</p>}
            <div className="actions">
              <Link to={SIGN_UP} className="pill">
                {t.prompt.go}
              </Link>
              <Link to="/signin" className="pill ghost">
                {t.prompt.have}
              </Link>
            </div>
            <button type="button" className="pill ghost" onClick={() => setPrompt(null)}>
              {t.prompt.later}
            </button>
          </div>
        </Sheet>
      )}
    </AppShell>
  );
}
