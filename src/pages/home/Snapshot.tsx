import { useQuery } from "convex/react";
import { ArrowRight, CalendarDays, Target } from "lucide-react";
import { Link } from "react-router";
import { api } from "../../../convex/_generated/api";
import { practiseLink } from "../../components/progressLinks";
import { copy } from "../../copy/en";
import type { Today, TodayItem } from "./today";

type Move = { text: string; to: string; label: string };

/** Where an item of today's list leads, and what its button says. */
export function itemAction(item: TodayItem): Omit<Move, "text"> {
  const t = copy.home.today;
  if (item.kind === "topic") return { to: practiseLink(item.title), label: t.practise };
  if (item.kind === "cards") return { to: item.notebookId !== null ? `/n/${item.notebookId}/review` : "/notebooks", label: t.review };
  return { to: "/progress", label: t.openProgress };
}

function moveFor(today: Today, hasTopics: boolean, weakest: string | null): Move {
  const t = copy.home.today;
  const top = today.top;
  if (top === null) return { text: today.allDone ? t.allDone : hasTopics ? copy.home.snapshot.next : t.empty, to: "/progress", label: t.openProgress };
  const topic = (title: string, weak: boolean) => (title === weakest ? t.startWeakest(title) : weak ? t.startWeak(title) : t.start(title));
  const text = top.kind === "topic" ? topic(top.title, top.weak) : top.kind === "cards" ? copy.home.snapshot.cards(top.count) : t.revise;
  return { text, ...itemAction(top) };
}

/**
 * The next move card beside the study tiles: the exam countdown when there is
 * an exam date, and the first thing on today's list that is not done yet,
 * with its action bottom left. Sized to its content.
 */
export function Snapshot({ today, loading }: { today: Today; loading: boolean }) {
  const t = copy.home.snapshot;
  const summary = useQuery(api.study.topics.summary);
  if (loading || summary === undefined) return null;
  const move = moveFor(today, summary.counts.total > 0, summary.weakest);
  return (
    <section className="panel snapshot" aria-labelledby="snapshot" data-testid="next-move">
      <h2 id="snapshot" className="progress-label">
        <Target size={16} aria-hidden="true" /> {t.title}
      </h2>
      {today.exam !== null && (
        <p className="snapshot-exam">
          <CalendarDays size={18} aria-hidden="true" /> <b>{t.exam(today.exam.days, today.exam.label)}</b>
        </p>
      )}
      <p className="snapshot-move">{move.text}</p>
      <Link to={move.to} className="pill small">
        {move.label} <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </section>
  );
}
