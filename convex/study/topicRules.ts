/**
 * Topic tracking rules for Progress (docs/prompts/progress-page.md). Plain
 * TypeScript, shared with the browser and unit tested: when a topic counts as
 * covered or weak, which topic an answer was about, splitting a pasted course
 * outline, the pace line, the crash plan's days, and spotting an exam date in
 * what the learner tells Ask Taku.
 */

export const TOPIC_STATUSES = ["todo", "covered", "weak"] as const;
export type TopicStatus = (typeof TOPIC_STATUSES)[number];
export const TOPIC_SOURCES = ["draft", "notes", "mine"] as const;
export type TopicSource = (typeof TOPIC_SOURCES)[number];

export const MAX_TOPICS = 300;
export const MAX_TOPIC_CHARS = 100;
export const MAX_SUBJECT_CHARS = 60;
/** Wrong this many times, and more wrong than right, makes a topic weak. */
export const WEAK_MIN_WRONG = 2;

/**
 * The status after the right and wrong counts change. Weak: wrong at least
 * WEAK_MIN_WRONG times and more wrong than right. Covered: more right than
 * wrong. Otherwise the status stays as it was, except a topic that is no
 * longer weak goes back to the list of topics left.
 */
export function statusFrom(status: TopicStatus, right: number, wrong: number): TopicStatus {
  if (wrong >= WEAK_MIN_WRONG && wrong > right) return "weak";
  if (right > wrong) return "covered";
  return status === "weak" ? "todo" : status;
}

export function afterAnswer(t: { status: TopicStatus; right: number; wrong: number }, correct: boolean): { status: TopicStatus; right: number; wrong: number } {
  const right = t.right + (correct ? 1 : 0);
  const wrong = t.wrong + (correct ? 0 : 1);
  return { status: statusFrom(t.status, right, wrong), right, wrong };
}

const STOP = new Set(
  "the and for with from into about what which when where how why that this these those their there your you are was were has have had not but can its also than then them they each such more most other some any all one two three use used using between within without over under after before during per via of to in on at by an as is be or it a".split(" "),
);

function stem(w: string): string {
  if (w.length > 4 && w.endsWith("ies")) return `${w.slice(0, -3)}y`;
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}

/** The words that carry meaning, lower case and roughly singular. */
export function keyWords(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP.has(w))
    .map(stem);
}

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * The topic an answered question was about, without an AI call: the exact
 * title first, then the topic whose key words appear in the text (all of
 * them for a one or two word title, most of them for a longer one). Null when
 * nothing fits well enough; an untagged answer changes no topic.
 */
export function matchTopic(text: string, titles: readonly string[]): number | null {
  const exact = titles.findIndex((t) => norm(t) === norm(text));
  if (exact >= 0) return exact;
  const have = new Set(keyWords(text));
  let best: { i: number; score: number; hits: number } | null = null;
  for (const [i, title] of titles.entries()) {
    const want = [...new Set(keyWords(title))];
    if (want.length === 0) continue;
    const hits = want.filter((w) => have.has(w)).length;
    const score = hits / want.length;
    if (hits === 0 || score < (want.length <= 2 ? 1 : 0.6)) continue;
    if (best === null || score > best.score || (score === best.score && hits > best.hits)) best = { i, score, hits };
  }
  return best?.i ?? null;
}

/** A title the model gave, matched to the learner's list. */
export function findTitle(title: string, titles: readonly string[]): number | null {
  if (title.trim() === "") return null;
  const i = titles.findIndex((t) => norm(t) === norm(title));
  return i >= 0 ? i : matchTopic(title, titles);
}

/** Taku's titles lose hyphens and dashes (the copy rule); the learner's own words are kept as typed. */
export function cleanTitle(raw: string): string {
  return raw
    .replace(/(\w)[-‐-―](\w)/g, "$1 $2")
    .replace(/\s*[-‐-―]+\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_TOPIC_CHARS);
}

/**
 * A typed list or a pasted course outline, one topic per line, with bullets,
 * numbers and "Unit 3:" style prefixes taken off. A single line is split at
 * semicolons, or commas. No AI.
 */
