import { useQuery } from "convex/react";
import { AlertCircle, BookOpen, Clock, Layers } from "lucide-react";
import { Link } from "react-router";
import { api } from "../../../convex/_generated/api";
import { copy } from "../../copy/en";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

interface StudyQueueProps {
  notebooks: readonly { updatedAt: number }[] | undefined;
  due: { count: number; notebookId: string | null } | undefined;
  now: number;
}

/**
 * The 2x2 study queue on Home: every notebook, flashcards due today,
 * notebooks touched in the last seven days, and weak topics. Each tile opens
 * the place to act on it. Counts show a dash until they load.
 */
export function StudyQueue({ notebooks, due, now }: StudyQueueProps) {
  const t = copy.home.queue;
  const summary = useQuery(api.study.topics.summary);
  const active = notebooks?.filter((n) => now - n.updatedAt <= WEEK_MS).length;
  const tiles = [
    { key: "all", tone: "mist", label: t.all, n: notebooks?.length, to: "/notebooks", Icon: BookOpen },
    { key: "due", tone: "honey", label: t.due, n: due?.count, to: due?.notebookId != null && due.count > 0 ? `/n/${due.notebookId}/review` : "/notebooks", Icon: Layers },
    { key: "active", tone: "ultra", label: t.active, n: active, to: "/notebooks", Icon: Clock },
    { key: "weak", tone: "matcha", label: t.weak, n: summary?.counts.weak, to: "/progress", Icon: AlertCircle },
  ] as const;
  return (
    <ul className="queue-tiles" data-testid="study-queue">
      {tiles.map(({ key, tone, label, n, to, Icon }) => (
        <li key={key}>
          <Link to={to} className={`queue-tile tone-${tone}`} aria-label={n === undefined ? label : t.label(n, label)} data-ripple>
            <Icon size={18} aria-hidden="true" />
            <span className="queue-num display-num" aria-hidden="true">
              {n ?? "·"}
            </span>
            <span className="queue-label" aria-hidden="true">
              {label}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
