/**
 * Which subject a starter question is about, for the small icon on its card
 * on the empty Ask Taku page (StarterCards.tsx). Keyword matching on the
 * question text; anything unmatched is "general". Pure, unit tested in
 * tests/unit/starterSubject.test.ts.
 */
export type StarterSubject = "maths" | "science" | "history" | "geography" | "accounting" | "business" | "writing" | "law" | "general";

const RULES: readonly [StarterSubject, RegExp][] = [
  ["accounting", /\b(ias|ifrs|deferred tax|audit|accounting|depreciation)\b/i],
  ["maths", /(\^|\b(factori[sz]e|differentiate|integrate|equation|standard deviation|algebra|theorem|sin|cos)\b)/i],
  ["science", /\b(osmosis|krebs|photosynthesis|cell|enzyme|atom|force|energy|chemical|biology|physics|chemistry)\b/i],
  ["history", /\b(war|history|state|empire|independence|colonial)\b/i],
  ["geography", /\b(weather|climate|rainfall|river|geography)\b/i],
  ["business", /\b(monopoly|competition|marketing|four ps|economics|market)\b/i],
  ["law", /\b(offer|contract|withdrawn|law)\b/i],
  ["writing", /\b(essay|thesis|hypothesis|plan|revision plan)\b/i],
];

export function starterSubject(question: string): StarterSubject {
  for (const [subject, pattern] of RULES) if (pattern.test(question)) return subject;
  return "general";
}
