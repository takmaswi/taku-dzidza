import { describe, expect, test } from "vitest";
import { buildToday, todayCount, type TodayInput } from "../../src/pages/home/today";

const TODAY = "2026-12-11";
const topics = [
  { title: "Refraction", status: "covered" as const, order: 1 },
  { title: "Lenses", status: "todo" as const, order: 2 },
  { title: "Forces on a ramp", status: "todo" as const, order: 3 },
  { title: "Circle theorems", status: "weak" as const, order: 4 },
  { title: "Moments", status: "todo" as const, order: 5 },
];
const base: TodayInput = {
  today: TODAY,
  exam: { label: "Physics Paper 2", days: 12 },
  plan: null,
  topics,
  weak: ["Circle theorems"],
  due: { count: 9, notebookId: "nb1" },
};
const plan = {
  _id: "plan1",
  days: [
    { date: "2026-12-10", topics: ["Circle theorems"], done: true },
    { date: TODAY, topics: ["Lenses", "Moments"], done: false },
    { date: "2026-12-12", topics: [], done: false },
  ],
};

describe("Today", () => {
  test("with a crash plan, today's plan topics are the list and flashcards are a separate last line", () => {
    const t = buildToday({ ...base, plan });
    expect(t.items).toEqual([
      { kind: "topic", title: "Lenses", weak: false, done: false },
      { kind: "topic", title: "Moments", weak: false, done: false },
    ]);
    expect(t.cards).toEqual({ count: 9, notebookId: "nb1" });
    expect(t.planDay).toEqual({ planId: "plan1", index: 1, done: false });
    expect(t.top).toEqual({ kind: "topic", title: "Lenses", weak: false, done: false });
    expect(t.setup).toBeNull();
    expect(todayCount(t)).toBe(2);
  });

  test("a plan day with no topics is a revision day", () => {
    const t = buildToday({ ...base, plan, today: "2026-12-12", due: { count: 0, notebookId: null } });
    expect(t.items).toEqual([{ kind: "revise", done: false }]);
  });

  test("a plan with no day for today falls back to the topic list", () => {
    const t = buildToday({ ...base, plan, today: "2027-01-30" });
    expect(t.planDay).toBeNull();
    expect(t.items[0]).toEqual({ kind: "topic", title: "Circle theorems", weak: true, done: false });
  });

  test("with no plan: up to three topics, weak first, then to do in order, never a covered one", () => {
    const t = buildToday(base);
    expect(t.items.filter((i) => i.kind === "topic").map((i) => (i.kind === "topic" ? i.title : ""))).toEqual(["Circle theorems", "Lenses", "Forces on a ramp"]);
    expect(t.items.every((i) => i.kind === "topic")).toBe(true);
    expect(t.cards).toEqual({ count: 9, notebookId: "nb1" });
    expect(t.top).toEqual({ kind: "topic", title: "Circle theorems", weak: true, done: false });
    expect(todayCount(t)).toBe(3);
  });

  test("with no exam the list still builds and the countdown is absent", () => {
    const t = buildToday({ ...base, exam: null });
    expect(t.exam).toBeNull();
    expect(t.items.length).toBe(3);
    expect(t.setup).toBeNull();
  });

  test("an exam but no topics asks for the topics", () => {
    const t = buildToday({ ...base, topics: [], weak: [], due: { count: 0, notebookId: null } });
    expect(t.items).toEqual([]);
    expect(t.top).toBeNull();
    expect(t.allDone).toBe(false);
    expect(t.setup).toBe("topics");
    expect(todayCount(t)).toBe(0);
  });

  test("no exam and no topics asks for both, and flashcards never become the next move", () => {
    const t = buildToday({ ...base, exam: null, topics: [], weak: [] });
    expect(t.setup).toBe("exam-and-topics");
    expect(t.items).toEqual([]);
    expect(t.top).toBeNull();
    expect(t.cards).toEqual({ count: 9, notebookId: "nb1" });
  });

  test("every topic covered and no plan: nothing to do, but no setup either", () => {
    const covered = topics.map((t) => ({ ...t, status: "covered" as const }));
    const t = buildToday({ ...base, topics: covered, weak: [] });
    expect(t.items).toEqual([]);
    expect(t.setup).toBeNull();
  });

  test("still loading counts as nothing yet", () => {
    const t = buildToday({ ...base, topics: undefined, weak: undefined, due: undefined, plan: undefined });
    expect(t.items).toEqual([]);
    expect(t.setup).toBeNull();
    expect(t.cards).toBeNull();
  });

  test("all done: the plan day ticked and no cards due", () => {
    const t = buildToday({ ...base, plan: { ...plan, days: plan.days.map((d) => ({ ...d, done: d.date === TODAY ? true : d.done })) }, due: { count: 0, notebookId: null } });
    expect(t.items.every((i) => i.done)).toBe(true);
    expect(t.planDay?.done).toBe(true);
    expect(t.top).toBeNull();
    expect(t.allDone).toBe(true);
  });

  test("a ticked plan day with cards still due is all done: the cards stay a small line, never the next move", () => {
    const t = buildToday({ ...base, plan: { ...plan, days: plan.days.map((d) => ({ ...d, done: true })) } });
    expect(t.allDone).toBe(true);
    expect(t.top).toBeNull();
    expect(t.cards).toEqual({ count: 9, notebookId: "nb1" });
  });
});
