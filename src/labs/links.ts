import type { LabSlug } from "./types";

const MAX_FROM = 512;
const BASE = "https://takudzidza.invalid";

/**
 * The page a lab should return to, from its ?from= value. Only a path inside
 * this app is accepted: it must start with one slash, hold no backslash or
 * control character, and stay on this origin once parsed. Anything else is null.
 */
export function safeFrom(raw: string | null | undefined): string | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > MAX_FROM) return null;
  if (!raw.startsWith("/") || raw.startsWith("//")) return null;
  // eslint-disable-next-line no-control-regex
  if (/[\\\u0000-\u001f\u007f]/.test(raw)) return null;
  let url: URL;
  try {
    url = new URL(raw, BASE);
  } catch {
    return null;
  }
  if (url.origin !== BASE) return null;
  return `${url.pathname}${url.search}${url.hash}`;
}

/** The address of a lab, remembering where the learner came from when that is a safe internal path. */
export function labHref(slug: LabSlug, from?: string | null): string {
  const back = safeFrom(from);
  return back === null ? `/labs/${slug}` : `/labs/${slug}?from=${encodeURIComponent(back)}`;
}
