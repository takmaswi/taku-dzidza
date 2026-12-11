import { useQuery } from "convex/react";
import { ArrowRight, CircleHelp, Search, Star, Store } from "lucide-react";
import { useRef, useState } from "react";
import { Link } from "react-router";
import { MarketFaq } from "./MarketFaq";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { AppShell } from "../components/Layout";
import { Sheet } from "../components/ui";
import { copy } from "../copy/en";
import { dollars } from "./format";
import { COMMISSION_PERCENT, REFUND_DAYS, RENT_DAYS } from "../../convex/market/rules";

/**
 * The marketplace tab (docs/FIX_ROUND_2.md section 7): a pitch to sell notes
 * with the facts from convex/market/rules.ts, search and subjects to browse,
 * then the results or the Popular, New and For your exam sections. An empty
 * search or subject invites the learner to be its first seller. The questions
 * about selling open in a sheet from one small button at the bottom.
 */

type Card = { _id: Id<"listings">; title: string; subject: string; level: string; exam: string; author: string; sales: number; stars: number | null; reviews: number; from: number | null; free: boolean; freeChapters: number };

const PRICE_OPTIONS = [
  { value: "", label: copy.market.anyPrice },
  { value: "0", label: copy.market.free },
  { value: "200", label: copy.market.under("$2") },
  { value: "500", label: copy.market.under("$5") },
  { value: "1000", label: copy.market.under("$10") },
] as const;

export default function Market() {
  const t = copy.market;
  const [typed, setTyped] = useState("");
  const [text, setText] = useState("");
  const [price, setPrice] = useState("");
  const [offer, setOffer] = useState<"" | "buy" | "rent">("");
  const [stars, setStars] = useState("");
  const [faqOpen, setFaqOpen] = useState(false);
  // The subjects stay on screen during a search, so one tap goes back to browsing even when nothing matched.
  const subjectsSeen = useRef<string[]>([]);
  const data = useQuery(api.market.listings.browse, {
    ...(text.trim() === "" ? {} : { text }),
    ...(price === "" ? {} : { maxCents: Number(price) }),
    ...(offer === "" ? {} : { offer }),
    ...(stars === "" ? {} : { minStars: Number(stars) }),
  });
  return (
    <AppShell title={t.title}>
      <div className="page stack market">
        <div className="market-head">
          <h1>{t.title}</h1>
          <p className="soft">{t.line}</p>
        </div>
        <SellPitch />
        <form
          className="market-search"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            setText(typed);
            // On a touch screen the keyboard closes so the results show.
            if (window.matchMedia("(pointer: coarse)").matches) e.currentTarget.querySelector("input")?.blur();
          }}
        >
          <label htmlFor="market-search" className="sr-only">
            {t.search}
          </label>
          <input id="market-search" type="search" enterKeyHint="search" placeholder={t.searchShort} value={typed} onChange={(e) => setTyped(e.target.value)} />
          <button type="submit" className="pill small">
            <Search size={16} aria-hidden="true" /> {t.searchButton}
          </button>
        </form>
        {data != null && (
          <Subjects
            subjects={(subjectsSeen.current = mergeSubjects(subjectsSeen.current, subjectsOf(data)))}
            current={text}
            onPick={(s) => {
              setTyped(s);
              setText(s);
            }}
          />
        )}
        <div className="market-filters" role="group" aria-label={t.filters}>
          <label>
            <span className="sr-only">{t.price}</span>
            <select aria-label={t.price} value={price} onChange={(e) => setPrice(e.target.value)}>
              {PRICE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="sr-only">{t.offer}</span>
            <select aria-label={t.offer} value={offer} onChange={(e) => setOffer(e.target.value as "" | "buy" | "rent")}>
              <option value="">{t.anyOffer}</option>
              <option value="buy">{t.buyOnly}</option>
              <option value="rent">{t.rentOnly}</option>
            </select>
          </label>
          <label>
            <span className="sr-only">{t.rating}</span>
            <select aria-label={t.rating} value={stars} onChange={(e) => setStars(e.target.value)}>
              <option value="">{t.anyRating}</option>
              <option value="4">{t.stars4}</option>
            </select>
          </label>
        </div>
        {data === undefined && <p className="app-loading">{copy.loading}</p>}
        {data !== undefined && data.results !== null && (
          <section aria-label={t.results(data.results.length)}>
            <p className="soft small-text" role="status">
              {t.results(data.results.length)}
            </p>
            {data.results.length === 0 ? <FirstSeller subject={text.trim()} /> : <Cards cards={data.results} />}
          </section>
        )}
        {data !== undefined && data.results === null && (
          <>
            {data.fresh.length === 0 && <FirstSeller subject="" />}
            <Section title={t.forExam} cards={data.forExam} />
            <Section title={t.popular} cards={data.popular} />
            <Section title={t.fresh} cards={data.fresh} />
          </>
        )}
        <footer className="market-foot">
          <button type="button" className="pill ghost small" onClick={() => setFaqOpen(true)} aria-haspopup="dialog">
            <CircleHelp size={15} aria-hidden="true" /> {t.faqOpen}
          </button>
          <Link to="/market/terms" className="pill ghost small">
            {t.sellerTerms}
          </Link>
        </footer>
        {faqOpen && (
          <Sheet title={t.faqTitle} onClose={() => setFaqOpen(false)} testId="market-faq">
            <MarketFaq heading={false} />
          </Sheet>
        )}
      </div>
    </AppShell>
  );
}

