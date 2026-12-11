import { useMutation } from "convex/react";
import { AlertCircle, CheckCircle2, Circle, MoreHorizontal } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { TopicSource, TopicStatus } from "../../../convex/study/topicRules";
import { errorText } from "../../access";
import { Menu } from "../../components/ui";
import { copy } from "../../copy/en";

export type TopicView = { _id: Id<"studyTopics">; subject: string; title: string; status: TopicStatus; source: TopicSource; right: number; wrong: number; order: number };

const ICONS = { covered: CheckCircle2, todo: Circle, weak: AlertCircle } as const;

/** The topic list grouped by subject, in the learner's order. Each topic can be ticked, renamed, moved, marked weak or deleted. */
export function TopicList({ topics }: { topics: readonly TopicView[] }) {
  const groups = new Map<string, TopicView[]>();
  for (const t of [...topics].sort((a, b) => a.order - b.order)) groups.set(t.subject, [...(groups.get(t.subject) ?? []), t]);
  return (
    <div className="topic-groups">
      {[...groups.entries()].map(([subject, items]) => {
        const sources = new Set(items.map((t) => t.source));
        return (
          <section key={subject} className="topic-group" aria-label={subject}>
            <div className="topic-group-head">
              <h3>{subject}</h3>
              {sources.has("draft") && <span className="topic-tag">{copy.progress.draftTag}</span>}
              {!sources.has("draft") && sources.has("notes") && <span className="topic-tag">{copy.progress.notesTag}</span>}
            </div>
            <ul className="topic-rows">
              {items.map((t, i) => (
                <TopicRow key={t._id} topic={t} first={i === 0} last={i === items.length - 1} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function TopicRow({ topic, first, last }: { topic: TopicView; first: boolean; last: boolean }) {
  const t = copy.progress;
  const setStatus = useMutation(api.study.topics.setStatus);
  const rename = useMutation(api.study.topics.rename);
  const move = useMutation(api.study.topics.move);
  const remove = useMutation(api.study.topics.remove);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const Icon = ICONS[topic.status];
  const run = (p: Promise<unknown>) => void p.then(() => setError(null)).catch((e: unknown) => setError(errorText(e, copy.errors.generic)));
  const toggle = () => run(setStatus({ topicId: topic._id, status: topic.status === "covered" ? "todo" : "covered" }));
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = String(new FormData(event.currentTarget).get("title") ?? "");
    run(rename({ topicId: topic._id, title }).then(() => setEditing(false)));
  };

  if (editing) {
    return (
      <li className="topic-row editing">
        <form onSubmit={save} className="topic-edit">
          <label className="sr-only" htmlFor={`topic-${topic._id}`}>
            {t.topicName}
          </label>
          <input id={`topic-${topic._id}`} name="title" type="text" enterKeyHint="done" defaultValue={topic.title} maxLength={100} required autoFocus />
          <button type="submit" className="pill small">
            {t.save}
          </button>
          <button type="button" className="pill ghost small" onClick={() => setEditing(false)}>
            {t.cancel}
          </button>
        </form>
        {error !== null && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </li>
    );
  }

  return (
    <li className={`topic-row is-${topic.status}`}>
      <button type="button" className="topic-tick" aria-pressed={topic.status === "covered"} aria-label={topic.status === "covered" ? t.untick(topic.title) : t.tick(topic.title)} onClick={toggle}>
        <Icon size={20} aria-hidden="true" />
      </button>
      <span className="topic-name">
        {topic.title}
        {topic.right + topic.wrong > 0 && <small className="soft">{t.record(topic.right, topic.wrong)}</small>}
      </span>
      <span className="topic-status">{t.status[topic.status]}</span>
      <Menu
        label={t.more(topic.title)}
        align="end"
        button={
          <span className="icon-button">
            <MoreHorizontal size={18} aria-hidden="true" />
          </span>
        }
      >
        {(close) => (
          <>
            <button type="button" role="menuitem" onClick={() => (close(), setEditing(true))}>
              {t.rename}
            </button>
            {!first && (
              <button type="button" role="menuitem" onClick={() => (close(), run(move({ topicId: topic._id, direction: "up" })))}>
                {t.moveUp}
              </button>
            )}
            {!last && (
              <button type="button" role="menuitem" onClick={() => (close(), run(move({ topicId: topic._id, direction: "down" })))}>
                {t.moveDown}
              </button>
            )}
            <button type="button" role="menuitem" onClick={() => (close(), run(setStatus({ topicId: topic._id, status: topic.status === "weak" ? "todo" : "weak" })))}>
              {topic.status === "weak" ? t.notWeak : t.markWeak}
            </button>
            <button type="button" role="menuitem" className="danger-item" onClick={() => (close(), run(remove({ topicId: topic._id })))}>
              {t.remove}
            </button>
          </>
        )}
      </Menu>
      {error !== null && (
        <p className="error topic-error" role="alert">
          {error}
        </p>
      )}
    </li>
  );
}
