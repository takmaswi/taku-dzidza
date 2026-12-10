import { lazy, type ComponentType } from "react";
import { copy } from "../copy/en";
import type { LabMeta, LabSlug } from "./types";

const items = copy.labs.items;

export const LABS: readonly LabMeta[] = [
  {
    slug: "graph-explorer",
    subject: "maths",
    title: items["graph-explorer"].title,
    summary: items["graph-explorer"].summary,
    duration: items["graph-explorer"].duration,
    challengeCount: items["graph-explorer"].challenges.length,
  },
  {
    slug: "circle-theorems",
    subject: "maths",
    title: items["circle-theorems"].title,
    summary: items["circle-theorems"].summary,
    duration: items["circle-theorems"].duration,
    challengeCount: items["circle-theorems"].challenges.length,
  },
  {
    slug: "ray-optics",
    subject: "physics",
    title: items["ray-optics"].title,
    summary: items["ray-optics"].summary,
    duration: items["ray-optics"].duration,
    challengeCount: items["ray-optics"].challenges.length,
  },
  {
    slug: "ramp-forces",
    subject: "physics",
    title: items["ramp-forces"].title,
    summary: items["ramp-forces"].summary,
    duration: items["ramp-forces"].duration,
    challengeCount: items["ramp-forces"].challenges.length,
  },
  {
    slug: "acid-base-titration",
    subject: "chemistry",
    title: items["acid-base-titration"].title,
    summary: items["acid-base-titration"].summary,
    duration: items["acid-base-titration"].duration,
    challengeCount: items["acid-base-titration"].challenges.length,
  },
  {
    slug: "osmosis-diffusion",
    subject: "biology",
    title: items["osmosis-diffusion"].title,
    summary: items["osmosis-diffusion"].summary,
    duration: items["osmosis-diffusion"].duration,
    challengeCount: items["osmosis-diffusion"].challenges.length,
  },
];

export const LAB_COMPONENTS: Record<LabSlug, ComponentType> = {
  "graph-explorer": lazy(() => import("./GraphExplorerLab")),
  "circle-theorems": lazy(() => import("./CircleTheoremsLab")),
  "ray-optics": lazy(() => import("./RayOpticsLab")),
  "ramp-forces": lazy(() => import("./RampForcesLab")),
  "acid-base-titration": lazy(() => import("./TitrationLab")),
  "osmosis-diffusion": lazy(() => import("./OsmosisLab")),
};

export function findLab(slug: string | undefined): LabMeta | null {
  return LABS.find((lab) => lab.slug === slug) ?? null;
}
