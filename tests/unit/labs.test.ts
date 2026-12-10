import { describe, expect, test } from "vitest";
import { copy } from "../../src/copy/en";
import {
  angleBetween,
  circleAngle,
  evalLinear,
  evalQuadratic,
  indicatorSwatch,
  osmosisState,
  quadraticRoots,
  quadraticVertex,
  rampKinematics,
  snellRefraction,
  thinLens,
  titrationPH,
  withinTolerance,
} from "../../src/labs/mathModel";
import { LABS, findLab } from "../../src/labs/registry";

describe("virtual lab models", () => {
  test("linear and quadratic evaluations, roots and vertex", () => {
    expect(evalLinear(2, -1, 3)).toBe(5);
    expect(evalQuadratic(1, -4, 3, 2)).toBe(-1);

    const two = quadraticRoots(1, 0, -4);
    expect(two.kind).toBe("two");
    expect(two.roots).toEqual([-2, 2]);

    const one = quadraticRoots(1, -4, 4);
    expect(one.kind).toBe("one");
    expect(one.roots[0]).toBeCloseTo(2, 6);

    const none = quadraticRoots(1, 0, 4);
    expect(none.kind).toBe("none");

    expect(quadraticVertex(1, -4, 3)).toEqual({ x: 2, y: -1 });
  });

  test("circle geometry angles", () => {
    expect(circleAngle(0, 0, 1, 0)).toBeCloseTo(0, 6);
    expect(circleAngle(0, 0, 0, 1)).toBeCloseTo(90, 6);
    // Thales semicircle angle: (-1,0) -> (0,1) -> (1,0) = 90 degrees
    expect(angleBetween([-1, 0], [0, 1], [1, 0])).toBeCloseTo(90, 5);
  });

  test("thin lens and Snell refraction", () => {
    const at2F = thinLens(20, 10, 5);
    expect(at2F.atFocus).toBe(false);
    expect(at2F.real).toBe(true);
    expect(at2F.inverted).toBe(true);
    expect(at2F.imageDistance).toBeCloseTo(20, 5);
    expect(at2F.magnification).toBeCloseTo(-1, 5);

    const insideF = thinLens(6, 10, 5);
    expect(insideF.real).toBe(false);
    expect(insideF.inverted).toBe(false);
    expect(insideF.imageDistance).toBeCloseTo(-15, 5);

    const atF = thinLens(10, 10, 5);
    expect(atF.atFocus).toBe(true);

    const glassToAir = snellRefraction(30, 1.5, 1.0);
    expect(glassToAir.tir).toBe(false);
    expect(glassToAir.criticalDeg).toBeCloseTo(41.81, 1);
    expect(glassToAir.theta2Deg).toBeCloseTo(48.59, 1);

    const tir = snellRefraction(45, 1.5, 1.0);
    expect(tir.tir).toBe(true);
  });

  test("ramp kinematics with friction", () => {
    const stuck = rampKinematics(10, 2, 0.3);
    expect(stuck.moving).toBe(false);
    expect(stuck.accelMs2).toBe(0);

    const ice = rampKinematics(30, 2, 0.05, 9.81);
    expect(ice.moving).toBe(true);
    expect(ice.accelMs2).toBeCloseTo(4.48, 2);

    // Mass cancels out in acceleration
    const heavy = rampKinematics(30, 6, 0.05, 9.81);
    expect(heavy.accelMs2).toBeCloseTo(ice.accelMs2, 6);
  });

  test("acid base titration pH and indicator swatch", () => {
    expect(titrationPH(0, 0.1, 25, 0.1)).toBeCloseTo(1.0, 2);
    expect(titrationPH(25, 0.1, 25, 0.1)).toBeCloseTo(7.0, 2);
    expect(titrationPH(15, 0.06, 25, 0.1)).toBeCloseTo(7.0, 2);
    expect(titrationPH(30, 0.1, 25, 0.1)).toBeGreaterThan(11);
    expect(indicatorSwatch(2, "phenolphthalein").label).toBe("Colourless");
    expect(indicatorSwatch(11, "phenolphthalein").label).toContain("Deep rose");
  });

  test("osmosis states and numeric tolerance", () => {
    expect(osmosisState(0.1, 0.4, 25).cellState).toBe("turgid");
    expect(osmosisState(0.4, 0.4, 25).cellState).toBe("flaccid");
    expect(osmosisState(0.8, 0.4, 25).cellState).toBe("plasmolysed");
    expect(withinTolerance(" 41.8 ", 41.8, 0.2)).toBe(true);
    expect(withinTolerance("", 41.8, 0.2)).toBe(false);
  });
});

describe("virtual lab registry and copy rules", () => {
  test("six starter labs exist across maths, physics, chemistry and biology", () => {
    expect(LABS).toHaveLength(6);
    expect(LABS.map((l) => l.subject)).toEqual(["maths", "maths", "physics", "physics", "chemistry", "biology"]);
    for (const lab of LABS) {
      expect(findLab(lab.slug)?.title).toBe(lab.title);
      expect(lab.challengeCount).toBe(3);
    }
    expect(findLab("unknown")).toBeNull();
  });

  test("no exam board labels appear anywhere in virtual lab copy", () => {
    const raw = JSON.stringify(copy.labs);
    expect(raw).not.toMatch(/\b(ZIMSEC|Cambridge|IGCSE|GCSE|Edexcel|AQA|OCR|WAEC|KCSE|IB|AP Physics)\b/i);
  });
});
