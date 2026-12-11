import { useConvexAuth } from "convex/react";
import { ArrowLeft, CheckCircle2, Circle, Compass, Lightbulb, RotateCcw, Target, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { BrandMark } from "../components/BrandMark";
import { Confetti } from "../components/Confetti";
import { useAppShellMarker } from "../components/Layout";
import { ThemeToggle, useThemeMode } from "../components/ThemeToggle";
import { copy } from "../copy/en";
import { useMediaQuery } from "./LabControl";
import { safeFrom } from "./links";
import { loadLabProgress, saveLabSolved } from "./progress";
import type { LabChallengeConfig, LabPredictionConfig, LabSlug, LabTelemetryItem } from "./types";

export interface LabChallengeItem extends LabChallengeConfig {
  /** Evaluates either interactive state ("state") or typed/selected answer. */
  check: (answer: string) => boolean;
}

interface LabShellProps {
  slug: LabSlug;
  title: string;
  guide: string;
  tryAction: string;
  hasInteracted: boolean;
  prediction?: LabPredictionConfig;
  telemetry: LabTelemetryItem[];
  stage: ReactNode;
  controls: ReactNode;
  challenges: LabChallengeItem[];
  onReset: () => void;
  /** Optional hook notified when active challenge changes (e.g. to show target curve). */
  onChallengeChange?: (challengeId: string | null) => void;
}

/**
 * Shared workbench shell for every Virtual Lab:
 * - Signed in, it follows the learner's look and theme toggle; the public lab is light.
 * - Left: interactive stage + tabular numeric telemetry strip.
 * - Right: optional Predict first -> What this shows -> Try this -> controls -> 3 step Challenge loop.
 */
export function LabShell({
  slug,
  title,
  guide,
  tryAction,
  hasInteracted,
  prediction,
  telemetry,
  stage,
  controls,
  challenges,
  onReset,
  onChallengeChange,
}: LabShellProps) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const l = copy.labs;
  // Opened from a chat, a notebook or Progress: closing the lab goes back there. Only paths inside the app count.
  const [params] = useSearchParams();
  const from = safeFrom(params.get("from"));
  const exitTo = from ?? "/labs";
  // A signed in lab follows the learner's look (docs/UI_RESCUE_PLAN.md section 6); public pages are light.
  useAppShellMarker(isAuthenticated);
  const mode = useThemeMode();
  const labTheme = isAuthenticated ? mode : "light";
  const [tab, setTab] = useState<"explore" | "challenge">("explore");
  const [idx, setIdx] = useState(0);
  const [answer, setAnswer] = useState("");
  const [showHint, setShowHint] = useState(false);
  const [result, setResult] = useState<"idle" | "ok" | "miss">("idle");
  const [solved, setSolved] = useState<Set<string>>(() => new Set(loadLabProgress()[slug] ?? []));
  const [doneAll, setDoneAll] = useState(false);
  // Confetti plays once, at the moment the last challenge is done, not each time the finished tab is reopened.
  const [cheer, setCheer] = useState(false);

  // Optional Predict before you touch state
  const [predictSkipped, setPredictSkipped] = useState(false);
  const [predictChoice, setPredictChoice] = useState<string | null>(null);

  useEffect(() => {
    document.getElementById("prerender")?.remove();
  }, []);

  const current = challenges[idx] ?? null;

  useEffect(() => {
    onChallengeChange?.(tab === "challenge" && !doneAll && current !== null ? current.id : null);
  }, [tab, doneAll, current, onChallengeChange]);

  const switchTab = (next: "explore" | "challenge") => {
    setTab(next);
    setCheer(false);
    setResult("idle");
    setShowHint(false);
  };

  const submit = () => {
    if (current === null) return;
    const ok = current.check(answer);
    setResult(ok ? "ok" : "miss");
    if (ok) {
      setSolved((prev) => {
        const next = new Set(prev).add(current.id);
        saveLabSolved(slug, [...next]);
        return next;
      });
    }
  };

  const nextChallenge = () => {
    setAnswer("");
    setShowHint(false);
    setResult("idle");
    if (idx + 1 < challenges.length) {
      setIdx(idx + 1);
    } else {
      setDoneAll(true);
      setCheer(true);
    }
  };

  const restartAll = () => {
    setIdx(0);
    setAnswer("");
    setShowHint(false);
    setResult("idle");
    setDoneAll(false);
  };

  const isDesktop = useMediaQuery("(min-width: 961px)");
  const showPredict = prediction !== undefined && !predictSkipped;
  const predictRevealed = predictChoice !== null && hasInteracted;
  const predictMatched = predictChoice !== null && prediction !== undefined && predictChoice === prediction.correctId;

  const coachCard = (
    <div className="lab-coach" data-testid="lab-guide">
      <div className="lab-coach-about">
        <span className="lab-guide-label">{l.whatYouTest}</span>
        <p>{guide}</p>
      </div>
      <div className={`lab-try${hasInteracted ? " done" : ""}`}>
        <span className="lab-try-icon" aria-hidden="true">
          {hasInteracted ? <CheckCircle2 size={15} /> : <Circle size={15} />}
        </span>
        <span>
          <strong>{hasInteracted ? `${l.tryThisDone}: ` : `${l.tryThisLabel}: `}</strong>
          {tryAction}
        </span>
      </div>
    </div>
  );

  const controlsSection = (
    <>
      <div className="lab-controls-head">
        <span className="lab-guide-label">{l.controlsLabel}</span>
        <button
          type="button"
          className="lab-reset-btn"
          onClick={() => {
            onReset();
            setResult("idle");
          }}
        >
          <RotateCcw size={13} aria-hidden="true" />
          {l.reset}
        </button>
      </div>
      <div className="lab-controls" data-testid="lab-controls">
        {controls}
      </div>
    </>
  );

  const body = (
    <div className="lab-work" data-testid="lab-workbench">
      <div className="lab-stage-col">
        <div className="lab-stage">{stage}</div>
        <dl className="lab-telemetry" aria-label="Live measurements">
          {telemetry.map((item) => (
            <div key={item.label} className="lab-stat">
              <dt>{item.label}</dt>
              <dd>{item.value}</dd>
            </div>
          ))}
        </dl>
        {isDesktop && coachCard}
      </div>

      <aside className="lab-side" aria-label={title}>
        <div className="lab-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            className="lab-tab"
            aria-selected={tab === "explore"}
            onClick={() => switchTab("explore")}
          >
            <Compass size={16} aria-hidden="true" />
            {l.exploreTab}
          </button>
          <button
            type="button"
            role="tab"
            className="lab-tab"
            aria-selected={tab === "challenge"}
            onClick={() => switchTab("challenge")}
          >
            <Target size={16} aria-hidden="true" />
            {l.challengeTab} ({solved.size}/{challenges.length})
          </button>
        </div>

        {tab === "explore" ? (
          <>
            {controlsSection}

            {!isDesktop && coachCard}

            {showPredict && prediction !== undefined && (
              <div className="lab-predict" data-testid="lab-predict">
                <div className="lab-predict-head">
                  <span>{l.predictEyebrow}</span>
                  <button
                    type="button"
                    className="pill ghost small"
                    onClick={() => setPredictSkipped(true)}
                  >
                    {l.skipPredict}
                  </button>
                </div>
                <p className="lab-predict-q">{prediction.question}</p>
                <div className="lab-options" role="group" aria-label={l.predictEyebrow}>
                  {prediction.options.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className="lab-option"
                      aria-pressed={predictChoice === opt.id}
                      onClick={() => setPredictChoice(opt.id)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                {predictChoice !== null && (
                  <p className={`lab-predict-note${predictRevealed && predictMatched ? " ok" : ""}`}>
                    {predictRevealed
                      ? `${predictMatched ? l.predictMatched : l.predictSurprise} ${prediction.reveal}`
                      : l.predictLocked}
                  </p>
                )}
              </div>
            )}
          </>
        ) : doneAll ? (
          <div className="lab-challenge">
            <div className="lab-feedback ok" role="status">
              <strong>
                <CheckCircle2 size={16} aria-hidden="true" style={{ verticalAlign: "-3px", marginRight: "6px" }} />
                {l.completedTitle}
              </strong>
              {cheer && <Confetti />}
              <p>{l.completedLine}</p>
            </div>
            <div className="actions">
              <button type="button" className="pill small" onClick={restartAll}>
                {l.restartChallenges}
              </button>
              <Link to={exitTo} className="pill ghost small">
                {from === null ? l.backToHub : l.backToFrom}
              </Link>
            </div>
          </div>
        ) : current !== null ? (
          <div className="lab-challenge">
            <div className="lab-progress">
              <span>{l.challengeCounter(idx + 1, challenges.length)}</span>
              <span className="lab-dots" aria-hidden="true">
                {challenges.map((c, i) => (
                  <span
                    key={c.id}
                    className={`lab-dot${solved.has(c.id) ? " done" : i === idx ? " active" : ""}`}
                  />
                ))}
              </span>
            </div>

            <p className="lab-prompt">{current.prompt}</p>

            {current.kind === "number" && (
              <div className="lab-answer-row">
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label={l.enterNumber}
                  placeholder={l.enterNumber}
                  value={answer}
                  onChange={(e) => {
                    setAnswer(e.target.value);
                    if (result !== "idle") setResult("idle");
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") submit();
                  }}
                />
                {current.unit !== undefined && <span className="lab-unit">{current.unit}</span>}
              </div>
            )}

            {current.kind === "choice" && current.options !== undefined && (
              <div className="lab-options" role="group" aria-label={current.prompt}>
                {current.options.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className="lab-option"
                    aria-pressed={answer === opt.id}
                    onClick={() => {
                      setAnswer(opt.id);
                      if (result !== "idle") setResult("idle");
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            <div className="actions">
              {result === "ok" ? (
                <button type="button" className="pill small" onClick={nextChallenge}>
                  {l.nextChallenge}
                </button>
              ) : (
                <button
                  type="button"
                  className="pill small"
                  onClick={submit}
                  disabled={current.kind !== "state" && answer.trim() === ""}
                >
                  {result === "miss" ? l.tryAgain : l.check}
                </button>
              )}
              <button
                type="button"
                className="pill ghost small"
                aria-expanded={showHint}
                onClick={() => setShowHint((v) => !v)}
              >
                <Lightbulb size={15} aria-hidden="true" />
                {l.hint}
              </button>
            </div>

            {showHint && <p className="lab-hint">{current.hint}</p>}

            {result !== "idle" && (
              <div className={`lab-feedback ${result}`} role="status" aria-live="polite">
                <strong>{result === "ok" ? l.correctPrefix : l.missPrefix}</strong>
                <p>{result === "ok" ? current.explain : current.hint}</p>
              </div>
            )}

            <div className="lab-challenge-controls">{controlsSection}</div>
          </div>
        ) : null}
      </aside>
    </div>
  );

  // Until sign in is known, show nothing rather than the light public lab flashing before the learner's look.
  if (isLoading) return null;

  return (
    <div className="lab-studio" data-lab-theme={labTheme} data-testid="lab-studio">
      <header className="topbar">
        {isAuthenticated ? (
          <Link to={exitTo} className="pill ghost small focus-exit" data-testid="lab-exit">
            <X size={16} aria-hidden="true" /> {copy.focus.exit}
          </Link>
        ) : (
          <>
            <Link to="/" className="topbar-mark" aria-label={`${copy.appName}, ${copy.nav.home}`}>
              <BrandMark />
            </Link>
            <Link to={exitTo} className="pill ghost small" data-testid="lab-exit">
              <ArrowLeft size={15} aria-hidden="true" />
              <span className="hide-narrow">{from === null ? l.backToHub : l.backToFrom}</span>
            </Link>
          </>
        )}
        <span className="topbar-title">{title}</span>
        <span className="spacer" />
        {isAuthenticated && <ThemeToggle className="icon-button" />}
        {!isAuthenticated && (
          <Link to="/signin" className="pill small">
            {copy.landing.nav.signIn}
          </Link>
        )}
      </header>
      <main className="lab-shell-main">{body}</main>
    </div>
  );
}
