/**
 * Model chains and pricing for Takudzidza. Ported from Amayi Learn
 * (convex/ai/models.ts at ec3496e). No I/O beyond process.env, so it is unit
 * testable.
 */

/**
 * "fast" for safety checks, small classifications and Fast questions; "main"
 * for Taku's own work that no learner picks (study tools, reading pages);
 * "smart" and "deep" for questions in Smart and Deep study
 * (convex/plans/config.ts).
 */
export type Tier = "fast" | "main" | "smart" | "deep";
export const TIERS = ["fast", "main", "smart", "deep"] as const;

export const PURPOSES = [
  // Safety checks on learner input and on Taku's output.
  "safety_check",
  // Taku answering in a notebook, and the study tools (summaries, cards, quizzes).
  "taku_answer",
  "taku_tool",
  // Taku in a general chat, from general knowledge.
  "taku_chat",
  // Reading an uploaded source (PDF pages, photos) into text.
  "source_read",
  // Checking Taku's own ideas and marking schemes before a learner sees them.
  "second_opinion",
  // The structured data of an interactive widget.
  "taku_widget",
  // Reading a photographed answer script and marking it against the scheme (Stage 2).
  "script_mark",
] as const;

/**
 * The embedding model for notebook search (DECISIONS.md, Stage 1). Checked on
 * 16 November 2026: the embeddings model list has it at USD 0.02 per million
 * tokens, and the zero data retention endpoint list has it on EMBED_PROVIDER.
 * Override with EMBED_MODEL and EMBED_PROVIDER; a model must return at least
 * EMBEDDING_DIMENSIONS numbers whose prefix is a usable embedding.
 */
export const DEFAULT_EMBED_MODEL = "openai/text-embedding-3-small";
export const DEFAULT_EMBED_PROVIDER = "azure";
export const EMBED_USD_PER_TOKEN = 0.02 / 1_000_000;

export type Purpose = (typeof PURPOSES)[number];

function env(name: string): string | undefined {
  const value = process.env[name];
  return value === undefined || value.trim() === "" ? undefined : value.trim();
}

/**
 * Default chains: the models Amayi Learn checked against the OpenRouter
 * models endpoint (exist, have zero data retention endpoints and support
 * structured outputs). Override with `npx convex env set MODEL_FAST <id>[,<id>]`,
 * MODEL_SMART, MODEL_DEEP or MODEL_MAIN. main falls back to MODEL_FAST.
 */
export const DEFAULT_CHAIN: readonly string[] = ["anthropic/claude-haiku-5.5"];
export const DEFAULT_CHAINS: Record<Tier, readonly string[]> = {
  fast: DEFAULT_CHAIN,
  main: DEFAULT_CHAIN,
  smart: ["anthropic/claude-sonnet-5.5"],
  deep: ["anthropic/claude-opus-5.5"],
};
const TIER_ENV: Record<Tier, readonly string[]> = { fast: ["MODEL_FAST"], main: ["MODEL_MAIN", "MODEL_FAST"], smart: ["MODEL_SMART"], deep: ["MODEL_DEEP"] };

function chainFrom(raw: string | undefined): string[] {
  return [...new Set((raw ?? "").split(",").map((m) => m.trim()).filter((m) => m.length > 0))];
}

/**
 * The chain for a call that carries a photo or a file (Ask Taku attachments,
 * reading sources), when MODEL_VISION is set: for a MODEL_FAST or MODEL_MAIN
 * that reads text only. Unset, the tier's own chain is used; the default
 * models take images and files (models endpoint, input_modalities text,
 * image and file, read 29 November 2026).
 */
export function visionChain(): string[] {
  return chainFrom(env("MODEL_VISION"));
}

export function modelChain(tier: Tier): string[] {
  for (const name of TIER_ENV[tier]) {
    const chain = chainFrom(env(name));
    if (chain.length > 0) return chain;
  }
  return [...DEFAULT_CHAINS[tier]];
}

/**
 * Providers that enforce a strict json_schema (from Amayi Learn, OpenRouter
 * endpoints API, 24 October 2026). require_parameters alone is not enough:
 * some providers list response_format with JSON mode only.
 */
export const STRUCTURED_OUTPUT_PROVIDERS: readonly string[] = ["google-vertex", "anthropic", "azure"];

/**
 * Models that reject temperature, top_p and top_k. Their OpenRouter
 * supported_parameters list none of the three (models endpoint, 12 October
 * 2026). A chain that contains one is sent no sampling parameters at all.
 */
