import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Doc } from "../../../convex/_generated/dataModel";
import { nextExam } from "../../../convex/accounts/personal";
import { buildToday, type Today } from "./today";

export type TodayState = {
  today: Today;
  /** Still waiting on the plan, the topics or the cards: the tile shows a dot, not a number. */
  loading: boolean;
  due: { count: number; notebookId: string | null } | undefined;
};

/**
 * Today's list for Home from the learner's crash plan, topics and flashcards
 * (src/pages/home/today.ts). Today is the same calendar day the crash plan
 * and Progress use (src/pages/Progress.tsx).
 */
export function useToday(profile: Doc<"profiles">, now: number): TodayState {
  const plan = useQuery(api.study.crash.latest);
  const topics = useQuery(api.study.topics.list);
  const due = useQuery(api.study.cards.dueCount, { now });
  const exam = nextExam(profile.examDates, now);
  const today = buildToday({
    today: new Date(now).toISOString().slice(0, 10),
    exam: exam === null ? null : { label: exam.label, days: exam.days },
    plan,
    topics: topics?.topics,
    weak: topics?.weak,
    due,
  });
  return { today, loading: plan === undefined || topics === undefined || due === undefined, due };
}
