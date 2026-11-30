import { PLAN_MESSAGES } from "../../convex/plans/config";

/** Plan refusals by their words, and the event that opens the plan sheet (src/plans/PlanPrompt.tsx). No React, so src/access.ts can use it. */

export const PLANS_EVENT = "takudzidza:plans";

function flatten(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (value !== null && typeof value === "object") return Object.values(value).flatMap(flatten);
  return [];
}

// A daily limit is a rest, not a sale: it never opens the sheet.
const { daily_limit: _rest, ...upgradeWorthy } = PLAN_MESSAGES;
void _rest;
const PLAN_TEXTS = new Set(flatten(upgradeWorthy));

/** True when a message from the server is a plan refusal worth showing the plans for. */
export function isPlanText(text: string): boolean {
  return PLAN_TEXTS.has(text.trim());
}

/** Opens the plan sheet, with the reason as its first line. */
export function openPlans(reason?: string) {
  window.dispatchEvent(new CustomEvent(PLANS_EVENT, { detail: reason ?? null }));
}

