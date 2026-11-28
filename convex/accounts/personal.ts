import type { StudyMode, SupportNeed } from "./voices";

/**
 * What a learner tells Taku at sign up, and how it shapes the first session
 * (DECISIONS.md, 28 November 2026). Plain TypeScript, shared with the browser
 * and unit tested. The browser turns the result into words (copy.personal).
 *
 * Every answer is optional. Nothing here is a diagnosis: support needs are
 * the learner's own preferences (convex/accounts/voices.ts).
 */

export const STUDY_PREFS = ["bursts", "deep", "practice", "explain", "listen"] as const;
export type StudyPref = (typeof STUDY_PREFS)[number];
export type ExamDate = { label: string; date: string };
export type StudyingFor = "olevel" | "alevel" | "university" | "professional" | "learning";

export const MAX_SUBJECTS = 10;
export const MAX_EXAM_DATES = 6;
export const MAX_PREFS = 2;
export const MAX_STUDYING = 80;
export const MAX_LABEL = 60;

/** Suggestions under "What are you studying?". Free text is always allowed. */
export const STUDYING_SUGGESTIONS = ["O Level", "IGCSE", "A Level", "IB Diploma", "University degree", "College diploma", "ACCA", "CIMA", "CFA", "Nursing", "Law", "Something I am curious about"] as const;

/** Subject suggestions by what they study. */
export const SUBJECT_SUGGESTIONS: Record<StudyingFor, readonly string[]> = {
  olevel: ["Maths", "English", "Biology", "Chemistry", "Physics", "Geography", "History", "Accounts", "Commerce"],
  alevel: ["Pure Maths", "Biology", "Chemistry", "Physics", "Economics", "Accounting", "Business Studies", "History"],
  university: ["Statistics", "Economics", "Law of Contract", "Financial Accounting", "Anatomy", "Programming", "Marketing"],
  professional: ["Financial Reporting", "Audit and Assurance", "Taxation", "Performance Management", "Corporate Law"],
  learning: ["Maths", "History", "Coding", "A language", "Business"],
};

/** The broad group a free text answer belongs to, for suggestions and the marketplace's "For your exam". */
export function inferStudyingFor(text: string): StudyingFor {
  const t = text.toLowerCase();
  if (/\b(o\s*level|igcse|gcse|form\s*[1-4]|grade\s*(9|10|11)|kcse|waec|nsc|ieb)\b/.test(t)) return "olevel";
  if (/\b(a\s*level|as\s*level|ib\b|form\s*[56]|lower six|upper six|matric)\b/.test(t)) return "alevel";
  if (/\b(acca|cima|cfa|cpa|icaz|cipm|cips|professional|chartered|bar exam)\b/.test(t)) return "professional";
  if (/\b(university|degree|diploma|college|bachelor|masters|honours|bsc|ba\b|nursing|law|medicine|engineering|module)\b/.test(t)) return "university";
  return "learning";
}

/** Today as YYYY-MM-DD in UTC. */
function dayOf(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

/** Whole days from today to a YYYY-MM-DD date (0 is today). */
export function daysUntil(date: string, now: number): number {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${dayOf(now)}T00:00:00Z`)) / 86_400_000);
}

/** The nearest exam or deadline still to come. */
export function nextExam(dates: readonly ExamDate[] | undefined, now: number): (ExamDate & { days: number }) | null {
  const upcoming = (dates ?? []).map((d) => ({ ...d, days: daysUntil(d.date, now) })).filter((d) => d.days >= 0);
  upcoming.sort((a, b) => a.days - b.days);
  return upcoming[0] ?? null;
}

export type Personal = {
  displayName: string;
  studying?: string;
  subjects?: readonly string[];
  examDates?: readonly ExamDate[];
  studyPrefs?: readonly StudyPref[];
  support?: readonly SupportNeed[];
};

/** Exams this close switch the first session to exam practice. */
export const EXAM_SOON_DAYS = 14;

/**
 * The study mode to start in. Short bursts, or finding focus hard, start in
 * Sprint; an exam within two weeks starts in Exam prep; practice first starts
 * in Test me; everything else in Learn.
 */
export function recommendedMode(p: Pick<Personal, "studyPrefs" | "support" | "examDates">, now = Date.now()): StudyMode {
  const prefs = p.studyPrefs ?? [];
  if ((p.support ?? []).includes("focus") || prefs.includes("bursts")) return "sprint";
  const exam = nextExam(p.examDates, now);
  if (exam !== null && exam.days <= EXAM_SOON_DAYS) return "exam";
  if (prefs.includes("practice")) return "test";
  return "learn";
}

/** Study tool slugs (convex/modes) in the order the notebook shows them. */
export const DEFAULT_TOOL_ORDER = ["summarise", "flashcards", "quiz", "mind-map", "scroll", "study-guide"] as const;

/** The study tools in an order that fits how the learner likes to study. */
export function toolOrder(p: Pick<Personal, "studyPrefs" | "support">): string[] {
  const prefs = p.studyPrefs ?? [];
  const first: string[] = [];
  if (prefs.includes("practice")) first.push("quiz", "flashcards");
  if (prefs.includes("bursts") || (p.support ?? []).includes("focus")) first.push("flashcards", "scroll");
  if (prefs.includes("explain")) first.push("summarise", "study-guide");
  if (prefs.includes("listen")) first.push("summarise");
  if (prefs.includes("deep")) first.push("study-guide", "mind-map");
  return [...new Set([...first, ...DEFAULT_TOOL_ORDER])];
}

export type FirstAction = "sprint" | "quiz" | "explain" | "listen" | "plan" | "notes";

export type FirstSession = {
  mode: StudyMode;
  toolOrder: string[];
  subject: string | null;
  exam: (ExamDate & { days: number }) | null;
  actions: FirstAction[];
  /** True once the learner told Taku anything, so the home page shows the personal opening. */
  personal: boolean;
};

/** What Taku opens with and suggests first. Up to three actions, the most fitting first. */
export function firstSession(p: Personal, now = Date.now()): FirstSession {
  const prefs = p.studyPrefs ?? [];
  const mode = recommendedMode(p, now);
  const exam = nextExam(p.examDates, now);
  const subject = p.subjects?.[0] ?? null;
  const actions: FirstAction[] = [];
  if (mode === "sprint") actions.push("sprint");
  if (exam !== null) actions.push("plan");
  if (prefs.includes("practice") || mode === "exam") actions.push("quiz");
  if (prefs.includes("explain") || prefs.includes("deep")) actions.push("explain");
  if (prefs.includes("listen")) actions.push("listen");
  actions.push("notes", "quiz", "explain");
  const personal = (p.studying ?? "") !== "" || (p.subjects?.length ?? 0) > 0 || (p.examDates?.length ?? 0) > 0 || prefs.length > 0;
  return { mode, toolOrder: toolOrder(p), subject, exam, actions: [...new Set(actions)].slice(0, 3), personal };
}