/** The pitch to sell: what a seller keeps and when it is paid, all from convex/market/rules.ts and the payout rules. */
function SellPitch() {
  const t = copy.market;
  return (
    <section className="market-pitch" aria-labelledby="market-pitch">
      <div className="market-pitch-copy">
        <span className="eyebrow">{t.pitch.eyebrow}</span>
        <h2 id="market-pitch">{t.pitch.title}</h2>
        <ul className="market-pitch-facts">
          <li>{t.pitch.keep(100 - COMMISSION_PERCENT)}</li>
          <li>{t.pitch.paid(REFUND_DAYS)}</li>
          <li>{t.pitch.rent(...RENT_DAYS)}</li>
          <li>{t.pitch.free}</li>
        </ul>
      </div>
      <div className="market-pitch-actions">
        <Link to="/market/sell" className="pill">
          <Store size={17} aria-hidden="true" /> {t.sell}
        </Link>
        <Link to="/market/sell?share=free" className="pill ghost">
          {t.shareFree}
        </Link>
      </div>
    </section>
  );
}

/** Subjects that have notes listed now, to browse with one tap. */
function subjectsOf(data: { results: Card[] | null; popular: Card[]; fresh: Card[]; forExam: Card[] }): string[] {
  const seen = new Map<string, string>();
  for (const c of [...data.forExam, ...data.popular, ...data.fresh, ...(data.results ?? [])]) {
    const s = c.subject.trim();
    if (s !== "" && !seen.has(s.toLowerCase())) seen.set(s.toLowerCase(), s);
  }
  return [...seen.values()].slice(0, 10);
}

function mergeSubjects(before: string[], now: string[]): string[] {
  const all = [...before];
  for (const s of now) if (!all.some((b) => b.toLowerCase() === s.toLowerCase())) all.push(s);
  return all.slice(0, 10);
}

function Subjects({ subjects, current, onPick }: { subjects: string[]; current: string; onPick: (subject: string) => void }) {
  const t = copy.market;
  if (subjects.length === 0) return null;
  return (
    <div className="chips market-subjects" role="group" aria-label={t.bySubject}>
      <button type="button" className="chip" aria-pressed={current.trim() === ""} onClick={() => onPick("")}>
        {t.allSubjects}
      </button>
      {subjects.map((s) => (
        <button key={s} type="button" className="chip" aria-pressed={current.trim().toLowerCase() === s.toLowerCase()} onClick={() => onPick(s)}>
          {s}
        </button>
      ))}
    </div>
  );
}

/** Nothing listed for a search or a subject yet: an invitation to be its first seller. */
function FirstSeller({ subject }: { subject: string }) {
  const t = copy.market;
  return (
    <section className="panel market-first" aria-labelledby="market-first" data-testid="market-first">
      <h2 id="market-first">{subject === "" ? t.firstTitle : t.firstTitleFor(subject)}</h2>
      <p className="soft">{t.firstLine(100 - COMMISSION_PERCENT)}</p>
      <div className="actions">
        <Link to="/market/sell" className="pill">
          {t.firstAction} <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

function Section({ title, cards }: { title: string; cards: Card[] }) {
  if (cards.length === 0) return null;
  return (
    <section aria-label={title}>
      <h2>{title}</h2>
      <Cards cards={cards} />
    </section>
  );
}

function Cards({ cards }: { cards: Card[] }) {
  const t = copy.market;
  return (
    <ul className="listing-cards">
      {cards.map((c) => (
        <li key={c._id}>
          <Link to={`/market/l/${c._id}`} className="listing-card">
            <b>{c.title}</b>
            <span className="soft small-text">{[c.subject, c.level, c.exam].filter((s) => s !== "").join(", ")}</span>
            <span className="small-text">{t.by(c.author)}</span>
            <span className="listing-meta small-text">
              {c.stars !== null ? (
                <span>
                  <Star size={13} aria-hidden="true" /> {t.stars(c.stars, c.reviews)}
                </span>
              ) : (
                <span className="soft">{t.noReviews}</span>
              )}
              <span>{t.sales(c.sales)}</span>
            </span>
            {c.from !== null && <span className="listing-price">{c.free || c.from === 0 ? t.free : t.from(dollars(c.from))}</span>}
            {c.freeChapters > 0 && <span className="small-text">{t.freeChaptersTag(c.freeChapters)}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}