export const NO_SAMPLING_MODELS: readonly string[] = [
  "anthropic/claude-haiku-5.5",
  "anthropic/claude-sonnet-5.5",
  "anthropic/claude-opus-5.5",
  "anthropic/claude-fable-5.1",
  "anthropic/claude-fable-5",
  "anthropic/claude-opus-5",
  "anthropic/claude-sonnet-5",
  "anthropic/claude-opus-4.8",
  "anthropic/claude-opus-4.7",
];

export function acceptsSampling(chain: readonly string[]): boolean {
  return !chain.some((model) => NO_SAMPLING_MODELS.includes(model));
}

/** Model families that need an explicit cache breakpoint (OpenRouter prompt caching docs, 17 Sep 2026). */
export function needsCacheMarker(modelId: string): boolean {
  return modelId.startsWith("qwen/") || modelId.startsWith("anthropic/");
}

export type ModelPrice = {
  /** USD per token, not per million. */
  promptUsdPerToken: number;
  completionUsdPerToken: number;
  cachedPromptUsdPerToken: number;
};

const PER_MILLION = 1_000_000;

export function priceFromPerMillion(promptPerM: number, cachedPerM: number, completionPerM: number): ModelPrice {
  return {
    promptUsdPerToken: promptPerM / PER_MILLION,
    cachedPromptUsdPerToken: cachedPerM / PER_MILLION,
    completionUsdPerToken: completionPerM / PER_MILLION,
  };
}

/**
 * Seed prices, USD per million tokens: input / cached input / output. The
 * daily cron (crons.ts) overwrites these in modelPrices from the models
 * endpoint.
 */
export const SEED_PRICES_PER_MILLION: Record<string, { prompt: number; cached: number; completion: number }> = {
  // Read from the OpenRouter models endpoint on 12 October 2026.
  "anthropic/claude-haiku-5.5": { prompt: 0.1, cached: 0.01, completion: 0.5 },
  // Read from the OpenRouter models endpoint on 28 November 2026, for Smart and Deep study.
  "anthropic/claude-sonnet-5.5": { prompt: 2, cached: 0.1, completion: 10 },
  "anthropic/claude-opus-5.5": { prompt: 4, cached: 0.2, completion: 20 },
};

/**
 * The price assumed for a model with no price row and no cost from the
 * provider, USD per million tokens. Set above the dearest model family on the
 * chain's provider list, on purpose: wrong in the safe direction.
 */
export const UNKNOWN_MODEL_PER_MILLION = { prompt: 15, cached: 15, completion: 75 } as const;

export function seedPrice(model: string): ModelPrice {
  const seed = SEED_PRICES_PER_MILLION[model];
  if (seed === undefined) {
    // An unknown model fails closed (audit S10): priced high, so the caps trip early rather than never.
    return priceFromPerMillion(UNKNOWN_MODEL_PER_MILLION.prompt, UNKNOWN_MODEL_PER_MILLION.cached, UNKNOWN_MODEL_PER_MILLION.completion);
  }
  return priceFromPerMillion(seed.prompt, seed.cached, seed.completion);
}

export type Usage = {
  promptTokens: number;
  cachedTokens: number;
  completionTokens: number;
};

/** Cached prompt tokens are subtracted from the uncached count, not double counted. */
export function costOf(usage: Usage, price: ModelPrice): number {
  const uncachedPrompt = Math.max(usage.promptTokens - usage.cachedTokens, 0);
  return (
    uncachedPrompt * price.promptUsdPerToken +
    usage.cachedTokens * price.cachedPromptUsdPerToken +
    usage.completionTokens * price.completionUsdPerToken
  );
}

export function roundCost(usd: number): number {
  return Math.round(usd * 1e8) / 1e8;
}

export function openRouterAttribution(): { siteUrl: string; appName: string } {
  return {
    siteUrl: env("OPENROUTER_SITE_URL") ?? env("SITE_URL") ?? "http://localhost:5173",
    appName: env("OPENROUTER_APP_NAME") ?? "Takudzidza by Taku",
  };
}

/**
 * Splits server sent events into parsed data lines and the unfinished rest.
 * Comment lines (keep alives) and the final [DONE] are skipped, and so is a
 * line that does not parse.
 */
export function sseEvents(buffer: string): { events: unknown[]; rest: string } {
  const lines = buffer.split("\n");
  const rest = lines.pop() ?? "";
  const events: unknown[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line.startsWith("data:")) continue;
    const data = line.slice(5).trim();
    if (data === "" || data === "[DONE]") continue;
    try {
      events.push(JSON.parse(data));
    } catch {
      // A malformed event is ignored; the reply is judged when it ends.
    }
  }
  return { events, rest };
}
