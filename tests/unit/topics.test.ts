import { describe, expect, test } from "vitest";
import { afterAnswer, cleanTitle, coveredPercent, crashSchedule, findExamDate, matchTopic, pace, splitOutline, statusFrom } from "../../convex/study/topicRules";
import { parseDraft, planBlock } from "../../convex/study/topics";
import { parseFocus } from "../../convex/study/crash";
import { extractTest } from "../../convex/chat/testTurns";

describe("covered and weak rules", () => {
  test("a right answer covers a topic", () => {
    expect(afterAnswer({ status: "todo", right: 0, wrong: 0 }, true)).toEqual({ status: "covered", right: 1, wrong: 0 });
  });

  test("one wrong answer is not weak yet, two are", () => {
    const once = afterAnswer({ status: "todo", right: 0, wrong: 0 }, false);
    expect(once.status).toBe("todo");
    expect(afterAnswer(once, false).status).toBe("weak");
  });

  test("weak needs more wrong than right", () => {
    expect(statusFrom("covered", 2, 2)).toBe("covered");
    expect(statusFrom("covered", 2, 3)).toBe("weak");
  });

  test("a weak topic answered back to even goes back to the list, then to covered", () => {
    expect(statusFrom("weak", 2, 2)).toBe("todo");
    expect(statusFrom("weak", 3, 2)).toBe("covered");
  });

  test("a ticked topic stays covered after one slip", () => {
    expect(afterAnswer({ status: "covered", right: 0, wrong: 0 }, false).status).toBe("covered");
  });
});

describe("pace", () => {
  test("no topics, nothing left, no exam", () => {
    expect(pace(0, 0, 10)).toEqual({ kind: "empty" });
    expect(pace(5, 0, 10)).toEqual({ kind: "done" });
    expect(pace(5, 3, null)).toEqual({ kind: "noExam", left: 3 });
  });

  test("exam today", () => {
    expect(pace(5, 3, 0)).toEqual({ kind: "today", left: 3 });
  });

  test("fewer topics than days is one every few days", () => {
    expect(pace(10, 4, 20)).toEqual({ kind: "easy", left: 4, everyDays: 5 });
    expect(pace(10, 10, 15)).toEqual({ kind: "steady", left: 10, perDay: 1 });
  });

  test("up to three a day is steady, more is tight", () => {
    expect(pace(30, 30, 10)).toEqual({ kind: "steady", left: 30, perDay: 3 });
    expect(pace(40, 31, 10)).toEqual({ kind: "tight", left: 31, perDay: 4 });
  });

  test("covered percent", () => {
    expect(coveredPercent(0, 0)).toBe(0);
    expect(coveredPercent(1, 3)).toBe(33);
  });
});

describe("crash plan days", () => {
  test("weak topics first, spread to the day before the exam, last days for revision", () => {
    const days = crashSchedule("2026-12-01", "2026-12-08", ["Ratios"], ["A", "B", "C", "D"]);
    expect(days).toHaveLength(7);
    expect(days[0]).toEqual({ date: "2026-12-01", kind: "learn", topics: ["Ratios"] });
    expect(days.slice(5).every((d) => d.kind === "revise" && d.topics[0] === "Ratios")).toBe(true);
    expect(days.flatMap((d) => (d.kind === "learn" ? d.topics : []))).toEqual(["Ratios", "A", "B", "C", "D"]);
  });

  test("more topics than days share the days out", () => {
    const days = crashSchedule("2026-12-01", "2026-12-03", [], ["A", "B", "C", "D", "E"]);
    expect(days.map((d) => d.topics)).toEqual([
      ["A", "B", "C"],
      ["D", "E"],
    ]);
  });

  test("an exam today is one day of revision", () => {
    expect(crashSchedule("2026-12-01", "2026-12-01", ["X"], [])).toEqual([{ date: "2026-12-01", kind: "revise", topics: ["X"] }]);
  });

  test("Taku's day lines are kept by day number and lose dashes", () => {
    const f = parseFocus(JSON.stringify({ days: [{ day: 1, focus: "Do past-paper questions" }, { day: 9, focus: "x" }] }), 2);
    expect([...f.entries()]).toEqual([[1, "Do past paper questions"]]);
    expect(parseFocus("not json", 2).size).toBe(0);
  });
});

describe("topics from answers and outlines", () => {
  const titles = ["Present value", "Risk and return", "Cost of capital", "Photosynthesis"];

  test("matches the topic whose words appear in the question", () => {
    expect(matchTopic("What is the present value of 100 dollars in two years?", titles)).toBe(0);
    expect(matchTopic("Which raw materials does photosynthesis use?", titles)).toBe(3);
    expect(matchTopic("Name the capital of France", titles)).toBeNull();
  });

  test("splits a pasted outline, dropping bullets, numbers and unit prefixes", () => {
    expect(splitOutline("1. Present value\n- Risk and return\n• Cost of capital.\nUnit 4: Ratios\n1.2 Gearing\nRatios")).toEqual(["Present value", "Risk and return", "Cost of capital", "Ratios", "Gearing"]);
    expect(splitOutline("Algebra; Geometry; Statistics")).toEqual(["Algebra", "Geometry", "Statistics"]);
  });

  test("Taku's titles lose hyphens and dashes", () => {
    expect(cleanTitle("Cost-volume-profit analysis")).toBe("Cost volume profit analysis");
    expect(parseDraft(JSON.stringify({ topics: [{ subject: "", title: "Ethics." }, { subject: "Audit", title: "x" }] }), "CISA")).toEqual([{ subject: "CISA", title: "Ethics" }]);
  });

  test("the Test me block carries the topic", () => {
    const r = extractTest('Right.\n```test\n{"correct": true, "question": "Q?", "answer": "A", "topic": "Present value"}\n```');
    expect(r.turn?.topic).toBe("Present value");
  });

  test("the plan block is short and only there with a plan", () => {
    expect(planBlock(null, false)).toBe("");
    const block = planBlock({ exam: { label: "CISA", days: 14 }, counts: { total: 3, covered: 1, todo: 1, weak: 1, left: 2 }, weak: ["Risk"], titles: ["Risk", "Audit"] }, true);
    expect(block).toContain("Next exam: CISA, in 14 days.");
    expect(block).toContain("Weak topics: Risk.");
    expect(block).toContain("<topics>Risk | Audit</topics>");
  });
});

describe("exam dates from conversation", () => {
  const now = Date.parse("2026-11-30T10:00:00Z");

  test("spots a labelled exam date with no year", () => {
    expect(findExamDate("My CISA exam is on 14 December", now)).toEqual({ label: "CISA", date: "2026-12-14" });
  });

  test("a month already past this year is next year", () => {
    expect(findExamDate("my maths paper is March 3rd", now)).toEqual({ label: "maths", date: "2027-03-03" });
  });

  test("needs an exam word and a date still to come", () => {
    expect(findExamDate("I was born on 14 December", now)).toBeNull();
    expect(findExamDate("my exam was on 2026-11-01", now)).toBeNull();
    expect(findExamDate("The final is 2026-12-20", now)).toEqual({ label: "Final", date: "2026-12-20" });
  });
});
