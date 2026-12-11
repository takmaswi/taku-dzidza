import { coveredPercent } from "../../../convex/study/topicRules";
import type { TopicView } from "./TopicList";

export interface SubjectBar {
  subject: string;
  covered: number;
  total: number;
  percent: number;
}

/** Topics covered per subject, in the learner's own order. Pure, for tests. */
export function subjectBars(topics: readonly Pick<TopicView, "subject" | "status" | "order">[]): SubjectBar[] {
  const bySubject = new Map<string, { covered: number; total: number }>();
  for (const t of [...topics].sort((a, b) => a.order - b.order)) {
    const row = bySubject.get(t.subject) ?? { covered: 0, total: 0 };
    bySubject.set(t.subject, { covered: row.covered + (t.status === "covered" ? 1 : 0), total: row.total + 1 });
  }
  return [...bySubject.entries()].map(([subject, { covered, total }]) => ({ subject, covered, total, percent: coveredPercent(covered, total) }));
}
