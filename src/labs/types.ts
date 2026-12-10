export type LabSubject = "maths" | "physics" | "chemistry" | "biology";

export type LabLevel = "secondary" | "primary";

export type LabSlug =
  | "graph-explorer"
  | "circle-theorems"
  | "ray-optics"
  | "ramp-forces"
  | "acid-base-titration"
  | "osmosis-diffusion";

export interface LabMeta {
  slug: LabSlug;
  subject: LabSubject;
  title: string;
  summary: string;
  duration: string;
  challengeCount: number;
}

export interface LabTelemetryItem {
  label: string;
  value: string;
}

export interface LabChallengeOption {
  id: string;
  label: string;
}

export interface LabChallengeConfig {
  id: string;
  prompt: string;
  hint: string;
  explain: string;
  kind: "state" | "number" | "choice";
  unit?: string;
  options?: readonly LabChallengeOption[];
}

export interface LabPredictionConfig {
  question: string;
  options: readonly LabChallengeOption[];
  correctId: string;
  reveal: string;
}

export interface GraphPreset {
  mode?: "linear" | "quadratic";
  m?: number;
  a?: number;
  b?: number;
  c?: number;
}

export interface CirclePreset {
  mode?: "centre" | "semicircle" | "segment" | "cyclic";
}

export interface OpticsPreset {
  mode?: "convex" | "concave" | "block";
  focalLength?: number;
  objectDistance?: number;
  objectHeight?: number;
  incidentAngle?: number;
  refractiveIndex?: number;
}

export interface RampPreset {
  angleDeg?: number;
  massKg?: number;
  mu?: number;
}

export interface TitrationPreset {
  indicator?: "methyl-orange" | "phenolphthalein";
  sample?: "known" | "mystery";
  volAdded?: number;
}

export interface OsmosisPreset {
  outsideConc?: number;
  tempC?: number;
}
