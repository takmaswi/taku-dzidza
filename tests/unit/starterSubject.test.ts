import { describe, expect, test } from "vitest";
import { copy } from "../../src/copy/en";
import { starterSubject } from "../../src/pages/chat/starterSubject";

describe("starter question subjects", () => {
  test("matches the starters by keyword", () => {
    expect(starterSubject("Explain osmosis simply")).toBe("science");
    expect(starterSubject("How do I factorise x^2 + 5x + 6?")).toBe("maths");
    expect(starterSubject("Give me 5 practice questions on the Great Zimbabwe state")).toBe("history");
    expect(starterSubject("What is the difference between weather and climate?")).toBe("geography");
    expect(starterSubject("Explain IAS 16 in plain words")).toBe("accounting");
    expect(starterSubject("Compare monopoly and perfect competition")).toBe("business");
    expect(starterSubject("When can an offer be withdrawn?")).toBe("law");
    expect(starterSubject("Help me plan a 2,000 word essay")).toBe("writing");
  });

  test("falls back to general", () => {
    expect(starterSubject("Tell me something interesting")).toBe("general");
  });

  test("every starter in the copy gets a subject", () => {
    for (const list of Object.values(copy.home.starters)) for (const q of list) expect(starterSubject(q)).toMatch(/^[a-z]+$/);
  });
});
