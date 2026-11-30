import { copy } from "../copy/en";

/** Ask Taku in Test me with a question waiting in the box (Chat.tsx reads mode and ask). */
export function testMeLink(question: string): string {
  return `/chat?mode=test&ask=${encodeURIComponent(question)}`;
}

/** "Practise this" on a weak topic. */
export function practiseLink(topic: string): string {
  return testMeLink(copy.progress.practiseQuestion(topic));
}

/** "Quiz me on my gaps": the weak topics, the weakest first, up to six. */
export function gapsLink(weak: readonly string[]): string {
  return testMeLink(copy.progress.gapsQuestion(weak.slice(0, 6).join(", ")));
}
