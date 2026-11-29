import { useQuery } from "convex/react";
import { ArrowUp, BookOpen, ChevronDown, Gauge, Lightbulb, Target } from "lucide-react";
import { Link } from "react-router";
import { api } from "../../convex/_generated/api";
import { STUDY_MODES, type StudyMode } from "../../convex/accounts/voices";
import { DEPTHS, QUESTION_MAX_CHARS } from "../../convex/plans/config";
import { useDepth } from "./studySession";
import { useRef, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { copy } from "../copy/en";
import { Menu, MenuChoice } from "./ui";

export type AnswerMode = "answer" | "guide";
export type SourceMode = "only_mine" | "mine_plus";

/** A chip's label: the full name on wide screens, a short one on phones so both chips fit one row. */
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
 * The question box: a textarea and three chips. "Only my notes" or "My notes
 * plus Taku's ideas" (notebooks only), "Show me the answer" or "Guide me",
 * the study mode (Learn, Test me, Sprint, Exam prep), how hard Taku thinks
 * (Fast, Smart, Deep study, kept on this device: useDepth), and in Ask Taku the
 * notebooks Taku answers from (`notebooks`). Each chip opens a
 * small menu with a one line explanation and the full name. Enter sends,
 * Shift and Enter makes a new line.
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
}) {
  const t = copy.composer;
  const area = useRef<HTMLTextAreaElement>(null);
  const [savedDepth, setDepth] = useDepth();
  const plan = useQuery(api.plans.gate.status, guest === undefined ? {} : "skip");
  const depth = guest === undefined ? savedDepth : "fast";
  const locked = (d: (typeof DEPTHS)[number]) => d !== "fast" && (guest !== undefined || (plan?.on === true && !plan.depths.includes(d)));
  const empty = value.trim().length === 0 && !hasAttachment;
  const blocked = empty || busy || waiting;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!blocked) onSend();
  };
  return (
    <form
      className="composer"
      onSubmit={submit}
      onPointerDown={(e) => {
        // A tap on a chip, a menu choice or send keeps focus where it is. Moving it would bring the
        // tab bar and keyboard back mid tap, the box would jump, and the tap would miss.
        if (!(e.target instanceof HTMLTextAreaElement)) e.preventDefault();
      }}
    >
      {tray}
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <textarea
        id={id}
        ref={area}
        rows={1}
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
        {sourceMode !== undefined && onSourceMode !== undefined && (
          <Menu
            className="chip-menu"
            up
            label={`${t.sourceLabel}: ${t.source[sourceMode].name}`}
            button={
              <span className="chip">
                <BookOpen size={15} aria-hidden="true" /> <ChipText full={t.source[sourceMode].name} short={t.source[sourceMode].short} /> <ChevronDown size={14} aria-hidden="true" />
              </span>
            }
          >
            {(close) =>
              (["only_mine", "mine_plus"] as const).map((m) => (
                <MenuChoice key={m} checked={sourceMode === m} name={t.source[m].name} line={t.source[m].line} onPick={() => (onSourceMode(m), close(), area.current?.focus())} />
              ))
            }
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
          {(close) =>
            (["answer", "guide"] as const).map((m) => (
              <MenuChoice key={m} checked={answerMode === m} name={t.answer[m].name} line={t.answer[m].line} onPick={() => (onAnswerMode(m), close(), area.current?.focus())} />
            ))
          }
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
          {(close) =>
            STUDY_MODES.map((m) => (
              <MenuChoice key={m} checked={studyMode === m} name={copy.study.modes[m].name} line={copy.study.modes[m].line} onPick={() => (onStudyMode(m), close(), area.current?.focus())} />
            ))
          }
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
          {(close) => (
            <>
              {DEPTHS.map((d) => (
                <MenuChoice
                  key={d}
                  checked={depth === d}
                  name={t.depth[d].name}
                  locked={guest !== undefined && locked(d)}
                  line={guest !== undefined && d !== "fast" ? `${t.depth[d].line} ${copy.guest.lockedLine}` : locked(d) && d !== "fast" ? `${t.depth[d].line} ${t.depthLocked[d]}` : t.depth[d].line}
                  onPick={() => {
                    close();
                    if (guest !== undefined && d !== "fast") return guest.onLocked();
                    setDepth(d);
                    area.current?.focus();
                  }}
                />
              ))}
              {plan?.on === true && guest === undefined && (
                <Link className="menu-choice menu-link" to="/upgrade" onClick={close}>
                  <b>{t.seePlans}</b>
                </Link>
              )}
            </>
          )}
        </Menu>
        {notebooks}
        <span className="spacer" />
        {extra}
        {counter}
        <button type="submit" className="send" aria-label={sendLabel} disabled={blocked}>
          <ArrowUp size={18} aria-hidden="true" />
          <span className="send-label">{sendLabel}</span>
        </button>
      </div>
    </form>
  );
}
