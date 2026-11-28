import { firstSession, type FirstAction, type Personal } from "../../convex/accounts/personal";
import { copy } from "../copy/en";

/** One suggested first step: a question to ask Taku, or adding notes. */
export type Suggestion = { kind: FirstAction; label: string; ask: string | null };

/**
 * The words of a learner's first session, from what they told Taku at sign
 * up (convex/accounts/personal.ts): Taku's opening message and up to three
 * suggested first steps. Null when they told Taku nothing.
 */
export function personalOpening(p: Personal, now = Date.now()): { opening: string; suggestions: Suggestion[] } | null {
  const s = firstSession(p, now);
  if (!s.personal) return null;
  const t = copy.personal;
  const first = p.displayName.trim().split(/\s+/)[0] ?? "";
  const parts = [t.hello(first)];
  if (s.exam !== null) parts.push(t.examSoon(s.exam.label, s.exam.days));
  else if ((p.studying ?? "") !== "") parts.push(t.studying(p.studying ?? ""));
  parts.push(t.modeIntro[s.mode]);
  const suggestions = s.actions.map((kind): Suggestion => {
    switch (kind) {
      case "plan":
        return { kind, label: t.actions.plan(s.exam?.days ?? 7), ask: t.asks.plan(s.exam?.days ?? 7, s.exam?.label ?? "my exam") };
      case "notes":
        return { kind, label: t.actions.notes(s.subject), ask: null };
      default:
        return { kind, label: t.actions[kind](s.subject), ask: t.asks[kind](s.subject) };
    }
  });
  return { opening: parts.join(" "), suggestions };
}
