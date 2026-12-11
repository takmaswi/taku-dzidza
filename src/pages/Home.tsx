import { useAction, useMutation, usePaginatedQuery, useQuery } from "convex/react";
import { ArrowRight, BookOpen, Check, Circle, FileUp, FlaskConical, MessageCircle, Plus, Sparkles } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { api } from "../../convex/_generated/api";
import type { Doc } from "../../convex/_generated/dataModel";
import { errorText } from "../access";
import { useTrack } from "../analytics";
import { Composer } from "../components/Composer";
import { HomeClasses } from "../classes/HomeClasses";
import { AppShell } from "../components/Layout";
import { HoneyUnderline } from "../components/HoneyUnderline";
import { KyotoArt } from "../components/KyotoArt";
import { ObjectArt } from "../components/ObjectArt";
import { useSurface } from "../components/ThemeToggle";
import { skyFor } from "../components/sky";
import { useDepth, useStudyMode } from "../components/studySession";
import { personalOpening, type Suggestion } from "../components/personal";
import { prettyPlain } from "../components/math";
import { copy } from "../copy/en";
import { AttachButton, AttachTray } from "../components/Attach";
import { TrialCard } from "../plans/PlanPrompt";
import { useAttachments } from "../components/useAttach";
import { Snapshot } from "./home/Snapshot";
import { StudyQueue } from "./home/StudyQueue";

const NB_TONES = ["ultra", "honey", "matcha", "mist"] as const;

function today(): string {
  return new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
}

/**
 * Home is a dashboard, not a poster: a greeting in display type, the ask box,
 * the study queue (all notes, due today, active this week, weak spots) beside
 * the next move, where to carry on, then starter questions and notebooks.
 * The Kyoto looks set the drawn learner (public/art/kyoto) on the page beside
 * the greeting; Paper and Linen keep the sky object for the time of day.
 */
