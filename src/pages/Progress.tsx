import { useQuery } from "convex/react";
import { AlertCircle, CalendarDays, CheckCircle2, Circle, Layers, ListChecks, MessageCircle, Plus, Target } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { api } from "../../convex/_generated/api";
import type { Doc } from "../../convex/_generated/dataModel";
import { nextExam } from "../../convex/accounts/personal";
import { coveredPercent, pace, type Pace } from "../../convex/study/topicRules";
import { AppShell } from "../components/Layout";
import { Beam } from "../components/motion/Beam";
import { useCountUp, useFirstView } from "../components/motion/hooks";
import { gapsLink, practiseLink } from "../components/progressLinks";
import { copy } from "../copy/en";
import { LabPill } from "../labs/LabPill";
import { AddTopics } from "./progress/AddTopics";
import { ProgressSetup } from "./progress/Setup";
import { CrashButton, CrashPlan } from "./progress/CrashPlan";
import { SubjectBars } from "./progress/SubjectBars";
import { TopicList } from "./progress/TopicList";

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });

/** A Progress total that counts up from zero the first time the totals are shown in a visit. */
function Total({ n }: { n: number }) {
  const first = useFirstView("progress-totals");
  return <>{useCountUp(n, first)}</>;
}

/** The pace line in plain words (convex/study/topicRules.ts, pace). */
function paceText(p: Pace): string {
  const t = copy.progress.pace;
  switch (p.kind) {
    case "empty":
      return t.empty;
    case "noExam":
      return t.noExam(p.left);
    case "done":
      return t.done;
    case "today":
      return t.today;
    case "easy":
      return t.easy(p.left, p.everyDays);
    case "steady":
      return t.steady(p.left, p.perDay);
    case "tight":
      return t.tight(p.left, p.perDay);
  }
}

/**
 * Progress (/progress): the exam countdown, topics covered, left and weak
 * with the pace to the exam, a crash plan when the maths does not work, weak
 * topics to practise, the topic list (Beta), one tap questions to Ask Taku,
 * and flashcards due.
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
  const topics = useQuery(api.study.topics.list);
  const crash = useQuery(api.study.crash.latest);
  const [adding, setAdding] = useState(false);
  // How many topics the last add put in, shown above the topic list. The form stays open after an add, so another subject can follow.
  const [added, setAdded] = useState<number | null>(null);
  const onAdded = (n: number) => {
    setAdded(n);
    setAdding(true);
  };
  const today = new Date(now).toISOString().slice(0, 10);
  const counts = topics?.counts ?? { total: 0, covered: 0, todo: 0, weak: 0, left: 0 };
  const weak = topics?.weak ?? [];
  const p = pace(counts.total, counts.left, exam?.days ?? null);
  const tight = p.kind === "tight" || p.kind === "today";
  const crashCurrent = crash != null && exam !== null && crash.examDate === exam.date;
  const pct = coveredPercent(counts.covered, counts.total);

  return (
    <AppShell title={t.title}>
      <div className="page progress-page">
        <div className="page-title">
          <h1>{t.title}</h1>
          <span className="status-chip">{t.beta}</span>
        </div>
        {topics === undefined ? null : counts.total === 0 ? (
          <div className="progress-cols progress-empty">
            <div className="progress-col">
              <ProgressSetup profile={profile} exam={exam} onAdded={onAdded} />
            </div>
            <div className="progress-col">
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
                    <Beam on />
                    {t.review}
                  </Link>
                )}
              </section>
            </div>
          </div>
        ) : (
          <div className="progress-cols">
            <div className="progress-col">
              <section className="panel progress-exam anchor" aria-labelledby="progress-exam">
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
                      <b className="display-num">{exam.days}</b>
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
                    <Link to="/settings#studies" className="pill ghost small">
                      {t.changeExams}
                    </Link>
                  </>
                )}
              </section>
              <section className="panel progress-overview" aria-labelledby="progress-overview">
                <span className="progress-label" id="progress-overview">
                  <Target size={16} aria-hidden="true" /> {t.barLabel}
                </span>
                {counts.total > 0 && (
                  <>
                    <dl className="progress-stats">
                      <div className="tone-ultra">
                        <dt>
                          <CheckCircle2 size={16} aria-hidden="true" /> {t.covered}
                        </dt>
                        <dd className="display-num"><Total n={counts.covered} /></dd>
                      </div>
                      <div className="tone-mist">
                        <dt>
                          <Circle size={16} aria-hidden="true" /> {t.left}
                        </dt>
                        <dd className="display-num"><Total n={counts.left} /></dd>
                      </div>
                      <div className="tone-matcha">
                        <dt>
                          <AlertCircle size={16} aria-hidden="true" /> {t.weak}
                        </dt>
                        <dd className="display-num"><Total n={counts.weak} /></dd>
                      </div>
                    </dl>
                    <div className="progress-bar" role="progressbar" aria-label={t.barLabel} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-valuetext={t.coveredOf(counts.covered, counts.total)}>
                      <span style={{ width: `${pct}%` }} />
                    </div>
                    <p className="soft">{t.coveredOf(counts.covered, counts.total)}</p>
                    {topics !== undefined && <SubjectBars topics={topics.topics} />}
                  </>
                )}
                <p className="lead">{paceText(p)}</p>
                {exam !== null && counts.left > 0 && !crashCurrent && <CrashButton primary={tight} />}
              </section>
              {crash != null && <CrashPlan plan={crash} examDate={exam?.date ?? null} today={today} />}
              {counts.total > 0 && (
                <section className="panel progress-weak" aria-labelledby="progress-weak">
                  <span className="progress-label" id="progress-weak">
                    <AlertCircle size={16} aria-hidden="true" /> {t.weakTitle}
                  </span>
                  {weak.length === 0 ? (
                    <p className="soft">{t.weakNone}</p>
                  ) : (
                    <>
                      <ul className="weak-list">
                        {weak.slice(0, 8).map((w) => (
                          <li key={w}>
                            <span>{w}</span>
                            <span className="weak-actions">
                              <LabPill text={w} from="/progress" />
                              <Link to={practiseLink(w)} className="pill ghost small">
                                {t.practise}
                              </Link>
                            </span>
                          </li>
                        ))}
                      </ul>
                      <Link to={gapsLink(weak)} className="pill small">
                        {t.gaps}
                      </Link>
                    </>
                  )}
                </section>
              )}
            </div>
            <div className="progress-col">
              <section className="panel progress-topics" aria-labelledby="progress-topics">
                <span className="progress-label" id="progress-topics">
                  <ListChecks size={16} aria-hidden="true" /> {t.topicsTitle}
                </span>
                <p className="soft">{t.topicsLine}</p>
                {topics !== undefined && counts.total > 0 && <TopicList topics={topics.topics} />}
                {added !== null && (
                  <p className="ok-note" role="status">
                    {t.added(added)}
                  </p>
                )}
                {topics !== undefined && adding && <AddTopics profile={profile} examLabel={exam?.label ?? null} onAdded={onAdded} />}
                {topics !== undefined && counts.total > 0 && (
                  <button type="button" className="pill ghost small" aria-expanded={adding} onClick={() => (setAdding(!adding), setAdded(null))}>
                    {adding ? (
                      t.cancel
                    ) : (
                      <>
                        <Plus size={16} aria-hidden="true" /> {t.addMore}
                      </>
                    )}
                  </button>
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
                    <Beam on />
                    {t.review}
                  </Link>
                )}
              </section>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
