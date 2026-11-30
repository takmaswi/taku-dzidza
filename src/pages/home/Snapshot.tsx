import { useQuery } from "convex/react";
import { ArrowRight, CalendarDays, Target } from "lucide-react";
import { Link } from "react-router";
import { api } from "../../../convex/_generated/api";
import type { Doc } from "../../../convex/_generated/dataModel";
import { nextExam } from "../../../convex/accounts/personal";
import { practiseLink } from "../../components/progressLinks";
import { copy } from "../../copy/en";

/**
 * The Home snapshot: the next exam countdown and today's single best move,
 * the weakest topic to practise, else flashcards due, else a pointer to
 * Progress. Thin border, no shadow.
 */
export function Snapshot({ profile, now, due }: { profile: Doc<"profiles">; now: number; due: { count: number; notebookId: string | null } | undefined }) {
  const t = copy.home.snapshot;
  const summary = useQuery(api.study.topics.summary);
  if (summary === undefined) return null;
  const exam = nextExam(profile.examDates, now);
  const dueCount = due?.count ?? 0;
  let move: { text: string; to: string; label: string };
  if (summary.weakest !== null) move = { text: t.weak(summary.weakest), to: practiseLink(summary.weakest), label: copy.progress.practise };
  else if (dueCount > 0) move = { text: t.cards(dueCount), to: due?.notebookId != null ? `/n/${due.notebookId}/review` : "/notebooks", label: t.review };
  else move = { text: summary.counts.total === 0 ? t.none : t.next, to: "/progress", label: t.open };
  return (
    <section className="panel snapshot rise" aria-labelledby="snapshot">
      <h2 id="snapshot" className="progress-label">
        <Target size={16} aria-hidden="true" /> {t.title}
      </h2>
      {exam !== null && (
        <p className="snapshot-exam">
          <CalendarDays size={18} aria-hidden="true" /> <b>{t.exam(exam.days, exam.label)}</b>
        </p>
      )}
      <p>{move.text}</p>
      <Link to={move.to} className="pill small">
        {move.label} <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </section>
  );
}
