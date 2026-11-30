import { authTables } from "@convex-dev/auth/server";
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

/**
 * Takudzidza data (SPEC.md section 5). Phase 1 holds accounts, learner
 * profiles, guardian consent for under 18s and model prices. Phase 2 adds
 * notebooks, their sources (pages and search chunks) and each notebook's chat. Retention limits are in convex/privacy/retention.ts.
 */

/** The study styles before 21 November 2026. Kept optional on profiles until every row has a voice (convex/accounts/migrations.ts), then removed. */
export const studyStyleValidator = v.union(v.literal("locked_in"), v.literal("cook"), v.literal("calm"));
export const voiceValidator = v.union(v.literal("gentle"), v.literal("direct"), v.literal("upbeat"));
export const studyModeValidator = v.union(v.literal("learn"), v.literal("test"), v.literal("sprint"), v.literal("exam"));
export const supportNeedValidator = v.union(v.literal("focus"), v.literal("reading"), v.literal("anxious"), v.literal("english"), v.literal("clearer"));
export const studyingForValidator = v.union(v.literal("olevel"), v.literal("alevel"), v.literal("university"), v.literal("professional"), v.literal("learning"));
export const answerModeValidator = v.union(v.literal("answer"), v.literal("guide"));
/** How a learner likes to study, from onboarding (convex/accounts/personal.ts). */
export const studyPrefValidator = v.union(v.literal("bursts"), v.literal("deep"), v.literal("practice"), v.literal("explain"), v.literal("listen"));
export const examDateValidator = v.object({ label: v.string(), date: v.string() });
export const consentStateValidator = v.union(v.literal("not_needed"), v.literal("pending"), v.literal("given"), v.literal("withdrawn"));
export const accessibilityValidator = v.object({
  dyslexia: v.boolean(),
  largeText: v.boolean(),
  readAloud: v.boolean(),
  shortChunks: v.boolean(),
  highContrast: v.boolean(),
  reducedMotion: v.boolean(),
});

export const deletionReasonValidator = v.union(v.literal("self"), v.literal("owner"), v.literal("no_consent"), v.literal("withdrawn"), v.literal("guardian"), v.literal("unverified"));
/** Dimensions of a chunk's embedding (convex/ai/embeddings.ts). */
export const EMBEDDING_DIMENSIONS = 512;
/** A part of a source a study tool can be made from: a chapter found in the text, or a block of pages. */
/** "allowed" or "blocked" by the under 18 check (convex/safety/minorCheck.ts). */
export const minorCheckValidator = v.union(v.literal("allowed"), v.literal("blocked"));
export const sectionValidator = v.object({ title: v.string(), fromPage: v.number(), toPage: v.number() });
/** The pages a study tool was made from, shown on the tool. */
export const coverageValidator = v.array(v.object({ sourceId: v.string(), title: v.string(), fromPage: v.number(), toPage: v.number() }));

export const sourceModeValidator = v.union(v.literal("only_mine"), v.literal("mine_plus"));
export const sourceKindValidator = v.union(v.literal("pdf"), v.literal("docx"), v.literal("pptx"), v.literal("image"), v.literal("text"), v.literal("link"));
/** A file attached to a question in Ask Taku (convex/chat/attachments.ts). */
export const attachKindValidator = v.union(v.literal("pdf"), v.literal("docx"), v.literal("pptx"), v.literal("image"));
export const originValidator = v.union(
  v.object({ kind: v.literal("source"), sourceId: v.string(), page: v.number(), quote: v.string() }),
  v.object({ kind: v.literal("added"), unchecked: v.optional(v.boolean()) }),
);
/** An interactive widget attached to an answer or stored as a study tool (convex/widgets). */
export const widgetValidator = v.object({ slug: v.string(), data: v.any() });
/** Roles an adult account can add (Stage 2). Every account is a learner. */
export const roleValidator = v.union(v.literal("teacher"), v.literal("guardian"));
/** Kinds of organisation. Exam boards are not organisations: they stay part of what a learner studies for and a syllabus id. */
export const orgTypeValidator = v.union(v.literal("secondary_school"), v.literal("university"), v.literal("college"), v.literal("training_provider"), v.literal("company"), v.literal("other"));
export const orgRoleValidator = v.union(v.literal("learner"), v.literal("teacher"), v.literal("admin"), v.literal("guardian"));
/** A Test me turn on Taku's reply: the question it asked (the answer is never sent to the browser) and the mark for the learner's last answer. */
/** topic: the learner's topic (studyTopics title) the question is about, so its mark counts on Progress. */
export const testTurnValidator = v.object({ question: v.string(), answer: v.string(), origin: v.optional(originValidator), correct: v.optional(v.boolean()), topic: v.optional(v.string()) });
export const topicStatusValidator = v.union(v.literal("todo"), v.literal("covered"), v.literal("weak"));
export const topicSourceValidator = v.union(v.literal("draft"), v.literal("notes"), v.literal("mine"));
export const perQuestionValidator = v.array(v.object({ number: v.number(), got: v.number(), marks: v.number() }));

