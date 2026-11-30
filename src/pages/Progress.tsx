import { useQuery } from "convex/react";
import { CalendarDays, Layers, MessageCircle } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { api } from "../../convex/_generated/api";
import type { Doc } from "../../convex/_generated/dataModel";
import { nextExam } from "../../convex/accounts/personal";
import { AppShell } from "../components/Layout";
import { copy } from "../copy/en";

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });

/**
 * Progress (/progress), first version: the exam countdown from the sign up
 * answers, flashcards due (the old Review tab), and one tap questions to Ask
 * Taku with the exam already in them. Topic tracking (covered, left, weak
 * topics) comes next and is shown as coming soon.
 */
export default function Progress({ profile }: { profile: Doc<"profiles"> }) {
  const t = copy.progress;
  const [now] = useState(() => Date.now());
  const due = useQuery(api.study.cards.dueCount, { now });
  const exam = nextExam(profile.examDates, now);
  const later = (profile.examDates ?? []).filter((d) => d.date >= new Date(now).toISOString().slice(0, 10) && (exam === null || d.label !== exam.label || d.date !== exam.date));
  const subjects = profile.subjects ?? [];
  const subjectText = subjects.length > 0 ? subjects.join(", ") : (profile.studying ?? "");
  const ask = (q: string) => `/chat?ask=${encodeURIComponent(q)}`;
  const reviewTo = due?.notebookId != null ? `/n/${due.notebookId}/review` : "/notebooks";
  const dueCount = due?.count ?? 0;

  return (
    <AppShell title={t.title}>
      <div className="page stack progress-page">
        <h1>{t.title}</h1>

        <section className="panel progress-exam" aria-labelledby="progress-exam">
          <span className="progress-label" id="progress-exam">
            <CalendarDays size={16} aria-hidden="true" /> {t.examTitle}
          </span>
          {exam === null ? (
            <>
              <p className="lead">{t.noExam}</p>
              <Link to="/settings#studies" className="pill small">
                {t.addExam}
              </Link>
            </>
          ) : (
            <>
              <div className="progress-count">
                <b>{exam.days}</b>
                <span>{t.daysTo(exam.days, exam.label)}</span>
              </div>
              <p className="soft">{DATE.format(new Date(`${exam.date}T00:00:00`))}</p>
              {later.length > 0 && (
                <ul className="progress-later">
                  {later.map((d) => (
                    <li key={`${d.label}${d.date}`}>
                      <span>{d.label}</span>
                      <span className="soft">{DATE.format(new Date(`${d.date}T00:00:00`))}</span>
                    </li>
                  ))}
                </ul>
              )}
              <Link to="/settings#studies" className="link-quiet">
                {t.changeExams}
              </Link>
            </>
          )}
        </section>

        <section className="panel progress-ask" aria-labelledby="progress-ask">
          <span className="progress-label" id="progress-ask">
            <MessageCircle size={16} aria-hidden="true" /> {t.askTitle}
          </span>
          <div className="progress-actions">
            <Link to={ask(exam === null ? t.planQuestionNoExam(subjectText) : t.planQuestion(exam.label, exam.days, subjectText))} className="pill">
              {t.plan}
            </Link>
            <Link to={ask(t.todayQuestion(subjectText))} className="pill ghost">
              {t.today}
            </Link>
            <Link to={ask(t.quizQuestion(subjectText))} className="pill ghost">
              {t.quiz}
            </Link>
          </div>
        </section>

        <section className="panel progress-cards" aria-labelledby="progress-cards">
          <span className="progress-label" id="progress-cards">
            <Layers size={16} aria-hidden="true" /> {t.cardsTitle}
          </span>
          <p className="lead">{dueCount === 0 ? t.noCards : t.cardsDue(dueCount)}</p>
          <p className="soft">{t.cardsHow}</p>
          {dueCount > 0 && (
            <Link to={reviewTo} className="pill small">
              {t.review}
            </Link>
          )}
        </section>

        <section className="panel progress-topics" aria-labelledby="progress-topics">
          <div className="row-between">
            <span className="progress-label" id="progress-topics">
              {t.topicsTitle}
            </span>
            <span className="status-chip">{t.soon}</span>
          </div>
          <p className="soft">{t.topicsLine}</p>
        </section>
      </div>
    </AppShell>
  );
}
