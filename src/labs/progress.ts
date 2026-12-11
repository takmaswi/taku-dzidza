import type { LabSlug } from "./types";

const PROGRESS_KEY = "takudzidza-labs-progress";

export type LabProgressMap = Partial<Record<LabSlug, string[]>>;

export function loadLabProgress(): LabProgressMap {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (raw === null) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed !== null && typeof parsed === "object") {
      return parsed as LabProgressMap;
    }
    return {};
  } catch {
    return {};
  }
}

export function saveLabSolved(slug: LabSlug, solvedIds: string[]): void {
  try {
    const all = loadLabProgress();
    const prev = all[slug] ?? [];
    const merged = Array.from(new Set([...prev, ...solvedIds]));
    all[slug] = merged;
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(all));
  } catch {
    // Ignore when storage is blocked.
  }
}

