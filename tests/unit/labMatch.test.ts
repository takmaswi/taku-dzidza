import { describe, expect, test } from "vitest";
import { labHref, safeFrom } from "../../src/labs/links";
import { labScores, matchLab, normalise } from "../../src/labs/match";
import { LABS } from "../../src/labs/registry";

describe("matchLab: text to one starter lab", () => {
  test.each([
    ["How do I find the turning point of a quadratic?", "graph-explorer"],
    ["What is the gradient of the line through (1, 2) and (3, 6)?", "graph-explorer"],
    ["Explain y = mx + c", "graph-explorer"],
    ["Sketch the parabola y = x² − 4", "graph-explorer"],
    ["Circle theorems revision", "circle-theorems"],
    ["Prove opposite angles of a cyclic quadrilateral add to 180", "circle-theorems"],
    ["Why is the angle in a semicircle 90 degrees?", "circle-theorems"],
    ["Draw a ray diagram for a convex lens", "ray-optics"],
    ["What is the critical angle for glass?", "ray-optics"],
    ["Snell's law and refractive index", "ray-optics"],
    ["A box slides down an inclined plane with friction", "ramp-forces"],
    ["Newton's second law, F = ma", "ramp-forces"],
    ["How do I calculate the titre in a titration?", "acid-base-titration"],
    ["Which indicator, methyl orange or phenolphthalein?", "acid-base-titration"],
    ["Acids and bases", "acid-base-titration"],
    ["Explain osmosis in potato strips", "osmosis-diffusion"],
    ["What is water potential?", "osmosis-diffusion"],
    ["Diffusion across a partially permeable membrane", "osmosis-diffusion"],
    ["Plasmolysis in onion cells", "osmosis-diffusion"],
    ["OSMOSIS", "osmosis-diffusion"],
  ] as const)("%s", (text, slug) => {
    expect(matchLab(text)).toBe(slug);
  });

  test("a concentration gradient is osmosis, not a graph gradient", () => {
    expect(matchLab("Particles move down a concentration gradient")).toBe("osmosis-diffusion");
    expect(labScores("Particles move down a concentration gradient").get("graph-explorer")).toBeUndefined();
  });

  test.each([
    "",
    "   ",
    "Explain photosynthesis",
    "Causes of the First World War",
    "Help me plan my revision for next week",
    "Solve 3x + 5 = 20",
    "Summarise chapter 4 of Things Fall Apart",
    "What is a cell?",
    "Acid rain",
    "Write an essay about light",
    "Forces",
    "Draw a graph",
    "Biology",
  ])("no lab for: %j", (text) => {
    expect(matchLab(text)).toBeNull();
  });

  test("two labs equally likely gives no match", () => {
    expect(matchLab("osmosis and titration")).toBeNull();
  });

  test("every lab in the registry can be reached by its own title", () => {
    for (const lab of LABS) expect(matchLab(lab.title)).toBe(lab.slug);
  });

  test("normalise folds case, accents and marks", () => {
    expect(normalise("Snell’s LAW!")).toBe("snells law");
    expect(normalise("Café y = mx + c")).toBe("cafe y mx c");
  });
});

describe("lab return paths", () => {
  test.each(["/chat/abc123", "/n/xyz", "/progress", "/chat?ask=hello%20there", "/n/1#top"])("accepts internal path %s", (p) => {
    expect(safeFrom(p)).toBe(p);
  });

  test.each([
    null,
    undefined,
    "",
    "chat",
    "//evil.example",
    "/\\evil.example",
    "\\\\evil.example",
    "https://evil.example/",
    "javascript:alert(1)",
    "/chat\n/x",
    "/\t/evil.example",
    `/${"a".repeat(600)}`,
  ])("refuses %j", (p) => {
    expect(safeFrom(p)).toBeNull();
  });

  test("dot segments are resolved and stay inside the app", () => {
    expect(safeFrom("/../../etc")).toBe("/etc");
  });

  test("labHref keeps a safe from and drops an unsafe one", () => {
    expect(labHref("ray-optics", "/chat/abc")).toBe("/labs/ray-optics?from=%2Fchat%2Fabc");
    expect(labHref("ray-optics", "//evil.example")).toBe("/labs/ray-optics");
    expect(labHref("ray-optics")).toBe("/labs/ray-optics");
  });
});
