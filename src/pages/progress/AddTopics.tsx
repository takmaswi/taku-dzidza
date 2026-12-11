import { useAction, useMutation, useQuery } from "convex/react";
import { BookOpen, PenLine, Sparkles } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api } from "../../../convex/_generated/api";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import { splitOutline } from "../../../convex/study/topicRules";
import { errorText } from "../../access";
import { copy } from "../../copy/en";

type Way = "exam" | "notes" | "typed";

/**
 * Three ways to a topic list, all editable afterwards: Taku drafts it from the
 * exam and subjects, or from a notebook (each one study tool), or the learner
 * types or pastes it, split into topics here without AI.
 */
export function AddTopics({ profile, examLabel, onAdded }: { profile: Doc<"profiles">; examLabel: string | null; onAdded: () => void }) {
  const t = copy.progress;
  const draftExam = useAction(api.study.topics.draftFromExam);
  const draftNotes = useAction(api.study.topics.draftFromNotebook);
  const add = useMutation(api.study.topics.add);
  const notebooks = useQuery(api.notebooks.notebooks.list);
  const ready = (notebooks ?? []).filter((n) => n.sourceCount > 0);
  const subjects = profile.subjects ?? [];
  const [way, setWay] = useState<Way>(examLabel !== null || (profile.studying ?? "") !== "" || subjects.length > 0 ? "exam" : "typed");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (work: () => Promise<{ ok: true; added: number } | { ok: false; message: string }>) => {
    setBusy(true);
    setNote(null);
    setError(null);
    try {
      const r = await work();
      if (r.ok) {
        // The form stays open after the first topics go in, so the learner sees what was added.
        onAdded();
        setNote(t.added(r.added));
      }
      else setError(r.message);
    } catch (e) {
      setError(errorText(e, copy.errors.generic));
    } finally {
      setBusy(false);
    }
  };

  const onExam = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const exam = String(new FormData(event.currentTarget).get("exam") ?? "");
    void run(() => draftExam({ exam, studying: profile.studying ?? "", subjects }));
  };
  const onNotes = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const notebookId = String(new FormData(event.currentTarget).get("notebook") ?? "") as Id<"notebooks">;
    if (notebookId !== "") void run(() => draftNotes({ notebookId }));
  };
  const onTyped = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const titles = splitOutline(String(data.get("topics") ?? ""));
    void run(async () => {
      const r = await add({ subject: String(data.get("subject") ?? ""), titles });
      form.reset();
      if (r.message !== null) setError(r.message);
      return { ok: true, added: r.added };
    });
  };

  const ways: { id: Way; label: string; Icon: typeof Sparkles }[] = [
    { id: "exam", label: t.fromExam.title, Icon: Sparkles },
    { id: "notes", label: t.fromNotes.title, Icon: BookOpen },
    { id: "typed", label: t.typed.title, Icon: PenLine },
  ];

  return (
    <div className="add-topics">
      <p className="soft">{t.addLine}</p>
      <div className="chips" role="group" aria-label={t.addTitle}>
        {ways.map(({ id, label, Icon }) => (
          <button key={id} type="button" className="chip" aria-pressed={way === id} onClick={() => setWay(id)}>
            <Icon size={14} aria-hidden="true" /> {label}
          </button>
        ))}
      </div>

      {way === "exam" && (
        <form className="add-way" onSubmit={onExam}>
          <p className="soft">{t.fromExam.line}</p>
          <div className="field">
            <label htmlFor="topics-exam">{t.fromExam.label}</label>
            <input id="topics-exam" name="exam" type="text" enterKeyHint="done" maxLength={80} defaultValue={examLabel ?? profile.studying ?? ""} required />
          </div>
          <button type="submit" className="pill small" disabled={busy}>
            {busy ? t.fromExam.busy : t.fromExam.go}
          </button>
        </form>
      )}

      {way === "notes" && (
        <form className="add-way" onSubmit={onNotes}>
          <p className="soft">{t.fromNotes.line}</p>
          {ready.length === 0 ? (
            <p>{t.fromNotes.none}</p>
          ) : (
            <>
              <div className="field">
                <label htmlFor="topics-notebook">{t.fromNotes.label}</label>
                <select id="topics-notebook" name="notebook" defaultValue={ready[0]._id}>
                  {ready.map((n) => (
                    <option key={n._id} value={n._id}>
                      {n.title}
                    </option>
                  ))}
                </select>
              </div>
              <button type="submit" className="pill small" disabled={busy}>
                {busy ? t.fromNotes.busy : t.fromNotes.go}
              </button>
            </>
          )}
        </form>
      )}

      {way === "typed" && (
        <form className="add-way" onSubmit={onTyped}>
          <p className="soft">{t.typed.line}</p>
          <div className="field">
            <label htmlFor="topics-subject">{t.typed.subject}</label>
            <input id="topics-subject" name="subject" type="text" enterKeyHint="next" maxLength={60} defaultValue={subjects[0] ?? ""} list="topics-subjects" />
            <datalist id="topics-subjects">
              {subjects.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>
          <div className="field">
            <label htmlFor="topics-typed">{t.typed.label}</label>
            <textarea id="topics-typed" name="topics" rows={6} enterKeyHint="enter" placeholder={t.typed.placeholder} required />
          </div>
          <button type="submit" className="pill small" disabled={busy}>
            {t.typed.go}
          </button>
        </form>
      )}

      {note !== null && (
        <p className="ok-note" role="status">
          {note}
        </p>
      )}
      {error !== null && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
