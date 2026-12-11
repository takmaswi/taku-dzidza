import { describe, expect, test } from "vitest";
import { subjectBars } from "../../src/pages/progress/subjectStats";

describe("covered by subject", () => {
  test("counts covered topics per subject in the learner's order", () => {
    const topics = [
      { subject: "Biology", status: "covered", order: 3 },
      { subject: "Physics", status: "covered", order: 0 },
      { subject: "Physics", status: "todo", order: 1 },
      { subject: "Physics", status: "covered", order: 2 },
      { subject: "Biology", status: "weak", order: 4 },
    ] as const;
    expect(subjectBars(topics)).toEqual([
      { subject: "Physics", covered: 2, total: 3, percent: 67 },
      { subject: "Biology", covered: 1, total: 2, percent: 50 },
    ]);
  });

  test("a weak topic is not covered, and no topics gives no bars", () => {
    expect(subjectBars([{ subject: "Chemistry", status: "weak", order: 0 }])).toEqual([{ subject: "Chemistry", covered: 0, total: 1, percent: 0 }]);
    expect(subjectBars([])).toEqual([]);
  });
});
