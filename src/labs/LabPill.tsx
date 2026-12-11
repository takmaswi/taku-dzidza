import { FlaskConical } from "lucide-react";
import { Link } from "react-router";
import { copy } from "../copy/en";
import { labHref } from "./links";
import { matchLab } from "./match";
import { findLab } from "./registry";

interface LabPillProps {
  /** What the learner is studying here: a question, a notebook title, a weak topic. */
  text: string;
  /** The page to come back to when the lab is closed. */
  from: string;
  className?: string;
  /** Show the icon alone on narrow screens (the bar of a notebook). */
  compact?: boolean;
}

/** A quiet link into the one starter lab that fits the text. Renders nothing when no lab fits. */
export function LabPill({ text, from, className, compact = false }: LabPillProps) {
  const lab = findLab(matchLab(text) ?? undefined);
  if (lab === null) return null;
  const l = copy.labs;
  return (
    <Link
      to={labHref(lab.slug, from)}
      className={`chip lab-pill${className === undefined ? "" : ` ${className}`}`}
      aria-label={l.openInLabNamed(lab.title)}
      title={lab.title}
      data-testid="lab-pill"
    >
      <FlaskConical size={15} aria-hidden="true" />
      <span className={compact ? "hide-narrow" : undefined}>{l.openInLab}</span>
    </Link>
  );
}
