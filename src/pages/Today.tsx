import { useMutation } from "convex/react";
import { ArrowRight, CalendarDays, Check, Circle, Layers, RotateCcw, Target } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { api } from "../../convex/_generated/api";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import { Confetti } from "../components/Confetti";
import { AppShell } from "../components/Layout";
import { copy } from "../copy/en";
import { itemAction } from "./home/Snapshot";
import type { Today as TodayList, TodayItem } from "./home/today";
import { useToday } from "./home/useToday";

function ItemRow({ item }: { item: TodayItem }) {
  const t = copy.home.today;
  const action = itemAction(item);
  const text = item.kind === "topic" ? item.title : t.revise;
  const Icon = item.kind === "revise" ? RotateCcw : Target;
  return (
    <li className={item.done ? "today-item done" : "today-item"}>
      <span className="status">
        {item.done ? <Check size={18} aria-hidden="true" /> : <Icon size={18} aria-hidden="true" />}
        {item.done && <span className="sr-only">{t.done}</span>}
      </span>
      <span className="grow">
        <b>{text}</b>
        {item.kind === "topic" && item.weak && <span className="today-tag">{t.weakTag}</span>}
      </span>
      {!item.done && (
        <Link to={action.to} className="pill ghost small" aria-label={`${action.label}: ${text}`}>
          {action.label} <ArrowRight size={14} aria-hidden="true" />
        </Link>
      )}
    </li>
  );
}

/** The day's topics, with the crash plan tick when the day comes from a plan. */
function TodayTopics({ today }: { today: TodayList }) {
  const t = copy.home.today;
  const tick = useMutation(api.study.crash.tick);
  const [cheer, setCheer] = useState(0);
  const day = today.planDay;
  const toggle = async () => {
    if (day === null) return;
    await tick({ planId: day.planId as Id<"studyPlans">, index: day.index, done: !day.done });
    if (!day.done) setCheer((n) => n + 1);
  };
  return (
    <section className="panel today-panel" aria-labelledby="today-topics" data-testid="today-list">
      <h2 id="today-topics" className="progress-label">
        <Target size={16} aria-hidden="true" /> {day !== null ? t.fromPlan : t.topicsTitle}
      </h2>
      {today.items.length === 0 ? (
        <>
          <p>{t.covered}</p>
          <div>
            <Link to="/progress" className="pill ghost small">
              {t.openProgress} <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </>
      ) : (
        <ul className="today-items">
          {today.items.map((item, i) => (
            <ItemRow key={`${item.kind}-${i}`} item={item} />
          ))}
        </ul>
      )}
      {today.allDone && <p className="today-done">{t.allDone}</p>}
      {day !== null && (
        <div className="today-actions">
          <button type="button" className={day.done ? "pill ghost small" : "pill small"} onClick={() => void toggle()} aria-pressed={day.done}>
            {day.done ? <RotateCcw size={15} aria-hidden="true" /> : <Circle size={15} aria-hidden="true" />} {day.done ? t.undo : t.markDone}
            {cheer > 0 && <Confetti key={cheer} />}
          </button>
        </div>
      )}
    </section>
  );
}

/**
 * Today (docs/FIX_ROUND_2.md section 2), opened from the honey tile on Home.
 * Top to bottom: the exam countdown when there is an exam date, the day's
 * topics (or one setup card when there is nothing to plan from yet), and one
 * small line for flashcards due at the very end.
 */
export default function Today({ profile }: { profile: Doc<"profiles"> }) {
  const t = copy.home.today;
  const [now] = useState(() => Date.now());
  const { today, loading } = useToday(profile, now);
  const cards = today.cards;
  return (
    <AppShell title={t.title}>
      <div className="page-narrow stack today-page">
        <h1>{t.title}</h1>
        {today.exam !== null && (
          <section className="panel today-exam-card" aria-label={t.examLabel} data-testid="today-exam">
            <CalendarDays size={22} aria-hidden="true" />
            <p>
              <b className="display-num">{today.exam.days}</b> <span>{t.examLine(today.exam.label, today.exam.days)}</span>
            </p>
          </section>
        )}
        {loading ? null : today.setup !== null ? (
          <section className="panel today-setup" aria-labelledby="today-setup" data-testid="today-setup">
            <h2 id="today-setup">{t.setup[today.setup]}</h2>
            <p className="soft">{t.setupLine}</p>
            <div>
              <Link to="/progress#setup" className="pill">
                {t.setupAction} <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          </section>
        ) : (
          <TodayTopics today={today} />
        )}
        {cards !== null && (
          <Link to={cards.notebookId !== null ? `/n/${cards.notebookId}/review` : "/notebooks"} className="today-cards" data-testid="today-cards">
            <Layers size={16} aria-hidden="true" /> {t.cards(cards.count)} <ArrowRight size={14} aria-hidden="true" />
          </Link>
        )}
      </div>
    </AppShell>
  );
}
