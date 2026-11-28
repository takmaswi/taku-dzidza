import { ConvexError, v } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import { mutation, query } from "../_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";
import { profileOf, requireProfile, requireUser } from "../lib/access";
import { accessibilityValidator, answerModeValidator, examDateValidator, studyingForValidator, studyPrefValidator, supportNeedValidator, voiceValidator } from "../schema";
import { inferStudyingFor, MAX_EXAM_DATES, MAX_LABEL, MAX_PREFS, MAX_STUDYING, MAX_SUBJECTS, STUDY_PREFS, type ExamDate, type StudyPref } from "./personal";
import { checkBirth } from "./age";
import { cleanNeeds, defaultVoice, supportSettings, voiceOf } from "./voices";

/** The learner's own profile and settings (SPEC.md 3.10). */

export const NO_ACCESSIBILITY = {
  dyslexia: false,
  largeText: false,
  readAloud: false,
  shortChunks: false,
  highContrast: false,
  reducedMotion: false,
} as const;

/**
 * What the app needs on every screen. profile is null before sign up is
 * finished; the whole result is null when the account no longer exists
 * (deleted on another device), so the app signs out instead of failing.
 */
export const me = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null || (await ctx.db.get(userId)) === null) return null;
    const user = await requireUser(ctx);
    const profile = await profileOf(ctx, user._id);
    // Being deleted (convex/privacy/purge.ts): gone as far as the app is concerned.
    if (profile?.deletingAt !== undefined) return null;
    return { email: user.email ?? "", profile };
  },
});

export const create = mutation({
  args: { displayName: v.string(), birthYear: v.number(), birthMonth: v.number() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    if ((await profileOf(ctx, user._id)) !== null) throw new ConvexError("Your account is already set up.");
    const displayName = args.displayName.trim().replace(/\s+/g, " ").slice(0, 40);
    if (displayName.length < 1) throw new ConvexError("Tell us what to call you.");
    const verdict = checkBirth(args.birthYear, args.birthMonth, new Date());
    if (!verdict.ok) throw new ConvexError(verdict.reason === "too_young" ? "TOO_YOUNG" : "Check your birth month and year.");
    const id = await ctx.db.insert("profiles", {
      userId: user._id,
      displayName,
      birthYear: args.birthYear,
      birthMonth: args.birthMonth,
      voice: defaultVoice(verdict.age),
      styleChosen: false,
      accessibility: { ...NO_ACCESSIBILITY },
      answerMode: "answer",
      language: "en",
      consentState: verdict.minor ? "pending" : "not_needed",
      createdAt: Date.now(),
    });
    return { profileId: id, minor: verdict.minor };
  },
});

export const setVoice = mutation({
  args: { voice: voiceValidator },
  handler: async (ctx, args) => {
    const { profile } = await requireProfile(ctx);
    await ctx.db.patch(profile._id, { voice: args.voice });
  },
});

/**
 * The end of onboarding. The needs ticked are stored as support preferences,
 * and the settings they recommend are switched on once (convex/accounts/voices.ts).
 * Ticking nothing, or skipping, changes no setting.
 */
export const finishOnboarding = mutation({
  args: { support: v.array(supportNeedValidator) },
  handler: async (ctx, args) => {
    const { profile } = await requireProfile(ctx);
    const support = cleanNeeds(args.support);
    const next = supportSettings(support, { accessibility: profile.accessibility, voice: voiceOf(profile) });
    // How they like to study switches on what helps, once: listening turns on read aloud, explanations first shows full working.
    const prefs = profile.studyPrefs ?? [];
    const accessibility = prefs.includes("listen") ? { ...next.accessibility, readAloud: true } : next.accessibility;
    await ctx.db.patch(profile._id, { support, accessibility, voice: next.voice, styleChosen: true, ...(prefs.includes("explain") ? { answerMode: "answer" as const } : {}) });
  },
});

export const PERSONAL_ERRORS = {
  studying: `Keep what you study under ${MAX_STUDYING} characters.`,
  subjects: `Add up to ${MAX_SUBJECTS} subjects, each under ${MAX_LABEL} characters.`,
  dates: `Add up to ${MAX_EXAM_DATES} dates, each with a name and a day.`,
  prefs: `Pick up to ${MAX_PREFS}.`,
} as const;

