/**
 * Environment readers. Every operational number has a conservative default so
 * an unset variable never means unlimited. Ported from Takubasa
 * (convex/lib/env.ts at cca941e), keeping what Amayi Learn reads.
 */

export function envString(name: string): string | undefined {
  const value = process.env[name];
  return value === undefined || value.trim() === "" ? undefined : value.trim();
}

export function envNumber(name: string, fallback: number): number {
  const raw = envString(name);
  if (raw === undefined) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

export type AiMode = "live" | "mock";

export function aiMode(): AiMode {
  return envString("AI_MODE") === "mock" ? "mock" : "live";
}

export function adminEmails(): string[] {
  return (envString("ADMIN_EMAILS") ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e.length > 0);
}

/**
 * Search by meaning (convex/ai/embeddings.ts). Off unless EMBEDDINGS_MODE is
 * "on": production turns it on only after a capped live check of the route
 * (DECISIONS.md, Stage 1). Off means keyword search only and no embedding calls.
 */
export function embeddingsOn(): boolean {
  return envString("EMBEDDINGS_MODE") === "on";
}

/** Plans and their limits (convex/plans). Off unless PLANS_MODE is "on": off means the daily spending caps alone. */
export function plansOn(): boolean {
  return envString("PLANS_MODE") === "on";
}

/** The demo checkout, where choosing a plan takes no money. Off unless DEMO_CHECKOUT is "on", so testers get plans through access codes. */
export function demoCheckoutOn(): boolean {
  return envString("DEMO_CHECKOUT") === "on";
}

/** The licensed book shelf (Stage 4). Off unless BOOKS_MODE is "on". */
export function booksModeOn(): boolean {
  return envString("BOOKS_MODE") === "on";
}

/** Google sign in shows only when both of its settings exist. */
export function googleConfigured(): boolean {
  return envString("AUTH_GOOGLE_ID") !== undefined && envString("AUTH_GOOGLE_SECRET") !== undefined;
}