export function splitOutline(text: string): string[] {
  let lines = text.split(/\r?\n/);
  if (lines.filter((l) => l.trim() !== "").length === 1) {
    const one = lines.find((l) => l.trim() !== "") ?? "";
    lines = one.includes(";") ? one.split(";") : one.split(",");
  }
  const out: string[] = [];
  for (const raw of lines) {
    const s = raw
      .replace(/^[\s*•·▪◦‣>#\-‐-―]+/, "")
      .replace(/^(?:unit|topic|chapter|module|section|part|week)\s+[\w.]+\s*[:.)]\s*/i, "")
      .replace(/^\(?(?:\d+(?:\.\d+)*|[a-z]|[ivx]+)[.):]\s+/i, "")
      .replace(/^\d+(?:\.\d+)+\s+/, "")
      .replace(/[\s.;:,]+$/, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, MAX_TOPIC_CHARS);
    if (s.length < 2) continue;
    if (!out.some((o) => norm(o) === norm(s))) out.push(s);
  }
  return out;
}

/** More topics a day than this and the pace line says the plan does not fit. */
export const COMFORT_PER_DAY = 3;

export type Pace =
  | { kind: "empty" }
  | { kind: "noExam"; left: number }
  | { kind: "done" }
  | { kind: "today"; left: number }
  | { kind: "easy"; left: number; everyDays: number }
  | { kind: "steady"; left: number; perDay: number }
  | { kind: "tight"; left: number; perDay: number };

/**
 * How fast the learner needs to go: topics left (to do or weak) over the days
 * before the exam (the exam day itself is not a study day). Null days means
 * no exam date.
 */
export function pace(total: number, left: number, days: number | null): Pace {
  if (total === 0) return { kind: "empty" };
  if (left === 0) return { kind: "done" };
  if (days === null) return { kind: "noExam", left };
  if (days <= 0) return { kind: "today", left };
  const perDay = left / days;
  if (perDay < 1) {
    const everyDays = Math.floor(days / left);
    return everyDays <= 1 ? { kind: "steady", left, perDay: 1 } : { kind: "easy", left, everyDays };
  }
  const whole = Math.ceil(perDay);
  return whole <= COMFORT_PER_DAY ? { kind: "steady", left, perDay: whole } : { kind: "tight", left, perDay: whole };
}

/** Whole percent covered, for the progress bar. */
export function coveredPercent(covered: number, total: number): number {
  return total === 0 ? 0 : Math.round((covered / total) * 100);
}

export const MAX_PLAN_DAYS = 60;
export type PlanDayKind = "learn" | "revise";
export type PlanDay = { date: string; kind: PlanDayKind; topics: string[] };

function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/**
 * The days of a crash plan from today to the day before the exam, at most
 * MAX_PLAN_DAYS: weak topics first, then the topics left, shared out evenly,
 * with the last one or two days kept for going over the weak topics again.
 * An exam today gets one day of revision.
 */
export function crashSchedule(today: string, examDate: string, weak: readonly string[], todo: readonly string[]): PlanDay[] {
  const days = Math.min(MAX_PLAN_DAYS, daysBetween(today, examDate));
  const again = (weak.length > 0 ? weak : todo).slice(0, 5);
  if (days <= 0) return [{ date: today, kind: "revise", topics: [...again] }];
  const reviseDays = days >= 7 ? 2 : days >= 4 ? 1 : 0;
  const studyDays = days - reviseDays;
  const queue = [...weak, ...todo];
  const per = queue.length === 0 ? 0 : Math.ceil(queue.length / studyDays);
  const out: PlanDay[] = [];
  for (let i = 0; i < studyDays; i++) {
    const topics = queue.slice(i * per, (i + 1) * per);
    out.push(topics.length > 0 ? { date: addDays(today, i), kind: "learn", topics } : { date: addDays(today, i), kind: "revise", topics: [...again] });
  }
  for (let i = studyDays; i < days; i++) out.push({ date: addDays(today, i), kind: "revise", topics: [...again] });
  return out;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH = "(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)\\.?";
const EXAM_WORD = /\b(exams?|papers?|tests?|finals?|assessments?|deadline|sitting)\b/i;
const LABEL_WORDS = "exam|exams|paper|test|final|finals|assessment|sitting";

function monthIndex(name: string): number {
  return MONTHS.indexOf(name.toLowerCase().slice(0, 3));
}

function iso(y: number, m: number, d: number): string | null {
  const date = new Date(Date.UTC(y, m, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

function dateIn(text: string, todayIso: string): string | null {
  const year = Number(todayIso.slice(0, 4));
  const withYear = (y: number | null, m: number, d: number): string | null => {
    if (y !== null) return iso(y, m, d);
    const thisYear = iso(year, m, d);
    return thisYear !== null && thisYear >= todayIso ? thisYear : iso(year + 1, m, d);
  };
  const isoMatch = text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (isoMatch !== null) return iso(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
  const slash = text.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);
  if (slash !== null) return iso(Number(slash[3]), Number(slash[2]) - 1, Number(slash[1]));
  const dayFirst = text.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}(?:,?\\s+(\\d{4}))?\\b`, "i"));
  if (dayFirst !== null) return withYear(dayFirst[3] === undefined ? null : Number(dayFirst[3]), monthIndex(dayFirst[2]), Number(dayFirst[1]));
  const monthFirst = text.match(new RegExp(`\\b${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`, "i"));
  if (monthFirst !== null) return withYear(monthFirst[3] === undefined ? null : Number(monthFirst[3]), monthIndex(monthFirst[1]), Number(monthFirst[2]));
  return null;
}

function labelIn(text: string): string {
  const named = text.match(new RegExp(`\\b(?:my|the|our)\\s+((?:[\\w&+]+\\s+){0,4}?)(${LABEL_WORDS})\\b`, "i"));
  const label = named?.[1]?.trim() ?? "";
  if (label !== "" && !/^(next|final|last|first|big)$/i.test(label)) return label.slice(0, 60);
  const word = (named?.[2] ?? text.match(new RegExp(`\\b(${LABEL_WORDS})\\b`, "i"))?.[1] ?? "exam").toLowerCase();
  return word.charAt(0).toUpperCase() + word.slice(1);
}

/**
 * An exam date the learner mentions ("my CISA exam is on 14 December"), for
 * the Add to Progress button under Taku's answer. Only a date still to come,
 * within two years, next to an exam word. Nothing is saved without a tap.
 */
export function findExamDate(text: string, now: number): { label: string; date: string } | null {
  if (!EXAM_WORD.test(text)) return null;
  const todayIso = new Date(now).toISOString().slice(0, 10);
  const date = dateIn(text, todayIso);
  if (date === null || date < todayIso || daysBetween(todayIso, date) > 730) return null;
  return { label: labelIn(text), date };
}
