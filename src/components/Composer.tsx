import { useQuery } from "convex/react";
import { ArrowUp, BookOpen, ChevronDown, Gauge, Lightbulb, SlidersHorizontal, Square, Target } from "lucide-react";
import { Link } from "react-router";
import { createPortal } from "react-dom";
import { api } from "../../convex/_generated/api";
import { STUDY_MODES, type StudyMode } from "../../convex/accounts/voices";
import { DEPTHS, QUESTION_MAX_CHARS, refusalMessage } from "../../convex/plans/config";
import { openPlans } from "../plans/planText";
import { useDepth } from "./studySession";
import { useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { copy } from "../copy/en";
import { Menu, MenuChoice, Sheet } from "./ui";
import { Beam } from "./motion/Beam";

export type AnswerMode = "answer" | "guide";
export type SourceMode = "only_mine" | "mine_plus";

/** A chip's label: the full name on wide screens, a short one on phones. */
function ChipText({ full, short }: { full: string; short: string }) {
  return (
    <>
      <span className="chip-full">{full}</span>
      <span className="chip-short" aria-hidden="true">
        {short}
      </span>
    </>
  );
}

/**
 * The question box: a textarea and the answer settings. On wide screens each
 * setting is its own chip ("Only my notes" or "My notes plus Taku's ideas",
 * "Show me the answer" or "Guide me", the study mode, how hard Taku thinks and
 * in Ask Taku the notebooks Taku answers from). On phones those chips fold
 * into one Options button that opens a sheet, so the bar is only the
 * paperclip, Options and send, and send is never pushed off the screen.
 * Enter sends, Shift and Enter makes a new line.
 */
export function Composer({
  id,
  label,
  placeholder,
  value,
  onChange,
  onSend,
  busy,
  sendLabel,
  answerMode,
  onAnswerMode,
  sourceMode,
  onSourceMode,
  studyMode,
  onStudyMode,
  notebooks,
  extra,
  attach,
  tray,
  hasAttachment = false,
  waiting = false,
  guest,
  counter,
  onStop,
}: {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  busy: boolean;
  sendLabel: string;
  answerMode: AnswerMode;
  onAnswerMode: (mode: AnswerMode) => void;
  sourceMode?: SourceMode;
  onSourceMode?: (mode: SourceMode) => void;
  studyMode: StudyMode;
  onStudyMode: (mode: StudyMode) => void;
  /** Ask Taku's "Use my notebooks" chip, beside the mode chips. */
  notebooks?: ReactNode;
  extra?: ReactNode;
  /** The paperclip (src/components/Attach.tsx), first in the bar. */
  attach?: ReactNode;
  /** Attachments waiting to go, above the text. */
  tray?: ReactNode;
  /** An attachment can be sent with no words. */
  hasAttachment?: boolean;
  /** An attachment is still uploading: send waits. */
  waiting?: boolean;
  /** A guest on /try: Fast only, Smart and Deep study open the sign up prompt instead. */
  guest?: { onLocked: () => void };
  /** A small note beside send, such as a guest's questions left. */
  counter?: ReactNode;
  /** While Taku is writing: send becomes Stop. */
  onStop?: () => void;
}) {
  const t = copy.composer;
  const area = useRef<HTMLTextAreaElement>(null);
  const [options, setOptions] = useState<null | "style" | "depth">(null);
  // Each time the question box gains focus from outside, a honey and Ultramarine light runs once round its edge,
  // then the steady focus ring stays (src/styles/motion.css, .beam).
  const [glow, setGlow] = useState(0);
  const [savedDepth, setDepth] = useDepth();
  const plan = useQuery(api.plans.gate.status, guest === undefined ? {} : "skip");
  const depth = guest === undefined ? savedDepth : "fast";
  const locked = (d: (typeof DEPTHS)[number]) => d !== "fast" && (guest !== undefined || (plan?.on === true && !plan.depths.includes(d)));
  const empty = value.trim().length === 0 && !hasAttachment;
  const blocked = empty || busy || waiting;
  const hasSource = sourceMode !== undefined && onSourceMode !== undefined;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!blocked) onSend();
  };
  const refocus = () => area.current?.focus();

  // The choices, shared by the chip menus (wide screens) and the Options sheet (phones).
  const sourceChoices = (done: () => void) =>
    hasSource &&
    (["only_mine", "mine_plus"] as const).map((m) => (
      <MenuChoice key={m} checked={sourceMode === m} name={t.source[m].name} line={t.source[m].line} onPick={() => (onSourceMode!(m), done())} />
    ));
  const answerChoices = (done: () => void) =>
    (["answer", "guide"] as const).map((m) => <MenuChoice key={m} checked={answerMode === m} name={t.answer[m].name} line={t.answer[m].line} onPick={() => (onAnswerMode(m), done())} />);
  const studyChoices = (done: () => void) =>
    STUDY_MODES.map((m) => <MenuChoice key={m} checked={studyMode === m} name={copy.study.modes[m].name} line={copy.study.modes[m].line} onPick={() => (onStudyMode(m), done())} />);
  const depthChoices = (done: () => void, closeAll: () => void) => (
    <>
      {DEPTHS.map((d) => (
        <MenuChoice
          key={d}
          checked={depth === d}
          name={t.depth[d].name}
          locked={locked(d)}
          line={guest !== undefined && d !== "fast" ? `${t.depth[d].line} ${copy.guest.lockedLine}` : locked(d) && d !== "fast" ? `${t.depth[d].line} ${t.depthLocked[d]}` : t.depth[d].line}
          onPick={() => {
            if (guest !== undefined && d !== "fast") return closeAll(), guest.onLocked();
            // Not on this plan: the plans, with the reason, instead of a mode that would be refused.
            if (locked(d)) return closeAll(), openPlans(refusalMessage("not_in_plan", d));
            setDepth(d);
            done();
          }}
        />
      ))}
      {plan?.on === true && guest === undefined && (
        <Link className="menu-choice menu-link" to="/upgrade" onClick={closeAll}>
          <b>{t.seePlans}</b>
        </Link>
      )}
    </>
  );

  // In the sheet a pick stays open, so a learner can set several things in one go.
  const stay = () => undefined;
  const closeSheet = () => setOptions(null);
  const summary = `${t.answer[answerMode].short}, ${copy.study.modes[studyMode].name}, ${t.depth[depth].short}`;

  return (
    <form
      className="composer"
      onSubmit={submit}
      onFocus={(e) => {
        if (e.target instanceof HTMLTextAreaElement && !e.currentTarget.contains(e.relatedTarget as Node | null)) setGlow((n) => n + 1);
      }}
      onPointerDown={(e) => {
        // A tap on a chip, a menu choice or send keeps focus where it is. Moving it would bring the
        // tab bar and keyboard back mid tap, the box would jump, and the tap would miss.
        if (!(e.target instanceof HTMLTextAreaElement) && e.currentTarget.contains(e.target as Node)) e.preventDefault();
      }}
    >
      {glow > 0 && <Beam key={glow} on />}
      {tray}
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <textarea
        id={id}
        ref={area}
        rows={1}
        enterKeyHint="send"
        value={value}
        placeholder={placeholder}
        maxLength={QUESTION_MAX_CHARS}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e: KeyboardEvent<HTMLTextAreaElement>) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            if (!blocked) onSend();
          }
        }}
      />
      <div className="composer-bar">
        {attach}
        <div className="composer-chips">
          {hasSource && (
            <Menu
              className="chip-menu"
              up
              label={`${t.sourceLabel}: ${t.source[sourceMode!].name}`}
              button={
                <span className="chip">
                  <BookOpen size={15} aria-hidden="true" /> <ChipText full={t.source[sourceMode!].name} short={t.source[sourceMode!].short} /> <ChevronDown size={14} aria-hidden="true" />
                </span>
              }
            >
              {(close) => sourceChoices(() => (close(), refocus()))}
            </Menu>
          )}
          <Menu
            className="chip-menu"
            up
            label={`${t.answerLabel}: ${t.answer[answerMode].name}`}
            button={
              <span className="chip">
                <Lightbulb size={15} aria-hidden="true" /> <ChipText full={t.answer[answerMode].name} short={t.answer[answerMode].short} /> <ChevronDown size={14} aria-hidden="true" />
              </span>
            }
          >
            {(close) => answerChoices(() => (close(), refocus()))}
          </Menu>
          <Menu
            className="chip-menu"
            up
            label={`${copy.study.label}: ${copy.study.modes[studyMode].name}`}
            button={
              <span className="chip" data-testid="study-mode-chip">
                <Target size={15} aria-hidden="true" /> <ChipText full={copy.study.modes[studyMode].name} short={copy.study.modes[studyMode].name} /> <ChevronDown size={14} aria-hidden="true" />
              </span>
            }
          >
            {(close) => studyChoices(() => (close(), refocus()))}
          </Menu>
          <Menu
            className="chip-menu"
            up
            label={`${t.depthLabel}: ${t.depth[depth].name}`}
            button={
              <span className="chip" data-testid="depth-chip">
                <Gauge size={15} aria-hidden="true" /> <ChipText full={t.depth[depth].name} short={t.depth[depth].short} /> <ChevronDown size={14} aria-hidden="true" />
              </span>
            }
          >
            {(close) => depthChoices(() => (close(), refocus()), close)}
          </Menu>
          {notebooks}
        </div>
        {/* Phones: two buttons. How Taku answers (style, study mode, notebooks) and how hard it thinks. The keyboard goes down first, so a sheet has the screen. */}
        <button type="button" className="chip composer-options" aria-haspopup="dialog" aria-label={`${t.options}: ${summary}`} onClick={() => (area.current?.blur(), setOptions("style"))} data-testid="composer-options">
          <SlidersHorizontal size={15} aria-hidden="true" />
          <span>{copy.study.modes[studyMode].name}</span>
          <ChevronDown size={14} aria-hidden="true" />
        </button>
        <button type="button" className="chip composer-options" aria-haspopup="dialog" aria-label={`${t.depthLabel}: ${t.depth[depth].name}`} onClick={() => (area.current?.blur(), setOptions("depth"))} data-testid="composer-depth">
          <Gauge size={15} aria-hidden="true" />
          <span>{t.depth[depth].short}</span>
          <ChevronDown size={14} aria-hidden="true" />
        </button>
        <span className="spacer" />
        {extra}
        {counter}
        {onStop !== undefined ? (
          <button type="button" className="send stop" aria-label={t.stop} onClick={onStop} data-testid="stop">
            <Square size={14} fill="currentColor" aria-hidden="true" />
            <span className="send-label">{t.stop}</span>
          </button>
        ) : (
          <button type="submit" className="send" aria-label={sendLabel} disabled={blocked}>
            <ArrowUp size={18} aria-hidden="true" />
            <span className="send-label">{sendLabel}</span>
          </button>
        )}
      </div>
      {options === "style" &&
        createPortal(
          <Sheet title={t.optionsTitle} onClose={closeSheet} testId="composer-options-sheet">
            <div className="composer-sheet">
              {notebooks !== undefined && (
                <section onClickCapture={closeSheet}>
                  <h3>{t.notebooksLabel}</h3>
                  {notebooks}
                </section>
              )}
              {hasSource && (
                <section>
                  <h3>{t.sourceLabel}</h3>
                  {sourceChoices(stay)}
                </section>
              )}
              <section>
                <h3>{t.answerLabel}</h3>
                {answerChoices(stay)}
              </section>
              <section>
                <h3>{copy.study.label}</h3>
                {studyChoices(stay)}
              </section>
            </div>
          </Sheet>,
          document.body,
        )}
      {options === "depth" &&
        createPortal(
          <Sheet title={t.depthLabel} onClose={closeSheet} testId="composer-depth-sheet">
            <div className="composer-sheet">
              <section>{depthChoices(closeSheet, closeSheet)}</section>
            </div>
          </Sheet>,
          document.body,
        )}
    </form>
  );
}
