import { COMFORT_PER_DAY, type TopicStatus } from "../../../convex/study/topicRules";

/**
 * Today on Home (docs/UI_RESCUE_PLAN.md section 3): one daily list built only
 * from data the learner already has. Plain TypeScript, unit tested in
 * tests/unit/today.test.ts.
 *
 * 1. With a crash plan that has a day for today, that day's topics come first.
 *    Ticking the day done uses the same tick as Progress, so both agree.
 * 2. Without one, up to COMFORT_PER_DAY topics: weak first, then to do.
 * 3. Flashcards due are one line at the end, never the headline.
 * The exam countdown sits above the list when an exam date exists; it is not an item.
 */

export type TodayTopic = { kind: "topic"; title: string; weak: boolean; done: boolean };
export type TodayRevise = { kind: "revise"; done: boolean };
export type TodayCards = { kind: "cards"; count: number; notebookId: string | null; done: false };
export type TodayItem = TodayTopic | TodayRevise | TodayCards;

export type Today = {
  exam: { label: string; days: number } | null;
  items: TodayItem[];
  /** The crash plan day behind the topics, when there is one: what Home ticks. */
  planDay: { planId: string; index: number; done: boolean } | null;
  /** The first item not done yet: the next move card shows it. */
  top: TodayItem | null;
  /** Something was on the list and all of it is done. */
  allDone: boolean;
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
  const day = index >= 0 ? input.plan!.days[index] : null;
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
  if (count > 0) items.push({ kind: "cards", count, notebookId: input.due?.notebookId ?? null, done: false });

  const top = items.find((i) => !i.done) ?? null;
  return { exam: input.exam, items, planDay, top, allDone: items.length > 0 && top === null };
}

/** How many things are on today's list: the number on the honey tile. */
export function todayCount(today: Today): number {
  return today.items.length;
}
