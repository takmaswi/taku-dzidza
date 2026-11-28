import { useConvexAuth, useQuery } from "convex/react";
import { ArrowRight, Award, Star } from "lucide-react";
import { useEffect } from "react";
import { Link, useParams } from "react-router";
import { api } from "../../convex/_generated/api";
import type { PublicCard } from "../../convex/market/profiles";
import { Layout } from "../components/Layout";
import { MathText } from "../components/MathText";
import { copy } from "../copy/en";
import { dollars } from "./format";
import { ShareButtons } from "./Share";

/**
 * Public pages that open without an account (DECISIONS.md, 28 November 2026):
 * a seller's profile at /u/<handle> and a notebook at /notes/<listingId>.
 * Signed in, the notebook links to its marketplace page; signed out, to sign up.
 */

const SIGN_UP = "/signin?mode=signUp";

/** Drops the prerendered landing copy, which belongs to the home page only. */
function useNoLanding() {
  useEffect(() => {
    document.getElementById("prerender")?.remove();
  }, []);
}

function useTitle(title: string | null) {
  useEffect(() => {
    if (title !== null) document.title = title;
  }, [title]);
}

function starsText(stars: number | null, reviews: number): string {
  return stars === null ? copy.market.noReviews : copy.market.stars(stars, reviews);
}

export function PriceTag({ card }: { card: Pick<PublicCard, "free" | "from" | "freeChapters"> }) {
  const t = copy.market;
  return (
    <span className="listing-price">
      {card.free || card.from === 0 ? t.free : card.from === null ? "" : t.from(dollars(card.from))}
      {card.freeChapters > 0 && <small className="soft"> {t.freeChaptersTag(card.freeChapters)}</small>}
    </span>
  );
}

function NotFound() {
  const t = copy.publicPages;
  return (
    <Layout>
      <div className="page-narrow stack">
        <h1>{t.notFound}</h1>
        <p className="soft">{t.notFoundLine}</p>
        <Link to="/" className="pill">
          {t.home}
        </Link>
      </div>
    </Layout>
  );
}

export function PublicProfile() {
  useNoLanding();
  const t = copy.publicPages;
  const { handle = "" } = useParams();
  const p = useQuery(api.market.profiles.byHandle, { handle });
  useTitle(p == null ? null : t.profileTitle(p.name));
  if (p === undefined) return <p className="app-loading">{copy.loading}</p>;
  if (p === null) return <NotFound />;
  return (
    <Layout>
      <div className="page stack public-profile">
        <header className="stack-tight">
          <span className="eyebrow">{t.sellerEyebrow}</span>
          <h1>{p.name}</h1>
          <p>
            <Star size={15} aria-hidden="true" /> {starsText(p.rating.stars, p.rating.reviews)}. {copy.market.sales(p.sales)}
          </p>
          {p.bio !== "" && <p className="lead soft">{p.bio}</p>}
          {p.subjects.length > 0 && (
            <p className="small-text">
              <b>{t.subjects}</b> {p.subjects.join(", ")}
            </p>
          )}
          {p.institutions.length > 0 && (
            <p className="small-text">
              <b>{t.institutions}</b> {p.institutions.join(", ")}
            </p>
          )}
          {p.badges.length > 0 && (
            <ul className="badge-list" aria-label={copy.badges.title}>
              {p.badges.map((b) => (
                <li key={b.awardId}>
                  <Link to={`/badge/${b.awardId}`} className="tag badge-tag" title={b.line}>
                    <Award size={14} aria-hidden="true" /> {b.name}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <ShareButtons path={`/u/${p.handle}`} text={t.shareProfile(p.name)} />
        </header>
        <section aria-labelledby="pp-notes">
          <h2 id="pp-notes">{t.notebooks}</h2>
          {p.listings.length === 0 ? (
            <p className="soft">{t.noNotebooks}</p>
          ) : (
            <ul className="listing-cards">
              {p.listings.map((c) => (
                <li key={c._id}>
                  <Link to={`/notes/${c._id}`} className="listing-card">
                    <b>{c.title}</b>
                    <span className="soft small-text">{[c.subject, c.level, c.exam].filter((s) => s !== "").join(", ")}</span>
                    <span className="small-text">{starsText(c.stars, c.reviews)}</span>
                    <PriceTag card={c} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Layout>
  );
}

export function PublicNotebook() {
  useNoLanding();
  const t = copy.publicPages;
  const { listingId = "" } = useParams();
  const l = useQuery(api.market.profiles.listing, { listingId });
  const { isAuthenticated } = useConvexAuth();
  useTitle(l == null ? null : t.notebookTitle(l.title, l.author));
  if (l === undefined) return <p className="app-loading">{copy.loading}</p>;
  if (l === null) return <NotFound />;
  return (
    <Layout>
      <div className="page stack public-notebook">
        <header className="stack-tight">
          <span className="eyebrow">{l.free ? copy.market.freeTag : t.paidEyebrow}</span>
          <h1>{l.title}</h1>
          <p className="soft">{[l.subject, l.level, l.exam].filter((s) => s !== "").join(", ")}</p>
          <p>
            {l.handle === null ? copy.market.by(l.author) : <Link to={`/u/${l.handle}`}>{copy.market.by(l.author)}</Link>}. {starsText(l.stars, l.reviews)}. {copy.market.sales(l.sales)}
          </p>
          <PriceTag card={l} />
          <div className="actions">
            <Link to={isAuthenticated ? `/market/l/${l._id}` : SIGN_UP} className="pill">
              {isAuthenticated ? t.openInMarket : l.free ? t.signUpFree : t.signUpPaid} <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
          <ShareButtons path={`/notes/${l._id}`} text={t.shareNotebook(l.title)} />
        </header>
        <p className="listing-description">{l.description}</p>
        {l.previews.length > 0 && (
          <section className="stack-tight" aria-label={copy.market.preview}>
            <h2>{copy.market.preview}</h2>
            {l.previews.map((p) => (
              <figure key={`${p.title}-${p.page}`} className="preview-page">
                <figcaption className="soft small-text">{copy.market.previewPage(p.title, p.page)}</figcaption>
                <div className="reader-text">
                  <MathText text={p.text} />
                </div>
              </figure>
            ))}
          </section>
        )}
      </div>
    </Layout>
  );
}
