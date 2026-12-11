import { useMutation } from "convex/react";
import { ArrowRight, CalendarDays, Check, Circle, Layers, RotateCcw, Target } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Confetti } from "../../components/Confetti";
import { copy } from "../../copy/en";
import { itemAction } from "./Snapshot";
import type { Today, TodayItem } from "./today";

function ItemRow({ item }: { item: TodayItem }) {
  const t = copy.home.today;
  const action = itemAction(item);
  const text = item.kind === "topic" ? item.title : item.kind === "cards" ? t.cards(item.count) : t.revise;
  const Icon = item.kind === "cards" ? Layers : item.kind === "revise" ? RotateCcw : Target;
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

/**
 * Today's list, opened from the honey tile on Home. The exam countdown on
 * top, then the day's topics, then flashcards. A crash plan day can be ticked
 * done here with the same tick Progress uses, so both show the same state; a
 * tick that clears the whole list throws a little confetti.
 */
export function TodayPanel({ today }: { today: Today }) {
  const t = copy.home.today;
  const tick = useMutation(api.study.crash.tick);
  const [cheer, setCheer] = useState(0);
  const day = today.planDay;
  const onlyPlan = today.items.every((i) => i.kind !== "cards");
  const toggle = async () => {
    if (day === null) return;
    await tick({ planId: day.planId as Id<"studyPlans">, index: day.index, done: !day.done });
    if (!day.done && onlyPlan) setCheer((n) => n + 1);
  };
  return (
    <section id="today-list" className="panel today-panel" aria-labelledby="today-title" data-testid="today-list">
      <div className="today-head">
        <h2 id="today-title">{t.title}</h2>
        {today.exam !== null && (
          <span className="today-exam">
            <CalendarDays size={16} aria-hidden="true" /> {t.exam(today.exam.label, today.exam.days)}
          </span>
        )}
      </div>
      {today.items.length === 0 ? (
        <p className="soft">{t.empty}</p>
      ) : (
        <>
          {day !== null && <p className="eyebrow today-source">{t.fromPlan}</p>}
          <ul className="today-items">
            {today.items.map((item, i) => (
              <ItemRow key={`${item.kind}-${i}`} item={item} />
            ))}
          </ul>
        </>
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
