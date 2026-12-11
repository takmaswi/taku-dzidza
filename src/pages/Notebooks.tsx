import { useMutation, useQuery } from "convex/react";
import { BookOpen, FlaskConical, Plus, Sparkles } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { api } from "../../convex/_generated/api";
import { errorText } from "../access";
import { KyotoArt } from "../components/KyotoArt";
import { AppShell } from "../components/Layout";
import { useFirstView } from "../components/motion/hooks";
import { ObjectArt } from "../components/ObjectArt";
import { copy } from "../copy/en";
import { day } from "../market/format";

/** Card accents cycle through the four study tones, so a long list still has rhythm (src/styles/kyoto.css). */
const TONES = ["ultra", "honey", "matcha", "mist"] as const;

/**
 * Notebooks: the title in display type with the notebooks doodle floating on
 * the page beside it (never in a box), the actions, then every notebook.
 */
export default function Notebooks() {
  const t = copy.notebooks;
  const h = copy.home;
  // The grid rises in, 40 ms apart, the first time it is shown in a visit (docs/UI_RESCUE_PLAN.md section 7).
  const first = useFirstView("notebook-grid");
  const notebooks = useQuery(api.notebooks.notebooks.list);
  const create = useMutation(api.notebooks.notebooks.create);
  const createSample = useMutation(api.notebooks.sample.create);
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      const id = await create({ title: String(new FormData(event.currentTarget).get("title") ?? "") });
      navigate(`/n/${id}`);
    } catch (e) {
      setError(errorText(e, copy.errors.generic));
    }
  };

  return (
    <AppShell title={t.title}>
      <div className="page stack-lg notebooks-page">
        <div className="page-head nb-hero">
          <div className="nb-hero-text">
            {notebooks !== undefined && notebooks.length > 0 && <span className="eyebrow">{h.queue.label(notebooks.length, h.queue.all)}</span>}
            <h1>{t.title}</h1>
            <p className="soft lead">{t.lead}</p>
            <div className="actions">
              <button type="button" className="pill" onClick={() => setOpen(true)}>
                <Plus size={18} aria-hidden="true" /> {h.newNotebook}
              </button>
              <button type="button" className="pill ghost" onClick={() => void createSample({}).then((id) => navigate(`/n/${id}`))}>
                <Sparkles size={18} aria-hidden="true" /> {h.tiles.sample.title}
              </button>
              <Link to="/labs" className="pill ghost small" data-testid="notebooks-labs">
                <FlaskConical size={15} aria-hidden="true" /> {copy.nav.labs}
              </Link>
            </div>
          </div>
          <KyotoArt name="doodle-notebooks" className="nb-hero-art float-art" size={360} eager />
        </div>
        {open && (
          <form onSubmit={submit} className="panel stack rise new-notebook">
            <div className="field" style={{ margin: 0 }}>
              <label htmlFor="title">{h.newName}</label>
              <input id="title" name="title" type="text" enterKeyHint="done" placeholder={h.newPlaceholder} maxLength={80} required autoFocus />
            </div>
            {error !== null && <p className="error">{error}</p>}
            <div className="actions">
              <button className="pill" type="submit">
                {h.create}
              </button>
              <button className="pill ghost" type="button" onClick={() => setOpen(false)}>
                {h.cancel}
              </button>
            </div>
          </form>
        )}
        {notebooks !== undefined && notebooks.length === 0 && (
          <div className="panel empty-state rise">
            <ObjectArt name="open-book" alt="" size={132} />
            <p className="lead">{t.empty}</p>
          </div>
        )}
        <div className={`nb-grid${first ? " stagger-in" : ""}`}>
          {(notebooks ?? []).map((nb, i) => (
            <Link key={nb._id} to={`/n/${nb._id}`} className={`nb-card lift spotlight tone-${TONES[i % TONES.length]}`}>
              <span className="ct-icon">
                <BookOpen size={18} aria-hidden="true" />
              </span>
              <b>{nb.title}</b>
              <small>{h.sources(nb.sourceCount)}</small>
              {nb.bought !== null && <span className="tag">{nb.bought.kind === "buy" ? copy.market.bought : nb.bought.kind === "rent" ? copy.market.rentedUntil(day(nb.bought.endsAt ?? 0)) : copy.market.rentalEnded}</span>}
            </Link>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
