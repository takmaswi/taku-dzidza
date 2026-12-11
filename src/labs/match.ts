import type { LabSlug } from "./types";

/**
 * Maps free text (a question, a notebook title, a weak topic) to at most one
 * of the starter labs in registry.ts. Pure keyword scoring, no model call.
 *
 * Strong terms (weight 3) are enough on their own; weak terms (weight 1) need
 * company. Longer phrases are matched first and their words are used up, so
 * "concentration gradient" counts for osmosis and never as a graph "gradient".
 * A tie between two labs gives no match: the pill stays quiet when unsure.
 */

const STRONG = 3;
const WEAK = 1;
const THRESHOLD = 3;

type Terms = Readonly<Record<string, number>>;

const TERMS: Readonly<Record<LabSlug, Terms>> = {
  "graph-explorer": {
    "quadratic": STRONG,
    "quadratics": STRONG,
    "parabola": STRONG,
    "parabolas": STRONG,
    "gradient": STRONG,
    "y intercept": STRONG,
    "x intercept": STRONG,
    "x intercepts": STRONG,
    "turning point": STRONG,
    "turning points": STRONG,
    "completing the square": STRONG,
    "straight line graph": STRONG,
    "straight line graphs": STRONG,
    "linear graph": STRONG,
    "linear graphs": STRONG,
    "y mx c": STRONG,
    "intercept": WEAK,
    "graph": WEAK,
    "graphs": WEAK,
    "slope": WEAK,
    "roots": WEAK,
    "linear": WEAK,
  },
  "circle-theorems": {
    "circle theorem": STRONG,
    "circle theorems": STRONG,
    "cyclic quadrilateral": STRONG,
    "cyclic quadrilaterals": STRONG,
    "cyclic quad": STRONG,
    "angle at the centre": STRONG,
    "angle at the center": STRONG,
    "angle in a semicircle": STRONG,
    "angles in the same segment": STRONG,
    "same segment": STRONG,
    "subtended": STRONG,
    "subtends": STRONG,
    "circumference": WEAK,
    "chord": WEAK,
    "chords": WEAK,
    "semicircle": WEAK,
    "circle": WEAK,
    "circles": WEAK,
    "angle": WEAK,
    "angles": WEAK,
  },
  "ray-optics": {
    "lens": STRONG,
    "lenses": STRONG,
    "focal length": STRONG,
    "refraction": STRONG,
    "refractive index": STRONG,
    "snell": STRONG,
    "snells law": STRONG,
    "ray diagram": STRONG,
    "ray diagrams": STRONG,
    "total internal reflection": STRONG,
    "critical angle": STRONG,
    "glass block": STRONG,
    "optics": STRONG,
    "light ray": WEAK,
    "light rays": WEAK,
    "magnification": WEAK,
    "image": WEAK,
    "light": WEAK,
  },
  "ramp-forces": {
    "inclined plane": STRONG,
    "inclined planes": STRONG,
    "ramp": STRONG,
    "ramps": STRONG,
    "friction": STRONG,
    "frictional": STRONG,
    "coefficient of friction": STRONG,
    "normal reaction": STRONG,
    "normal force": STRONG,
    "resolving forces": STRONG,
    "resultant force": STRONG,
    "newtons second law": STRONG,
    "f ma": STRONG,
    "forces": WEAK,
    "force": WEAK,
    "acceleration": WEAK,
    "slope": WEAK,
    "incline": WEAK,
    "mass": WEAK,
  },
  "acid-base-titration": {
    "titration": STRONG,
    "titrations": STRONG,
    "titre": STRONG,
    "burette": STRONG,
    "pipette": WEAK,
    "phenolphthalein": STRONG,
    "methyl orange": STRONG,
    "neutralisation": STRONG,
    "neutralization": STRONG,
    "end point": STRONG,
    "equivalence point": STRONG,
    "acids and bases": STRONG,
    "acids and alkalis": STRONG,
    "acid base": STRONG,
    "ph": 2,
    "indicator": WEAK,
    "indicators": WEAK,
    "acid": WEAK,
    "acids": WEAK,
    "alkali": WEAK,
    "alkalis": WEAK,
    "base": WEAK,
    "bases": WEAK,
  },
  "osmosis-diffusion": {
    "osmosis": STRONG,
    "diffusion": STRONG,
    "water potential": STRONG,
    "concentration gradient": STRONG,
    "partially permeable": STRONG,
    "semi permeable": STRONG,
    "semipermeable": STRONG,
    "selectively permeable": STRONG,
    "plasmolysis": STRONG,
    "plasmolysed": STRONG,
    "turgid": STRONG,
    "flaccid": STRONG,
    "hypertonic": STRONG,
    "hypotonic": STRONG,
    "isotonic": STRONG,
    "potato strips": WEAK,
    "membrane": WEAK,
    "concentration": WEAK,
    "cell": WEAK,
    "cells": WEAK,
  },
};

/** Every term once, longest first, with the labs it counts for. */
const ORDERED: readonly { term: string; slug: LabSlug; weight: number }[] = (Object.entries(TERMS) as [LabSlug, Terms][])
  .flatMap(([slug, terms]) => Object.entries(terms).map(([term, weight]) => ({ term, slug, weight })))
  .sort((a, b) => b.term.split(" ").length - a.term.split(" ").length || b.term.length - a.term.length);

/** Lower case words only: accents folded, apostrophes dropped, every other mark a space. */
export function normalise(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Each lab's score for the text. Exported for tests. */
export function labScores(text: string): Map<LabSlug, number> {
  const scores = new Map<LabSlug, number>();
  let rest = ` ${normalise(text)} `;
  if (rest.trim() === "") return scores;
  // Terms that share a length are found in the same pass, so a word shared by two labs ("slope") counts for both.
  let i = 0;
  while (i < ORDERED.length) {
    const words = ORDERED[i].term.split(" ").length;
    const used: string[] = [];
    for (; i < ORDERED.length && ORDERED[i].term.split(" ").length === words; i++) {
      const { term, slug, weight } = ORDERED[i];
      const needle = ` ${term} `;
      if (!rest.includes(needle)) continue;
      scores.set(slug, (scores.get(slug) ?? 0) + weight);
      used.push(needle);
    }
    for (const needle of used) rest = rest.split(needle).join("  ");
  }
  return scores;
}

/** The one lab this text is about, or null when none fits or two fit equally well. */
export function matchLab(text: string): LabSlug | null {
  let best: LabSlug | null = null;
  let top = 0;
  let tied = false;
  for (const [slug, score] of labScores(text)) {
    if (score > top) {
      best = slug;
      top = score;
      tied = false;
    } else if (score === top) {
      tied = true;
    }
  }
  return top >= THRESHOLD && !tied ? best : null;
}
