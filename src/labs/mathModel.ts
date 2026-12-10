/**
 * Pure deterministic models for all six O Level Virtual Labs.
 * Zero DOM dependencies so every physical and mathematical law is unit tested.
 */

export interface RootsResult {
  kind: "none" | "one" | "two";
  roots: number[];
}

export function evalLinear(m: number, c: number, x: number): number {
  return m * x + c;
}

export function evalQuadratic(a: number, b: number, c: number, x: number): number {
  return a * x * x + b * x + c;
}

export function quadraticRoots(a: number, b: number, c: number): RootsResult {
  if (Math.abs(a) < 1e-9) {
    if (Math.abs(b) < 1e-9) return { kind: "none", roots: [] };
    return { kind: "one", roots: [-c / b] };
  }
  const disc = b * b - 4 * a * c;
  if (disc < -1e-9) return { kind: "none", roots: [] };
  if (Math.abs(disc) <= 1e-9) return { kind: "one", roots: [-b / (2 * a)] };
  const s = Math.sqrt(disc);
  const r1 = (-b - s) / (2 * a);
  const r2 = (-b + s) / (2 * a);
  return { kind: "two", roots: [Math.min(r1, r2), Math.max(r1, r2)] };
}

export function quadraticVertex(a: number, b: number, c: number): { x: number; y: number } {
  if (Math.abs(a) < 1e-9) return { x: 0, y: c };
  const vx = -b / (2 * a);
  return { x: vx, y: evalQuadratic(a, b, c, vx) };
}

/** Angle in degrees [0, 360) from center to point p. */
export function circleAngle(cx: number, cy: number, px: number, py: number): number {
  const deg = (Math.atan2(py - cy, px - cx) * 180) / Math.PI;
  return (deg + 360) % 360;
}

/** Interior angle in degrees [0, 180] formed at vertex by p1 -> vertex -> p2. */
export function angleBetween(
  p1: readonly [number, number],
  vertex: readonly [number, number],
  p2: readonly [number, number],
): number {
  const ax = p1[0] - vertex[0];
  const ay = p1[1] - vertex[1];
  const bx = p2[0] - vertex[0];
  const by = p2[1] - vertex[1];
  const mag = Math.hypot(ax, ay) * Math.hypot(bx, by);
  if (mag < 1e-9) return 0;
  const cos = Math.max(-1, Math.min(1, (ax * bx + ay * by) / mag));
  return (Math.acos(cos) * 180) / Math.PI;
}

export interface LensResult {
  atFocus: boolean;
  imageDistance: number;
  magnification: number;
  imageHeight: number;
  real: boolean;
  inverted: boolean;
}

/**
 * Thin lens equation with real is positive convention for focal length:
 * f > 0 converging, f < 0 diverging, object distance u > 0.
 * Returns imageDistance v (> 0 real side, < 0 virtual side).
 */
export function thinLens(u: number, f: number, objectHeight: number): LensResult {
  const denom = u - f;
  if (Math.abs(denom) < 1e-4) {
    return {
      atFocus: true,
      imageDistance: Infinity,
      magnification: Infinity,
      imageHeight: Infinity,
      real: true,
      inverted: true,
    };
  }
  const v = (u * f) / denom;
  const m = -v / u;
  return {
    atFocus: false,
    imageDistance: v,
    magnification: m,
    imageHeight: objectHeight * m,
    real: v > 0,
    inverted: m < 0,
  };
}

export interface RefractionResult {
  tir: boolean;
  theta2Deg: number;
  criticalDeg: number | null;
}

/** Snell's law n1 * sin(theta1) = n2 * sin(theta2). Angles in degrees from normal. */
export function snellRefraction(theta1Deg: number, n1: number, n2: number): RefractionResult {
  const rad1 = (Math.abs(theta1Deg) * Math.PI) / 180;
  const criticalDeg = n1 > n2 ? (Math.asin(n2 / n1) * 180) / Math.PI : null;
  const sin2 = (n1 * Math.sin(rad1)) / n2;
  if (sin2 >= 1 - 1e-9) {
    return { tir: true, theta2Deg: 90, criticalDeg };
  }
  return {
    tir: false,
    theta2Deg: (Math.asin(Math.max(-1, Math.min(1, sin2))) * 180) / Math.PI,
    criticalDeg,
  };
}

export interface RampResult {
  weightN: number;
  normalN: number;
  parallelN: number;
  maxFrictionN: number;
  frictionN: number;
  netForceN: number;
  accelMs2: number;
  moving: boolean;
}