export default function Home({ profile }: { profile: Doc<"profiles"> }) {
  const t = copy.home;
  const navigate = useNavigate();
  const send = useAction(api.chat.chats.send);
  const start = useMutation(api.chat.chats.start);
  const firstRun = useQuery(api.accounts.progress.firstRun);
  const track = useTrack();
  const setAnswerMode = useMutation(api.accounts.profiles.setAnswerMode);
  const [studyMode, setStudyMode] = useStudyMode(profile);
  const [depth] = useDepth();
  const createNotebook = useMutation(api.notebooks.notebooks.create);
  const createSample = useMutation(api.notebooks.sample.create);
  const notebooks = useQuery(api.notebooks.notebooks.list);
  const { results: chats } = usePaginatedQuery(api.chat.chats.list, {}, { initialNumItems: 5 });
  const [now] = useState(() => Date.now());
  const sky = skyFor(new Date(now).getHours());
  const clean = useSurface() === "clean";
  const due = useQuery(api.study.cards.dueCount, { now });
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [pickFor, setPickFor] = useState<"cards" | null>(null);
  const files = useAttachments();
  const starters = t.starters[profile.studyingFor ?? "olevel"];
  // What they told Taku at sign up shapes this first: Taku's opening and suggested first steps.
  const [personal] = useState(() => personalOpening(profile));
  const readyNotebooks = (notebooks ?? []).filter((n) => n.sourceCount > 0);
  const lastNotebook = [...(notebooks ?? [])].sort((a, b) => b.updatedAt - a.updatedAt)[0];
  const lastChat = chats[0];

  const ask = async (text: string, withFiles = false) => {
    if ((text.trim().length === 0 && !(withFiles && files.has)) || busy) return;
    const attached = withFiles ? files.take() : { ids: [], saveToNotes: false, firstName: null };
    setBusy(true);
    setError(null);
    try {
      track("chat_sent");
      // Open the chat straight away and let the reply arrive there.
      const chatId = await start({ message: text.trim() || (attached.firstName ?? "") });
      void send({ chatId, message: text, studyMode, depth, ...(attached.ids.length > 0 ? { attachmentIds: attached.ids, saveToNotes: attached.saveToNotes } : {}) }).catch(() => undefined);
      navigate(`/chat/${chatId}`);
    } catch (e) {
      setError(errorText(e, copy.errors.generic));
      setBusy(false);
    }
  };

  const suggest = (s: Suggestion) => {
    if (s.ask !== null) void ask(s.ask);
    else setNewOpen(true);
  };

  const openCards = () => {
    if (readyNotebooks.length === 1) navigate(`/n/${readyNotebooks[0]._id}?tab=tools&tool=cards`);
    else setPickFor("cards");
  };

  const newNotebook = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = String(new FormData(event.currentTarget).get("title") ?? "");
    try {
      const id = await createNotebook({ title });
      track("notebook_created");
      navigate(`/n/${id}`);
    } catch (e) {
      setError(errorText(e, copy.errors.generic));
    }
  };

  const [first, ...rest] = t.greetingParts(profile.displayName);
  return (
    <AppShell title={t.title}>
      <div className="home">
        <section className="home-hero">
          <div className="home-ask rise">
            <div className="home-head">
              <span className="eyebrow">{today()}</span>
              <h1 className="home-title">
                <span className="thin">{first}</span>{" "}
                <span className="highlight">
                  <HoneyUnderline>{t.greetingWord}</HoneyUnderline>
                </span>{" "}
                {rest.join(" ")}
              </h1>
            </div>
            <Composer
              id="home-ask"
              label={t.askPlaceholder}
              placeholder={t.askPlaceholder}
              value={message}
              onChange={setMessage}
              onSend={() => void ask(message, true)}
              busy={busy}
              attach={<AttachButton onFiles={(f) => void files.add(f)} disabled={busy} up={false} />}
              tray={<AttachTray items={files.items} onRemove={files.remove} saveToNotes={files.saveToNotes} onSaveToNotes={files.setSaveToNotes} />}
              hasAttachment={files.has}
              waiting={files.uploading}
              sendLabel={t.send}
              answerMode={profile.answerMode}
              onAnswerMode={(answerMode) => void setAnswerMode({ answerMode })}
              studyMode={studyMode}
              onStudyMode={setStudyMode}
              extra={
                <button type="button" className="icon-button" onClick={() => setNewOpen(true)}>
                  <FileUp size={16} aria-hidden="true" /> <span className="hide-narrow">{t.attach}</span>
                </button>
              }
            />
            {(error ?? files.problem) !== null && (
              <p className="error" role="alert">
                {error ?? files.problem}
              </p>
            )}
          </div>
          <div className={`home-sky${clean ? " kyoto" : ""}`}>{clean ? <KyotoArt name="hero-learner" className="home-hero-art float-art" size={440} eager /> : <ObjectArt name={sky} alt="" className="home-object" />}</div>
        </section>

        {newOpen && (
          <form onSubmit={newNotebook} className="panel new-notebook rise">
            <div className="field">
              <label htmlFor="title">{t.newName}</label>
              <input id="title" name="title" type="text" placeholder={t.newPlaceholder} maxLength={80} required autoFocus />
            </div>
            <div className="actions">
              <button className="pill" type="submit">
                {t.create}
              </button>
              <button className="pill ghost" type="button" onClick={() => setNewOpen(false)}>
                {t.cancel}
              </button>
            </div>
          </form>
        )}

        <TrialCard />

        {personal !== null && (
          <section className="panel taku-opening rise" aria-labelledby="taku-opening">
            <span id="taku-opening" className="eyebrow">
              <Sparkles size={14} aria-hidden="true" /> {copy.personal.eyebrow}
            </span>
            <p className="lead">{personal.opening}</p>
            <div className="chips" role="group" aria-label={copy.personal.nextLabel}>
              {personal.suggestions.map((s) => (
                <button key={s.kind} type="button" className="chip" onClick={() => suggest(s)} disabled={busy}>
                  {s.label} <ArrowRight size={14} aria-hidden="true" />
                </button>
              ))}
            </div>
          </section>
        )}

        <section className="home-queue rise" aria-labelledby="home-queue">
          <h2 id="home-queue" className="sr-only">
            {t.queue.title}
          </h2>
          <StudyQueue notebooks={notebooks} due={due} now={now} />
          <Snapshot profile={profile} now={now} due={due} />
        </section>

        <div className="home-grid">
          {(lastNotebook !== undefined || lastChat !== undefined) && (
            <section className="panel continue rise" aria-labelledby="continue">
              <h2 id="continue">{t.continueTitle}</h2>
              <div className="continue-list">
                {lastNotebook !== undefined && (
                  <Link to={`/n/${lastNotebook._id}`} className="continue-item lift">
                    <span className="ct-icon">
                      <BookOpen size={18} aria-hidden="true" />
                    </span>
                    <span>
                      <b>{lastNotebook.title}</b>
                      <small>{t.sources(lastNotebook.sourceCount)}</small>
                    </span>
                    <ArrowRight size={18} aria-hidden="true" />
                  </Link>
                )}
                {lastChat !== undefined && (
                  <Link to={`/chat/${lastChat._id}`} className="continue-item lift">
                    <span className="ct-icon">
                      <MessageCircle size={18} aria-hidden="true" />
                    </span>
                    <span>
                      <b>{prettyPlain(lastChat.title)}</b>
                      <small>{copy.nav.chat}</small>
                    </span>
                    <ArrowRight size={18} aria-hidden="true" />
                  </Link>
                )}
              </div>
            </section>
          )}

          <section className="panel home-lab rise" aria-labelledby="home-lab">
            <div className="home-lab-head">
              <h2 id="home-lab">{t.labsTitle}</h2>
              <span className="ct-icon">
                <FlaskConical size={18} aria-hidden="true" />
              </span>
            </div>
            <p>{t.labsLine}</p>
            <div>
              <Link to="/labs" className="pill ghost small">
                {t.labsAction} <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </section>

          {firstRun !== undefined && !(firstRun.addedNotes && firstRun.asked && firstRun.madeCards) && (
            <section className="panel checklist rise" aria-labelledby="first-run">
              <h2 id="first-run">{copy.firstRun.title}</h2>
              <ol>
                {[
                  { done: firstRun.addedNotes, step: copy.firstRun.notes, go: () => setNewOpen(true) },
                  { done: firstRun.asked, step: copy.firstRun.ask, go: () => navigate("/chat") },
                  { done: firstRun.madeCards, step: copy.firstRun.cards, go: openCards },
                ].map(({ done, step, go }) => (
                  <li key={step.label} className={done ? "done" : undefined}>
                    <span className="status">
                      {done ? <Check size={18} aria-hidden="true" /> : <Circle size={18} aria-hidden="true" />}
                      <span className="status-label">{done ? copy.firstRun.done : copy.firstRun.todo}</span>
                    </span>
                    <span className="grow">
                      <b>{step.label}</b>
                      <small className="soft">{step.line}</small>
                    </span>
                    {!done && (
                      <button type="button" className="pill ghost small" aria-label={`${copy.firstRun.go}: ${step.label}`} onClick={go}>
                        {copy.firstRun.go}
                      </button>
                    )}
                  </li>
                ))}
              </ol>
              {pickFor !== null && (
                <div className="pick">
                  <b>{readyNotebooks.length === 0 ? t.needNotes : t.pickNotebook}</b>
                  <div className="chips">
                    {readyNotebooks.map((nb) => (
                      <Link key={nb._id} className="chip" to={`/n/${nb._id}?tab=tools&tool=${pickFor}`}>
                        {nb.title}
                      </Link>
                    ))}
                    <button type="button" className="chip" onClick={() => setPickFor(null)}>
                      {t.cancel}
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>

        <HomeClasses profile={profile} />

        <section className="home-section">
          <h2>{t.startersTitle}</h2>
          <div className="chips">
            {starters.map((s, i) => (
              <button key={s} type="button" className="chip rise" style={{ ["--i" as string]: i }} onClick={() => void ask(s)} disabled={busy}>
                <Sparkles size={14} aria-hidden="true" /> {prettyPlain(s)}
              </button>
            ))}
          </div>
        </section>

        <section className="home-section">
          <div className="row-between">
            <h2>{t.notebooksTitle}</h2>
            <Link to="/notebooks" className="link">
              {t.seeAll}
            </Link>
          </div>
          <div className="nb-row">
            {(notebooks ?? []).slice(0, 6).map((nb, i) => (
              <Link key={nb._id} to={`/n/${nb._id}`} className={`nb-card lift spotlight tone-${NB_TONES[i % NB_TONES.length]}`}>
                <span className="ct-icon">
                  <BookOpen size={18} aria-hidden="true" />
                </span>
                <b>{nb.title}</b>
                <small>{t.sources(nb.sourceCount)}</small>
              </Link>
            ))}
            <button type="button" className="nb-card new" onClick={() => setNewOpen(true)}>
              <Plus size={20} aria-hidden="true" /> {t.newNotebook}
            </button>
            {(notebooks ?? []).length === 0 && (
              <button type="button" className="nb-card new" onClick={() => void createSample({}).then((id) => navigate(`/n/${id}`))}>
                <Sparkles size={20} aria-hidden="true" /> {t.tiles.sample.title}
              </button>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