function cleanList(raw: readonly string[], max: number, message: string): string[] {
  const out: string[] = [];
  for (const item of raw) {
    const s = item.trim().replace(/\s+/g, " ");
    if (s === "") continue;
    if (s.length > MAX_LABEL) throw new ConvexError(message);
    if (!out.some((o) => o.toLowerCase() === s.toLowerCase())) out.push(s);
  }
  if (out.length > max) throw new ConvexError(message);
  return out;
}

export function cleanExamDates(raw: readonly ExamDate[]): ExamDate[] {
  if (raw.length > MAX_EXAM_DATES) throw new ConvexError(PERSONAL_ERRORS.dates);
  return raw
    .map((d) => ({ label: d.label.trim().replace(/\s+/g, " "), date: d.date.trim() }))
    .filter((d) => d.label !== "" || d.date !== "")
    .map((d) => {
      if (d.label.length < 1 || d.label.length > MAX_LABEL || !/^\d{4}-\d{2}-\d{2}$/.test(d.date) || Number.isNaN(Date.parse(d.date))) throw new ConvexError(PERSONAL_ERRORS.dates);
      return d;
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * What they study, their subjects, exam dates and how they like to study:
 * from onboarding (one step at a time) and Settings. Only the fields sent change.
 */
export const setPersonal = mutation({
  args: {
    studying: v.optional(v.string()),
    subjects: v.optional(v.array(v.string())),
    examDates: v.optional(v.array(examDateValidator)),
    studyPrefs: v.optional(v.array(studyPrefValidator)),
  },
  handler: async (ctx, args) => {
    const { profile } = await requireProfile(ctx);
    const patch: Partial<Doc<"profiles">> = {};
    if (args.studying !== undefined) {
      const studying = args.studying.trim().replace(/\s+/g, " ");
      if (studying.length > MAX_STUDYING) throw new ConvexError(PERSONAL_ERRORS.studying);
      patch.studying = studying;
      if (studying !== "") patch.studyingFor = inferStudyingFor(studying);
    }
    if (args.subjects !== undefined) patch.subjects = cleanList(args.subjects, MAX_SUBJECTS, PERSONAL_ERRORS.subjects);
    if (args.examDates !== undefined) patch.examDates = cleanExamDates(args.examDates);
    if (args.studyPrefs !== undefined) {
      const prefs = STUDY_PREFS.filter((p): p is StudyPref => args.studyPrefs!.includes(p));
      if (prefs.length > MAX_PREFS) throw new ConvexError(PERSONAL_ERRORS.prefs);
      patch.studyPrefs = prefs;
    }
    await ctx.db.patch(profile._id, patch);
  },
});

/** Skipping onboarding keeps the age based defaults. */
export const skipOnboarding = mutation({
  args: {},
  handler: async (ctx) => {
    const { profile } = await requireProfile(ctx);
    await ctx.db.patch(profile._id, { styleChosen: true });
  },
});

/** From Settings. A need ticked now switches on its settings, as in onboarding; unticking one switches nothing off. */
export const setSupport = mutation({
  args: { support: v.array(supportNeedValidator) },
  handler: async (ctx, args) => {
    const { profile } = await requireProfile(ctx);
    const support = cleanNeeds(args.support);
    const added = support.filter((n) => !(profile.support ?? []).includes(n));
    const next = supportSettings(added, { accessibility: profile.accessibility, voice: voiceOf(profile) });
    await ctx.db.patch(profile._id, { support, accessibility: next.accessibility, voice: next.voice });
  },
});

export const setStudyingFor = mutation({
  args: { studyingFor: studyingForValidator },
  handler: async (ctx, args) => {
    const { profile } = await requireProfile(ctx);
    await ctx.db.patch(profile._id, { studyingFor: args.studyingFor });
  },
});

export const setAccessibility = mutation({
  args: { accessibility: accessibilityValidator },
  handler: async (ctx, args) => {
    const { profile } = await requireProfile(ctx);
    await ctx.db.patch(profile._id, { accessibility: args.accessibility });
  },
});

export const setAnswerMode = mutation({
  args: { answerMode: answerModeValidator },
  handler: async (ctx, args) => {
    const { profile } = await requireProfile(ctx);
    await ctx.db.patch(profile._id, { answerMode: args.answerMode });
  },
});

export const setDisplayName = mutation({
  args: { displayName: v.string() },
  handler: async (ctx, args) => {
    const { profile } = await requireProfile(ctx);
    const displayName = args.displayName.trim().replace(/\s+/g, " ").slice(0, 40);
    if (displayName.length < 1) throw new ConvexError("Tell us what to call you.");
    await ctx.db.patch(profile._id, { displayName });
  },
});
