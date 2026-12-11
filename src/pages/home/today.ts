import { COMFORT_PER_DAY, type TopicStatus } from "../../../convex/study/topicRules";

/**
 * Today (docs/FIX_ROUND_2.md section 2): one daily list built only from data
 * the learner already has, shown on its own page (src/pages/Today.tsx) and as
 * the next move on Home. Plain TypeScript, unit tested in tests/unit/today.test.ts.
 *
 * 1. With a crash plan that has a day for today, that day's topics. Ticking
 *    the day done uses the same tick as Progress, so both agree.
 * 2. Without one, up to COMFORT_PER_DAY topics: weak first, then to do.
 * 3. Flashcards due are a separate small line at the very end. They are never
 *    an item of the list and never the next move.
 * The exam countdown sits above the list when an exam date exists.
 * With no plan day and no topics at all, the page asks for the exam and topics.
 */

export type TodayTopic = { kind: "topic"; title: string; weak: boolean; done: boolean };
export type TodayRevise = { kind: "revise"; done: boolean };
export type TodayItem = TodayTopic | TodayRevise;

/** What the learner still has to add before Taku can plan their days. */
export type TodaySetup = "exam-and-topics" | "topics";

export type Today = {
  exam: { label: string; days: number } | null;
  items: TodayItem[];
  /** The crash plan day behind the topics, when there is one: what the page ticks. */
  planDay: { planId: string; index: number; done: boolean } | null;
  /** The first item not done yet: the next move on Home shows it. */
  top: TodayItem | null;
  /** Something was on the list and all of it is done. */
  allDone: boolean;
  /** Flashcards due, for the one small line at the end. */
  cards: { count: number; notebookId: string | null } | null;
  /** Nothing to plan from yet: no plan day for today and no topics. Null while loading. */
  setup: TodaySetup | null;
};

export type TodayInput = {
  /** Today as YYYY-MM-DD, the same calendar the crash plan uses. */
  today: string;
  exam: { label: string; days: number } | null;
  plan: { _id: string; days: readonly { date: string; topics: readonly string[]; done: boolean }[] } | null | undefined;
  topics: readonly { title: string; status: TopicStatus; order: number }[] | undefined;
  /** Weak topic titles, weakest first (convex/study/topics.ts, list.weak). */
  weak: readonly string[] | undefined;
  due: { count: number; notebookId: string | null } | undefined;
};

export function buildToday(input: TodayInput): Today {
  const items: TodayItem[] = [];
  const weak = new Set(input.weak ?? []);
  const index = input.plan?.days.findIndex((d) => d.date === input.today) ?? -1;
  const day = index >= 0 && input.plan != null ? input.plan.days[index] : null;
  let planDay: Today["planDay"] = null;

  if (day !== null && input.plan != null) {
    planDay = { planId: input.plan._id, index, done: day.done };
    if (day.topics.length === 0) items.push({ kind: "revise", done: day.done });
    for (const title of day.topics) items.push({ kind: "topic", title, weak: weak.has(title), done: day.done });
  } else {
    const todo = [...(input.topics ?? [])].filter((t) => t.status === "todo").sort((a, b) => a.order - b.order);
    const picks = [...(input.weak ?? []), ...todo.map((t) => t.title).filter((t) => !weak.has(t))].slice(0, COMFORT_PER_DAY);
    for (const title of picks) items.push({ kind: "topic", title, weak: weak.has(title), done: false });
  }

  const count = input.due?.count ?? 0;
  const cards = count > 0 ? { count, notebookId: input.due?.notebookId ?? null } : null;
  const noTopics = input.topics !== undefined && input.topics.length === 0;
  const setup: TodaySetup | null = planDay === null && noTopics ? (input.exam === null ? "exam-and-topics" : "topics") : null;
  const top = items.find((i) => !i.done) ?? null;
  return { exam: input.exam, items, planDay, top, allDone: items.length > 0 && top === null, cards, setup };
}

/** How many things are on today's list: the number on the honey tile. Flashcards are not counted. */
export function todayCount(today: Today): number {
  return today.items.length;
}