/** Exact inclined plane mechanics without simulation jitter. */
export function rampKinematics(angleDeg: number, massKg: number, mu: number, g = 9.81): RampResult {
  const rad = (angleDeg * Math.PI) / 180;
  const weightN = massKg * g;
  const normalN = weightN * Math.cos(rad);
  const parallelN = weightN * Math.sin(rad);
  const maxFrictionN = mu * normalN;
  const moving = parallelN > maxFrictionN + 1e-6;
  const frictionN = moving ? maxFrictionN : parallelN;
  const netForceN = moving ? parallelN - maxFrictionN : 0;
  const accelMs2 = moving ? netForceN / massKg : 0;
  return { weightN, normalN, parallelN, maxFrictionN, frictionN, netForceN, accelMs2, moving };
}

/**
 * Strong monoprotic acid + strong monoprotic base titration pH at 25 C (Kw = 1e-14).
 * Exact charge balance quadratic solution so the equivalence point is crisp and accurate.
 */
export function titrationPH(volBaseMl: number, concAcid: number, volAcidMl: number, concBase: number): number {
  const totalVol = volAcidMl + volBaseMl;
  if (totalVol <= 0) return 7;
  const molesH = concAcid * volAcidMl;
  const molesOH = concBase * volBaseMl;
  const netH = (molesH - molesOH) / totalVol; // positive = excess H+, negative = excess OH-
  const kw = 1e-14;
  // [H+] - Kw/[H+] = netH  =>  [H+] = (netH + sqrt(netH^2 + 4*Kw)) / 2
  const hPlus = 0.5 * (netH + Math.sqrt(netH * netH + 4 * kw));
  const ph = -Math.log10(Math.max(hPlus, 1e-15));
  return Math.max(0, Math.min(14, ph));
}

export type IndicatorKind = "methyl-orange" | "phenolphthalein";

/**
 * Returns warm Takudzidza palette hex tint for flask solution (zero blue/teal).
 * Methyl orange: Msasa red (<3.1) -> Honey amber (3.1 to 4.4) -> Butter yellow (>4.4)
 * Phenolphthalein: Cream/clear (<8.2) -> Warm rose/plum (>10.0)
 */
export function indicatorSwatch(ph: number, kind: IndicatorKind): { fill: string; label: string } {
  if (kind === "methyl-orange") {
    if (ph < 3.2) return { fill: "#b4452f", label: "Red (acidic)" };
    if (ph <= 4.4) return { fill: "#e38b29", label: "Orange (endpoint)" };
    return { fill: "#f2b33d", label: "Yellow (alkaline)" };
  }
  if (ph < 8.2) return { fill: "#f5efe2", label: "Colourless" };
  if (ph <= 9.8) return { fill: "#dca2b5", label: "Pale rose (endpoint)" };
  return { fill: "#9e426b", label: "Deep rose (alkaline)" };
}

export type Tonicity = "hypotonic" | "isotonic" | "hypertonic";
export type PlantCellState = "turgid" | "flaccid" | "plasmolysed";

export interface OsmosisResult {
  tonicity: Tonicity;
  cellState: PlantCellState;
  netDirection: "into_cell" | "balanced" | "out_of_cell";
  /** Normalised relative flow magnitude 0 to 1. */
  rate: number;
}

export function osmosisState(outsideConc: number, insideConc: number, tempC: number): OsmosisResult {
  const diff = outsideConc - insideConc;
  const tempFactor = Math.max(0.4, Math.min(1.8, 0.5 + tempC / 40));
  const rawRate = (Math.abs(diff) / 1.0) * tempFactor;
  const rate = Math.max(0, Math.min(1, rawRate));
  if (Math.abs(diff) <= 0.04) {
    return { tonicity: "isotonic", cellState: "flaccid", netDirection: "balanced", rate: 0 };
  }
  if (diff < 0) {
    return { tonicity: "hypotonic", cellState: "turgid", netDirection: "into_cell", rate };
  }
  return { tonicity: "hypertonic", cellState: "plasmolysed", netDirection: "out_of_cell", rate };
}

/** Deterministic numeric tolerance check for learner answers. */
export function withinTolerance(guessRaw: string, expected: number, tolerance: number): boolean {
  const cleaned = guessRaw.trim().replace(/,/g, "");
  if (cleaned === "") return false;
  const val = Number(cleaned);
  if (!Number.isFinite(val)) return false;
  return Math.abs(val - expected) <= tolerance;
}