export default defineSchema({
  ...authTables,

  /** One per signed in learner. Birth month and year decide consent (convex/accounts/age.ts). */
  profiles: defineTable({
    userId: v.id("users"),
    displayName: v.string(),
    birthYear: v.number(),
    birthMonth: v.number(),
    /** Legacy (see studyStyleValidator). New profiles have voice instead. */
    studyStyle: v.optional(studyStyleValidator),
    /** How Taku talks: gentle, direct or upbeat (convex/accounts/voices.ts). Unset on profiles from before the migration. */
    voice: v.optional(voiceValidator),
    /** What the learner said gets in the way when they study. Preferences, never a diagnosis; never sent to analytics. */
    support: v.optional(v.array(supportNeedValidator)),
    /** True once the learner finished or skipped onboarding (the name is from the old style quiz). */
    styleChosen: v.boolean(),
    accessibility: accessibilityValidator,
    answerMode: answerModeValidator,
    language: v.union(v.literal("en"), v.literal("sn")),
    /** From onboarding; tunes the starters on the home page. Set from `studying` when the learner types their own answer. */
    studyingFor: v.optional(studyingForValidator),
    /** What they are studying, in their words or a suggestion: "A Level", "BCom Accounting". Shapes the first session (convex/accounts/personal.ts). */
    studying: v.optional(v.string()),
    /** Subjects or papers. */
    subjects: v.optional(v.array(v.string())),
    /** Exams and deadlines, YYYY-MM-DD. */
    examDates: v.optional(v.array(examDateValidator)),
    /** How they like to study: up to two. */
    studyPrefs: v.optional(v.array(studyPrefValidator)),
    consentState: consentStateValidator,
    /** Adults only: said yes to counting which features are used, with no content (convex/analytics.ts). */
    analyticsConsent: v.optional(v.boolean()),
    /** When the guardian withdrew consent; the data goes WITHDRAWN_DAYS later (convex/privacy/retention.ts). */
    consentWithdrawnAt: v.optional(v.number()),
    /** Bytes of uploaded files this account holds (convex/notebooks/uploads.ts). */
    storageBytes: v.optional(v.number()),
    /** Set when deletion starts: the account is hidden and signed out, then emptied in batches (convex/privacy/purge.ts). */
    deletingAt: v.optional(v.number()),
    deletionReason: v.optional(deletionReasonValidator),
    /** Teacher, guardian (convex/classes). Adults only. Roles in an organisation are on memberships. */
    roles: v.optional(v.array(roleValidator)),
    createdAt: v.number(),
  }).index("by_user", ["userId"]).index("by_consent_state", ["consentState", "createdAt"]).index("by_deleting", ["deletingAt"]),

  /** A link a learner under 18 sends to a guardian. Only the token's SHA 256 hash is stored. */
  consentRequests: defineTable({
    profileId: v.id("profiles"),
    tokenHash: v.string(),
    createdAt: v.number(),
    expiresAt: v.number(),
  }).index("by_token", ["tokenHash"]).index("by_profile", ["profileId"]).index("by_expiry", ["expiresAt"]),

  /** A guardian's written consent (Cyber and Data Protection Act; SPEC.md 3.8). */
  consents: defineTable({
    profileId: v.id("profiles"),
    requestId: v.id("consentRequests"),
    guardianName: v.string(),
    relationship: v.string(),
    guardianContact: v.string(),
    consentTextVersion: v.string(),
    givenAt: v.number(),
    /** When the guardian typed the code sent to guardianContact. Older consents predate the code. */
    phoneVerifiedAt: v.optional(v.number()),
    /** Set when the guardian gave consent signed in to their own adult account; that account may then approve classes (convex/classes). */
    guardianProfileId: v.optional(v.id("profiles")),
    withdrawnAt: v.optional(v.number()),
  }).index("by_profile", ["profileId"]).index("by_request", ["requestId"]),

  /** One code sent to a guardian's phone. Kept 24 hours to count sends per day, then swept. Only the code's hash is stored. */
  consentCodes: defineTable({
    requestId: v.id("consentRequests"),
    profileId: v.id("profiles"),
    phone: v.string(),
    codeHash: v.string(),
    attempts: v.number(),
    createdAt: v.number(),
    expiresAt: v.number(),
  })
    .index("by_request", ["requestId", "createdAt"])
    .index("by_profile", ["profileId", "createdAt"])
    .index("by_phone", ["phone", "createdAt"])
    .index("by_created", ["createdAt"]),

  /** A learner's notebook (SPEC.md 3.2). */
  notebooks: defineTable({
    /** The learner who owns it. Unset only for a course pack's copy, which belongs to its organisation. */
    profileId: v.optional(v.id("profiles")),
    /** A course pack's copy of its sources and tools, owned by the organisation and no account (convex/packs/publish.ts). */
    organisationId: v.optional(v.id("organisations")),
    title: v.string(),
    sourceMode: sourceModeValidator,
    createdAt: v.number(),
    updatedAt: v.number(),
    /** Set when deletion starts: hidden at once, emptied in batches. */
    deletingAt: v.optional(v.number()),
    /** The one notebook that holds review cards from Test me in Ask Taku chats. */
    testReview: v.optional(v.boolean()),
    /** A learner's copy of a course pack: the pack's sources and tools are read from the pack, never copied (convex/packs). */
    packId: v.optional(v.id("coursePacks")),
    /** The pack or listing version this copy's review cards were last brought up to. */
    packVersion: v.optional(v.number()),
    /** A buyer's copy of a marketplace listing, read from the listing like a course pack while the purchase or rental lasts (convex/market). */
    listingId: v.optional(v.id("listings")),
    /** The notebook Ask Taku makes for notes attached in a chat (convex/chat/attachments.ts). One per learner. */
    quickNotes: v.optional(v.boolean()),
  })
    .index("by_profile", ["profileId", "updatedAt"])
    .index("by_pack", ["packId", "profileId"])
    .index("by_listing", ["listingId", "profileId"])
    .index("by_organisation", ["organisationId"]),

  sources: defineTable({
    notebookId: v.id("notebooks"),
    /** Who added it. Unset in a course pack's copy, which no account owns. */
    profileId: v.optional(v.id("profiles")),
    kind: sourceKindValidator,
    title: v.string(),
    /** Uploaded file, kept while the source exists so the learner can open the original. */
    storageId: v.optional(v.id("_storage")),
    url: v.optional(v.string()),
    status: v.union(v.literal("reading"), v.literal("ready"), v.literal("failed")),
    error: v.optional(v.string()),
    pageCount: v.number(),
    createdAt: v.number(),
    deletingAt: v.optional(v.number()),
    /** Chapters found in the text, or blocks of pages, for choosing what a tool covers. */
    sections: v.optional(v.array(sectionValidator)),
    /** When every chunk got its embedding. Unset means keyword search only for this source. */
    embeddedAt: v.optional(v.number()),
    /** Pages from a published book the owner does not hold the rights to share. Never shown to a class. */
    thirdParty: v.optional(v.boolean()),
    /** In a course pack's copy: the teacher's source it was copied from. */
    copiedFrom: v.optional(v.id("sources")),
    /** The check for under 18s, run once before the source reaches a pack or a class. Unset until checked; cleared when the source is read again. */
    minorCheck: v.optional(minorCheckValidator),
  }).index("by_notebook", ["notebookId", "createdAt"]).index("by_storage", ["storageId"]),

  /**
   * One upload a learner asked for. The file's storage id is bound to the
   * learner when the source is added; an upload nobody claims within the hour
   * is swept with its file (convex/notebooks/uploads.ts).
   */
  uploads: defineTable({
    profileId: v.id("profiles"),
    storageId: v.optional(v.id("_storage")),
    bytes: v.optional(v.number()),
    createdAt: v.number(),
    claimedAt: v.optional(v.number()),
  }).index("by_profile", ["profileId", "createdAt"]).index("by_storage", ["storageId"]).index("by_created", ["createdAt"]),

  /** The text of one page of a source. Citations point here. */
  pages: defineTable({
    sourceId: v.id("sources"),
    notebookId: v.id("notebooks"),
    page: v.number(),
    text: v.string(),
  }).index("by_source_page", ["sourceId", "page"]).index("by_notebook", ["notebookId"]),

  /** Overlapping pieces of pages, searched to find what a question needs. */
  chunks: defineTable({
    sourceId: v.id("sources"),
    notebookId: v.id("notebooks"),
    page: v.number(),
    text: v.string(),
    embedding: v.optional(v.array(v.float64())),
  })
    .index("by_source", ["sourceId"])
    .index("by_notebook", ["notebookId"])
    .searchIndex("search_text", { searchField: "text", filterFields: ["notebookId"] })
    .vectorIndex("by_embedding", { vectorField: "embedding", dimensions: EMBEDDING_DIMENSIONS, filterFields: ["notebookId"] }),

  /** The notebook's chat. It belongs to the learner and is deleted with the notebook. */
  messages: defineTable({
    notebookId: v.id("notebooks"),
    role: v.union(v.literal("learner"), v.literal("taku")),
    kind: v.union(v.literal("question"), v.literal("answer"), v.literal("help"), v.literal("redirect"), v.literal("error")),
    text: v.string(),
    parts: v.optional(v.array(v.object({ text: v.string(), origin: originValidator }))),
    note: v.optional(v.string()),
    sourceMode: v.optional(sourceModeValidator),
    answerMode: v.optional(answerModeValidator),
    /** Set while Taku is still working on this answer; what the learner sees meanwhile. */
    stage: v.optional(v.union(v.literal("reading"), v.literal("writing"), v.literal("checking"))),
    widget: v.optional(widgetValidator),
    studyMode: v.optional(studyModeValidator),
    test: v.optional(testTurnValidator),
    createdAt: v.number(),
  }).index("by_notebook", ["notebookId", "createdAt"]),

  /** A general chat with Taku, not tied to a notebook. It belongs to the learner. */
  chats: defineTable({
    profileId: v.id("profiles"),
    title: v.string(),
    /** Up to 5 of the learner's notebooks Taku answers from in this chat, with citations. Unset or empty: general knowledge. */
    notebookIds: v.optional(v.array(v.id("notebooks"))),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_profile", ["profileId", "updatedAt"]),
  chatMessages: defineTable({
    chatId: v.id("chats"),
    role: v.union(v.literal("learner"), v.literal("taku")),
    kind: v.union(v.literal("question"), v.literal("answer"), v.literal("help"), v.literal("redirect"), v.literal("error")),
    text: v.string(),
    /** True while the reply is still arriving. */
    streaming: v.optional(v.boolean()),
    /** The learner pressed Stop: the reply keeps what had arrived and nothing more is written to it. */
    stopped: v.optional(v.boolean()),
    widget: v.optional(widgetValidator),
    studyMode: v.optional(studyModeValidator),
    test: v.optional(testTurnValidator),
    /** An answer from the chat's notebooks: each part cited to a page, as in a notebook. */
    parts: v.optional(v.array(v.object({ text: v.string(), origin: originValidator }))),
    note: v.optional(v.string()),
    /** Photos and files sent with a learner's question (chatAttachments). */
    attachments: v.optional(v.array(v.id("chatAttachments"))),
    createdAt: v.number(),
  }).index("by_chat", ["chatId", "createdAt"]),

  /**
   * A photo or file attached to a question in Ask Taku (convex/chat/attachments.ts).
   * Held by its upload ticket like a notebook file until it is sent. A one page
   * attachment stays with the chat and goes when the chat does; notes go into
   * the Quick notes notebook as a source (sourceId), which then holds the file.
   */
  chatAttachments: defineTable({
    profileId: v.id("profiles"),
    uploadId: v.id("uploads"),
    storageId: v.id("_storage"),
    kind: attachKindValidator,
    name: v.string(),
    bytes: v.number(),
    pages: v.optional(v.number()),
    chatId: v.optional(v.id("chats")),
    messageId: v.optional(v.id("chatMessages")),
    sourceId: v.optional(v.id("sources")),
    notebookId: v.optional(v.id("notebooks")),
    createdAt: v.number(),
  })
    .index("by_profile", ["profileId", "createdAt"])
    .index("by_chat", ["chatId"])
    .index("by_storage", ["storageId"])
    .index("by_created", ["createdAt"]),

  /** A study tool Taku made from a notebook (SPEC.md 3.3). content is checked by convex/study/shapes.ts before it is stored. */
  outputs: defineTable({
    notebookId: v.id("notebooks"),
    /** Who made it. Unset for a course pack's tools, which belong to the organisation. */
    profileId: v.optional(v.id("profiles")),
    mode: v.string(),
    kind: v.union(v.literal("summary"), v.literal("cards"), v.literal("quiz"), v.literal("mindmap"), v.literal("scroll"), v.literal("widget")),
    title: v.string(),
    content: v.any(),
    sourceMode: sourceModeValidator,
    note: v.optional(v.string()),
    coverage: v.optional(coverageValidator),
    createdAt: v.number(),
    /** The check for under 18s, run once before the tool reaches a pack or a class. */
    minorCheck: v.optional(minorCheckValidator),
  }).index("by_notebook", ["notebookId", "createdAt"]),

  /** One flashcard with its spaced repetition state (ts-fsrs). */
  cards: defineTable({
    notebookId: v.id("notebooks"),
    outputId: v.id("outputs"),
    /** Whose review schedule this is. Unset for the cards of a course pack's own flashcards, which only seed learners' cards. */
    profileId: v.optional(v.id("profiles")),
    front: v.string(),
    back: v.string(),
    origin: originValidator,
    due: v.number(),
    stability: v.number(),
    difficulty: v.number(),
    elapsedDays: v.number(),
    scheduledDays: v.number(),
    learningSteps: v.number(),
    reps: v.number(),
    lapses: v.number(),
    state: v.number(),
    lastReview: v.optional(v.number()),
  })
    .index("by_output", ["outputId"])
    .index("by_notebook_due", ["notebookId", "due"])
    .index("by_profile_due", ["profileId", "due"]),

  /** A finished quiz: marks only, for weak topics in Phase 4. */
  quizAttempts: defineTable({
    outputId: v.id("outputs"),
    notebookId: v.id("notebooks"),
    profileId: v.id("profiles"),
    score: v.number(),
    total: v.number(),
    perQuestion: v.array(v.object({ number: v.number(), got: v.number(), marks: v.number() })),
    createdAt: v.number(),
  }).index("by_output", ["outputId"]).index("by_profile", ["profileId", "createdAt"]),

  /**
   * AI calls and cost per day. Numbers only. One row per learner (their profile
   * id). The deployment total and each tool's total are spread over shards
   * ("all~3", "tool:quiz~7") so busy days do not queue on one row; readers add
   * the shards up (convex/ai/usage.ts). Rows without a shard are from before.
   */
  aiUsageDaily: defineTable({ day: v.string(), scope: v.string(), calls: v.number(), costUsd: v.number() }).index("by_day_scope", ["day", "scope"]).index("by_scope", ["scope"]),

  /** How many things a learner started in the current minute (convex/ai/usage.ts). One row per learner and kind. */
  aiStarts: defineTable({ profileId: v.string(), kind: v.union(v.literal("ask"), v.literal("read"), v.literal("upload"), v.literal("code")), windowStart: v.number(), count: v.number() }).index("by_profile_kind", ["profileId", "kind"]),

  /** The deployment passed a share of its daily cap. Read by the owner with npx convex run ai/usage:alerts. */
  spendAlerts: defineTable({ day: v.string(), percent: v.number(), costUsd: v.number(), capUsd: v.number(), createdAt: v.number() }).index("by_day_percent", ["day", "percent"]),

  /** How many times a feature was used per day, from adults who said yes. A count, with no user and no content. */
  analyticsDaily: defineTable({ day: v.string(), event: v.string(), count: v.number() }).index("by_day_event", ["day", "event"]),

  /** Codes the mock email and SMS senders would have sent. Written only in mock mode, read only by tests. */
  mockOutbox: defineTable({ channel: v.union(v.literal("email"), v.literal("sms")), to: v.string(), code: v.string(), createdAt: v.number() }).index("by_to", ["to", "createdAt"]),

  /** Count only, no personal data: proof that deletions happen. */
  accountDeletions: defineTable({ deletedAt: v.number(), reason: deletionReasonValidator }),

  /** Where a sweep that walks a whole table got to, so each run carries on (convex/privacy/retention.ts). */
  sweepCursors: defineTable({ name: v.string(), value: v.number() }).index("by_name", ["name"]),

  // ---- Stage 2: teachers, classes, guardians (convex/classes) and organisations (convex/organisations)

  /**
   * A school, university, college, training provider or company (convex/organisations).
   * Added by people and pending until an owner lists or merges it; the list starts empty.
   * joinCode is the learner code; staff join with an orgCodes code.
   */
  organisations: defineTable({
    name: v.string(),
    type: orgTypeValidator,
    town: v.string(),
    country: v.string(),
    status: v.union(v.literal("pending"), v.literal("listed"), v.literal("verified")),
    createdBy: v.id("profiles"),
    joinCode: v.string(),
    createdAt: v.number(),
  })
    .index("by_join_code", ["joinCode"])
    .index("by_status", ["status"])
    .index("by_created_by", ["createdBy"])
    .searchIndex("search_name", { searchField: "name", filterFields: ["type", "status"] }),
  memberships: defineTable({
    organisationId: v.id("organisations"),
    profileId: v.id("profiles"),
    role: orgRoleValidator,
    programme: v.optional(v.string()),
    year: v.optional(v.string()),
    joinedAt: v.number(),
  })
    .index("by_org_role", ["organisationId", "role"])
    .index("by_profile", ["profileId"]),
  /** Following without a code: the public page and published course packs, nothing else. */
  follows: defineTable({ organisationId: v.id("organisations"), profileId: v.id("profiles"), createdAt: v.number() })
    .index("by_org", ["organisationId"])
    .index("by_profile", ["profileId"]),
  /** Staff join codes an admin makes and can revoke. */
  orgCodes: defineTable({
    organisationId: v.id("organisations"),
    code: v.string(),
    role: v.union(v.literal("teacher"), v.literal("admin")),
    createdBy: v.id("profiles"),
    createdAt: v.number(),
    revokedAt: v.optional(v.number()),
  })
    .index("by_code", ["code"])
    .index("by_org", ["organisationId"]),
  /**
   * A course pack: notes an organisation's teacher or admin publishes from one
   * of their own notebooks. Publishing makes the summary, flashcards and
   * practice paper once; every learner who adds the pack reads them, and the
   * sources, from here. sourceIds and outputIds are the published version.
   */
  coursePacks: defineTable({
    organisationId: v.id("organisations"),
    title: v.string(),
    subject: v.string(),
    level: v.string(),
    syllabusId: v.optional(v.string()),
    /** The teacher's notebook the pack is made from. Unset when they leave the organisation or delete their account. */
    masterNotebookId: v.optional(v.id("notebooks")),
    /** The teacher who made it. Unset when their account is deleted; the pack stays with the organisation. */
    createdBy: v.optional(v.id("profiles")),
    /** The organisation's own copy of the sources, made at the first publish. Every version's tools are made from it. */
    notebookId: v.optional(v.id("notebooks")),
    version: v.number(),
    status: v.union(v.literal("draft"), v.literal("published")),
    publishedAt: v.optional(v.number()),
    /** The publisher confirmed they own the notes or are licensed to share them. */
    rightsConfirmedAt: v.optional(v.number()),
    sourceIds: v.array(v.id("sources")),
    outputIds: v.array(v.id("outputs")),
    /** Set while a publish is running, so two cannot run at once. */
    publishingSince: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_org", ["organisationId", "createdAt"])
    .index("by_master", ["masterNotebookId"])
    .index("by_notebook", ["notebookId"])
    .index("by_created_by", ["createdBy"]),
  /** A teacher's class. Learners join with the code, a link or a QR code. */
  classes: defineTable({
    teacherProfileId: v.id("profiles"),
    organisationId: v.optional(v.id("organisations")),
    name: v.string(),
    subject: v.string(),
    level: v.string(),
    /** A syllabus pack id (convex/curriculum). */
    syllabusId: v.optional(v.string()),
    code: v.string(),
    createdAt: v.number(),
  })
    .index("by_teacher", ["teacherProfileId"])
    .index("by_code", ["code"])
    .index("by_organisation", ["organisationId"]),

  /** A learner in a class. An under 18 waits for a guardian (pending) before the teacher sees them as joined. */
  enrolments: defineTable({
    classId: v.id("classes"),
    learnerProfileId: v.id("profiles"),
    status: v.union(v.literal("pending"), v.literal("approved"), v.literal("declined")),
    requestedAt: v.number(),
    decidedAt: v.optional(v.number()),
    decidedBy: v.optional(v.union(v.literal("adult"), v.literal("guardian"), v.literal("teacher"))),
  })
    .index("by_class", ["classId", "status"])
    .index("by_learner", ["learnerProfileId"]),

  /** A learner without an account, for a class that shares one phone: a first name the teacher typed. */
  rosterNames: defineTable({ classId: v.id("classes"), firstName: v.string(), createdAt: v.number() }).index("by_class", ["classId"]),

  /** A guardian's link to a child's own account. */
  guardianLinks: defineTable({ guardianProfileId: v.id("profiles"), childProfileId: v.id("profiles"), createdAt: v.number() })
    .index("by_guardian", ["guardianProfileId"])
    .index("by_child", ["childProfileId"]),
  /** A one time code a guardian gives a child to link their accounts. Only the hash is stored. */
  childCodes: defineTable({ guardianProfileId: v.id("profiles"), codeHash: v.string(), firstName: v.string(), createdAt: v.number(), expiresAt: v.number(), usedAt: v.optional(v.number()) })
    .index("by_code", ["codeHash"])
    .index("by_guardian", ["guardianProfileId"]),

  /** A teacher's own notebook shared with a class, view only. */
  /** A notebook shared with a class. The class sees only its sources and tools that passed the under 18 check. */
  classShares: defineTable({ classId: v.id("classes"), notebookId: v.id("notebooks"), sharedAt: v.number() })
    .index("by_class", ["classId"])
    .index("by_notebook", ["notebookId"]),

  /** A quiz or practice paper set for a class. The paper is a copy, so later edits never reach learners. */
  assignments: defineTable({
    classId: v.id("classes"),
    teacherProfileId: v.id("profiles"),
    outputId: v.id("outputs"),
    title: v.string(),
    content: v.any(),
    /** The topic of each question, for results by topic. */
    topics: v.array(v.object({ number: v.number(), topic: v.string() })),
    createdAt: v.number(),
  }).index("by_class", ["classId", "createdAt"]),

  /**
   * Marks for one learner on one assignment: from the app, typed by the
   * teacher, or read from a photographed script. Marks read from a photo stay
   * a draft until the teacher confirms them; check lists the questions the
   * second opinion did not agree with.
   */
  classMarks: defineTable({
    assignmentId: v.id("assignments"),
    classId: v.id("classes"),
    learnerProfileId: v.optional(v.id("profiles")),
    rosterId: v.optional(v.id("rosterNames")),
    via: v.union(v.literal("app"), v.literal("hand"), v.literal("photo")),
    perQuestion: perQuestionValidator,
    score: v.number(),
    total: v.number(),
    confirmed: v.boolean(),
    check: v.optional(v.array(v.number())),
    notes: v.optional(v.array(v.object({ number: v.number(), answer: v.string(), reason: v.string() }))),
    createdAt: v.number(),
  })
    .index("by_assignment", ["assignmentId"])
    .index("by_class", ["classId"])
    .index("by_learner", ["learnerProfileId"]),

  modelPrices: defineTable({
    model: v.string(),
    promptUsdPerToken: v.number(),
    completionUsdPerToken: v.number(),
    cachedPromptUsdPerToken: v.number(),
    refreshedAt: v.number(),
  }).index("by_model", ["model"]),

  // ---------- Notes marketplace (Step 9, behind MARKETPLACE_MODE; convex/market) ----------

  /** An adult who sells notes. The real name and mobile money number are for payouts only. Kept after the account goes while money is owed. */
  sellers: defineTable({
    /** Unset once the seller's account is deleted. */
    profileId: v.optional(v.id("profiles")),
    realName: v.string(),
    /** Mobile money number for payouts. Empty for a seller who only shares free notebooks; needed before a paid listing. */
    payoutNumber: v.string(),
    /** Under 18s: when a guardian who gave their consent allowed payouts. Until then money is owed but not paid out. */
    payoutsAllowedAt: v.optional(v.number()),
    payoutsAllowedBy: v.optional(v.id("profiles")),
    rightsAgreedAt: v.number(),
    termsVersion: v.string(),
    createdAt: v.number(),
    deletedAt: v.optional(v.number()),
    /** The public profile at /u/<handle> (convex/market/profiles.ts). Lower case letters and digits. */
    handle: v.optional(v.string()),
    /** Adults may choose the name shown publicly; under 18s always show first name and initial. */
    displayName: v.optional(v.string()),
    bio: v.optional(v.string()),
    subjects: v.optional(v.array(v.string())),
    /** Adults only. An under 18's school or institution is never shown publicly, so none is kept. */
    institutions: v.optional(v.array(v.string())),
  })
    .index("by_profile", ["profileId"])
    .index("by_handle", ["handle"]),

  /**
   * A notebook made into something to buy or rent, published like a course
   * pack: the sources are copied once into the listing's own notebook (no
   * account owns it) and the tools are made once. sourceIds and outputIds are
   * the live version; `pending` is a version waiting for the owner's approval.
   */
  listings: defineTable({
    sellerId: v.id("sellers"),
    /** The seller's profile. Unset once their account is deleted. */
    profileId: v.optional(v.id("profiles")),
    title: v.string(),
    subject: v.string(),
    level: v.string(),
    exam: v.string(),
    description: v.string(),
    /** How many of the first pages anyone may read before buying (0 to 3). */
    previewCount: v.number(),
    /** Price to buy, in US cents. Unset when it can only be rented; 0 means free. */
    buyCents: v.optional(v.number()),
    /** Paid or free, as the seller chose. Unset on listings from before 28 November 2026: free when buyCents is 0 and nothing is rented. */
    pricing: v.optional(v.union(v.literal("paid"), v.literal("free"))),
    /** A paid listing's first chapters (sources) anyone may read in full before buying. */
    freeChapters: v.optional(v.number()),
    /** Rental prices in US cents, by length. */
    rentCents: v.optional(v.object({ d7: v.optional(v.number()), d30: v.optional(v.number()), d90: v.optional(v.number()) })),
    masterNotebookId: v.optional(v.id("notebooks")),
    /** The listing's own copy, made at the first submit. */
    notebookId: v.optional(v.id("notebooks")),
    status: v.union(v.literal("draft"), v.literal("live"), v.literal("removed")),
    version: v.number(),
    sourceIds: v.array(v.id("sources")),
    outputIds: v.array(v.id("outputs")),
    pending: v.optional(
      v.object({
        sourceIds: v.array(v.id("sources")),
        outputIds: v.array(v.id("outputs")),
        /** Why the owner should look closely (convex/market/rules.ts, examPaperFlag). */
        flag: v.optional(v.string()),
        /** New words for a live listing, shown once this version is approved. */
        details: v.optional(v.object({ title: v.string(), subject: v.string(), level: v.string(), exam: v.string(), description: v.string() })),
      }),
    ),
    /** When the pending version was sent for approval; indexed for the owner's queue. */
    pendingAt: v.optional(v.number()),
    /** Failed the under 18 checks at approval: shown to adults only. */
    adultsOnly: v.optional(v.boolean()),
    /** Reported and waiting for the owner's decision: no new buyers meanwhile. */
    hiddenAt: v.optional(v.number()),
    /** What the seller is told: adults only, or why a version was not approved. */
    sellerNote: v.optional(v.string()),
    /** The seller stopped selling: no new buyers; people who bought keep it. */
    closedAt: v.optional(v.number()),
    sellerGoneAt: v.optional(v.number()),
    sales: v.number(),
    ratingSum: v.number(),
    ratingCount: v.number(),
    publishingSince: v.optional(v.number()),
    liveAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_seller", ["sellerId", "createdAt"])
    .index("by_status", ["status", "liveAt"])
    .index("by_pending", ["pendingAt"])
    .index("by_notebook", ["notebookId"])
    .index("by_master", ["masterNotebookId"]),

  /** One checkout: what the buyer chose, before the payment provider says yes or no. */
  checkouts: defineTable({
    listingId: v.id("listings"),
    buyerProfileId: v.id("profiles"),
    kind: v.union(v.literal("buy"), v.literal("rent")),
    days: v.optional(v.number()),
    amountCents: v.number(),
    provider: v.string(),
    status: v.union(v.literal("open"), v.literal("paid"), v.literal("failed")),
    createdAt: v.number(),
  }).index("by_buyer", ["buyerProfileId", "createdAt"]),

  /** A sale or rental. Access lasts while it is active, and for a rental until endsAt. */
  purchases: defineTable({
    listingId: v.id("listings"),
    /** Unset once the buyer's account is deleted. */
    buyerProfileId: v.optional(v.id("profiles")),
    kind: v.union(v.literal("buy"), v.literal("rent")),
    days: v.optional(v.number()),
    amountCents: v.number(),
    provider: v.string(),
    method: v.string(),
    reference: v.string(),
    startsAt: v.number(),
    endsAt: v.optional(v.number()),
    status: v.union(v.literal("active"), v.literal("ended"), v.literal("refunded")),
    refundedAt: v.optional(v.number()),
    /** SHA 256 of the buyer's device id, for the fraud guards (convex/market/badges.ts). */
    deviceHash: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_buyer", ["buyerProfileId", "createdAt"])
    .index("by_listing_buyer", ["listingId", "buyerProfileId"]),

  /** Money in and out, one row per sale, rental or refund. A refund is a reversing row with negative amounts. */
  ledger: defineTable({
    purchaseId: v.id("purchases"),
    listingId: v.id("listings"),
    sellerId: v.id("sellers"),
    buyerProfileId: v.optional(v.id("profiles")),
    amountCents: v.number(),
    commissionCents: v.number(),
    sellerCents: v.number(),
    provider: v.string(),
    status: v.union(v.literal("paid"), v.literal("refund")),
    createdAt: v.number(),
  })
    .index("by_seller", ["sellerId", "createdAt"])
    .index("by_purchase", ["purchaseId"])
    .index("by_buyer", ["buyerProfileId"])
    .index("by_created", ["createdAt"]),

  /** Money the owner paid a seller, by hand. Nothing is paid out automatically. */
  payouts: defineTable({
    sellerId: v.id("sellers"),
    amountCents: v.number(),
    paidOn: v.string(),
    reference: v.string(),
    createdAt: v.number(),
  }).index("by_seller", ["sellerId", "createdAt"]),

  /** A buyer's rating and short review, one per buyer per listing. */
  reviews: defineTable({
    listingId: v.id("listings"),
    profileId: v.id("profiles"),
    stars: v.number(),
    text: v.string(),
    /** Held back by the fraud guards: not counted in the rating and not shown. */
    ignored: v.optional(v.union(v.literal("burst"), v.literal("cluster"))),
    deviceHash: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_listing", ["listingId", "createdAt"])
    .index("by_profile", ["profileId", "listingId"]),

  /** A report on a listing, and the owner's decision. */
  reports: defineTable({
    listingId: v.id("listings"),
    /** Unset once the reporter's account is deleted. */
    profileId: v.optional(v.id("profiles")),
    /** not_as_described: a buyer says a paid notebook does not match its preview. It asks for a refund and does not hide the listing. */
    reason: v.union(v.literal("copyright"), v.literal("exam_paper"), v.literal("wrong"), v.literal("harmful"), v.literal("not_as_described")),
    note: v.string(),
    /** For not_as_described: the purchase the buyer wants refunded. */
    purchaseId: v.optional(v.id("purchases")),
    createdAt: v.number(),
    decidedAt: v.optional(v.number()),
    decision: v.optional(v.union(v.literal("restored"), v.literal("removed"), v.literal("refunded"), v.literal("declined"))),
  })
    .index("by_listing", ["listingId", "createdAt"])
    .index("by_decided", ["decidedAt", "createdAt"])
    .index("by_profile", ["profileId"]),

  /** Devices an account used, by the SHA 256 of a random id the browser keeps. For the fraud guards and one trial per device. */
  devices: defineTable({ profileId: v.id("profiles"), deviceHash: v.string(), firstAt: v.number(), lastAt: v.number() })
    .index("by_profile", ["profileId", "lastAt"])
    .index("by_device", ["deviceHash", "profileId"]),

  /** Time a learner studied in a bought or free notebook. Past READ_QUALIFY_SECONDS it is a read (convex/market/reads.ts). */
  listingReads: defineTable({
    listingId: v.id("listings"),
    sellerId: v.id("sellers"),
    profileId: v.id("profiles"),
    activeSeconds: v.number(),
    lastAt: v.number(),
    qualifiedAt: v.optional(v.number()),
    deviceHash: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_listing_profile", ["listingId", "profileId"])
    .index("by_seller", ["sellerId", "qualifiedAt"])
    .index("by_profile", ["profileId"]),

  /** A badge a seller earned (convex/market/badgeRules.ts). Kept when lost, with revokedAt, so a shared badge page can say so. */
  badgeAwards: defineTable({ sellerId: v.id("sellers"), badge: v.string(), earnedAt: v.number(), revokedAt: v.optional(v.number()) }).index("by_seller", ["sellerId", "badge"]),

  /** Free Standard months earned by contributing good free notes, granted once each (convex/plans uses them). */
  rewards: defineTable({ profileId: v.id("profiles"), kind: v.union(v.literal("reads_100"), v.literal("top_contributor")), months: v.number(), grantedAt: v.number(), usedAt: v.optional(v.number()) }).index("by_profile", ["profileId", "kind"]),

  /** A paid plan (a demo: no money moves) or a reward month in use (convex/plans/gate.ts). The latest that has not ended applies. */
  subscriptions: defineTable({
    profileId: v.id("profiles"),
    plan: v.union(v.literal("taster"), v.literal("daypass"), v.literal("weekly"), v.literal("standard"), v.literal("pro")),
    startsAt: v.number(),
    endsAt: v.number(),
    source: v.union(v.literal("demo"), v.literal("reward"), v.literal("code")),
    /** The access code that gave it, for source "code" (convex/plans/codes.ts). */
    codeId: v.optional(v.id("accessCodes")),
    createdAt: v.number(),
  }).index("by_profile", ["profileId", "endsAt"]),

  /** Access codes the owner makes for testers, demos and partners (convex/plans/codes.ts). code is stored upper case. */
  accessCodes: defineTable({
    code: v.string(),
    label: v.string(),
    plan: v.union(v.literal("taster"), v.literal("daypass"), v.literal("weekly"), v.literal("standard"), v.literal("pro")),
    days: v.number(),
    maxUses: v.number(),
    uses: v.number(),
    expiresAt: v.optional(v.number()),
    active: v.boolean(),
    createdAt: v.number(),
  }).index("by_code", ["code"]),

  /** One row each time a learner uses an access code. A learner uses each code once. */
  codeRedemptions: defineTable({ codeId: v.id("accessCodes"), profileId: v.id("profiles"), redeemedAt: v.number() })
    .index("by_profile", ["profileId", "codeId"])
    .index("by_code", ["codeId"]),

  /** Wrong access codes per learner per UTC day, so codes cannot be guessed. */
  codeAttempts: defineTable({ profileId: v.id("profiles"), day: v.string(), fails: v.number() }).index("by_profile_day", ["profileId", "day"]),

  /** One trial per mailbox and per device (convex/plans/gate.ts). mailbox and deviceHash are SHA 256 hashes. ended says why it stopped early. */
  trials: defineTable({
    profileId: v.id("profiles"),
    mailbox: v.string(),
    deviceHash: v.optional(v.string()),
    startsAt: v.number(),
    endsAt: v.number(),
    ended: v.optional(v.union(v.literal("email"), v.literal("device"), v.literal("disposable"), v.literal("unverified"))),
  })
    .index("by_profile", ["profileId"])
    .index("by_mailbox", ["mailbox"])
    .index("by_device", ["deviceHash"]),

  /** What a learner used of their plan: one row per period ("p:<start>") and one per UTC day ("d:<day>"). */
  planUsage: defineTable({
    profileId: v.id("profiles"),
    key: v.string(),
    fast: v.optional(v.number()),
    smart: v.optional(v.number()),
    deep: v.optional(v.number()),
    tools: v.optional(v.number()),
    pages: v.optional(v.number()),
    audio: v.optional(v.number()),
    notebooks: v.optional(v.number()),
    spendUsd: v.optional(v.number()),
  }).index("by_profile_key", ["profileId", "key"]),

  /** Guest questions on /try, by hashed device ("device:<hash>") and by hashed network and day ("net:<hash>:<day>"). */
  guestUsage: defineTable({ key: v.string(), count: v.number(), updatedAt: v.number() }).index("by_key", ["key"]),

  /**
   * A guest's conversation on /try, kept so it can become their first chat
   * when they sign up (convex/plans/guest.ts, claim). Found by a hash of a
   * random token only their browser holds. Swept a day after the last message.
   */
  guestChats: defineTable({
    tokenHash: v.string(),
    deviceHash: v.string(),
    messages: v.array(v.object({ role: v.union(v.literal("learner"), v.literal("taku")), kind: v.union(v.literal("question"), v.literal("answer"), v.literal("help"), v.literal("redirect"), v.literal("error")), text: v.string(), createdAt: v.number() })),
    /** The one attachment a guest may send, and the message it went with. */
    fileId: v.optional(v.id("_storage")),
    file: v.optional(v.object({ kind: attachKindValidator, name: v.string(), bytes: v.number(), pages: v.number(), messageIndex: v.number() })),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_token", ["tokenHash"])
    .index("by_updated", ["updatedAt"])
    .index("by_file", ["fileId"]),

  /**
   * A topic on the learner's Progress list (convex/study/topics.ts). Covered and
   * weak come from ticks and from marked answers (convex/study/topicRules.ts).
   */
  studyTopics: defineTable({
    profileId: v.id("profiles"),
    subject: v.string(),
    title: v.string(),
    status: topicStatusValidator,
    source: topicSourceValidator,
    right: v.number(),
    wrong: v.number(),
    lastStudiedAt: v.optional(v.number()),
    order: v.number(),
    examLabel: v.optional(v.string()),
    createdAt: v.number(),
  }).index("by_profile", ["profileId", "order"]),

  /** A saved crash plan: one row per day to the exam, ticked off by the learner (convex/study/crash.ts). */
  studyPlans: defineTable({
    profileId: v.id("profiles"),
    examLabel: v.string(),
    examDate: v.string(),
    days: v.array(v.object({ date: v.string(), kind: v.union(v.literal("learn"), v.literal("revise")), topics: v.array(v.string()), focus: v.optional(v.string()), done: v.boolean() })),
    createdAt: v.number(),
  }).index("by_profile", ["profileId", "createdAt"]),

  /** Reads per day by subject, course and institution, for the owner. Counts only, no learners. */
  readStats: defineTable({ day: v.string(), dim: v.union(v.literal("subject"), v.literal("course"), v.literal("institution")), key: v.string(), reads: v.number() })
    .index("by_day_dim_key", ["day", "dim", "key"])
    .index("by_dim_day", ["dim", "day"]),
});
