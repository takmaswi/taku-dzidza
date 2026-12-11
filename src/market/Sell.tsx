import { useAction, useMutation, useQuery } from "convex/react";
import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { MAX_FREE_CHAPTERS, RENT_DAYS, sellerReceives } from "../../convex/market/rules";
import { errorText } from "../access";
import { AppShell } from "../components/Layout";
import { copy } from "../copy/en";
import { centsText, dollars, parseDollars } from "./format";
import { MarketFaq } from "./MarketFaq";
import { ShareButtons } from "./Share";

/** Selling notes (Step 9): becoming a seller, then listings made from the seller's notebooks and sent for approval. */
export default function Sell() {
  const t = copy.market;
  const me = useQuery(api.market.sellers.me);
  return (
    <AppShell title={t.sellTitle}>
      <div className="page-narrow stack">
        <Link to="/market" className="pill ghost small back-link">
          <ArrowLeft size={16} aria-hidden="true" /> {t.title}
        </Link>
        <h1>{t.sellTitle}</h1>
        <p className="soft">{t.sellLine}</p>
        {me !== undefined && <p className="notice">{t.cutLine(me.commissionPercent)}</p>}
        {me === undefined && <p className="app-loading">{copy.loading}</p>}
        {me?.minor === true && <p className="soft small-text">{me.seller !== null && !me.seller.payoutsAllowed ? t.minorPayoutsWaiting : t.minorSell}</p>}
        {me !== undefined && me.seller === null && <BecomeSeller />}
        {me?.seller != null && <ProfileEditor />}
        {me?.seller != null && <Listings commissionPercent={me.commissionPercent} />}
        <div className="actions">
          <Link to="/market/terms" className="pill ghost small">
            {t.readTerms}
          </Link>
        </div>
        <MarketFaq />
      </div>
    </AppShell>
  );
}

export function BecomeSeller() {
  const t = copy.market;
  const become = useMutation(api.market.sellers.become);
  const [realName, setRealName] = useState("");
  const [number, setNumber] = useState("");
  const [rights, setRights] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="panel stack"
      aria-label={t.becomeTitle}
      onSubmit={(e) => {
        e.preventDefault();
        void become({ realName, payoutNumber: number, rights }).catch((err: unknown) => setError(errorText(err, copy.errors.generic)));
      }}
    >
      <h2>{t.becomeTitle}</h2>
      <p className="soft small-text">{t.becomeLine}</p>
      <div className="field">
        <label htmlFor="seller-name">{t.realName}</label>
        <input id="seller-name" type="text" autoComplete="name" maxLength={80} value={realName} onChange={(e) => setRealName(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="seller-number">{t.payoutNumber}</label>
        <input id="seller-number" type="tel" inputMode="tel" autoComplete="tel" value={number} onChange={(e) => setNumber(e.target.value)} />
      </div>
      <label className="check-row">
        <input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} />
        <span>{t.rightsTick}</span>
      </label>
      <button type="submit" className="pill">
        {t.become}
      </button>
      {error !== null && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

const splitTags = (text: string): string[] => text.split(",").map((s) => s.trim()).filter((s) => s !== "");

/** The seller's public profile: public name (adults), bio, subjects and institutions (adults), with a link to share. */
function ProfileEditor() {
  const t = copy.market;
  const mine = useQuery(api.market.profiles.mine);
  const update = useMutation(api.market.profiles.update);
  const [draft, setDraft] = useState<{ displayName: string; bio: string; subjects: string; institutions: string } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (mine === undefined) return null;
  const form = draft ?? { displayName: mine.displayName ?? "", bio: mine.bio, subjects: mine.subjects.join(", "), institutions: mine.institutions.join(", ") };
  const set = (patch: Partial<typeof form>) => (setDraft({ ...form, ...patch }), setNote(null));
  return (
    <form
      className="panel stack"
      aria-label={t.profileTitle}
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        void update({ ...(mine.minor ? {} : { displayName: form.displayName }), bio: form.bio, subjects: splitTags(form.subjects), institutions: mine.minor ? [] : splitTags(form.institutions) })
          .then(() => (setDraft(null), setNote(t.profileSaved)))
          .catch((err: unknown) => setError(errorText(err, copy.errors.generic)));
      }}
    >
      <h2>{t.profileTitle}</h2>
      <p className="soft small-text">{mine.minor ? t.profileLineMinor : t.profileLine}</p>
      {mine.minor ? (
        <p>
          <b>{t.publicName}:</b> {mine.publicName}
        </p>
      ) : (
        <div className="field">
          <label htmlFor="seller-public-name">{t.publicName}</label>
          <input id="seller-public-name" type="text" maxLength={40} value={form.displayName} onChange={(e) => set({ displayName: e.target.value })} />
        </div>
      )}
      <div className="field">
        <label htmlFor="seller-bio">{t.bio}</label>
        <textarea id="seller-bio" rows={3} maxLength={300} value={form.bio} onChange={(e) => set({ bio: e.target.value })} />
      </div>
      <div className="field">
        <label htmlFor="seller-subjects">{t.subjectsField}</label>
        <input id="seller-subjects" type="text" value={form.subjects} onChange={(e) => set({ subjects: e.target.value })} />
      </div>
      {!mine.minor && (
        <div className="field">
          <label htmlFor="seller-institutions">{t.institutionsField}</label>
          <input id="seller-institutions" type="text" value={form.institutions} onChange={(e) => set({ institutions: e.target.value })} />
        </div>
      )}
      <div className="actions">
        <button type="submit" className="pill small">
          {t.saveProfile}
        </button>
        {mine.handle !== null && (
          <Link to={`/u/${mine.handle}`} className="pill small ghost">
            {t.viewProfile}
          </Link>
        )}
      </div>
      {mine.handle !== null && <ShareButtons path={`/u/${mine.handle}`} text={copy.publicPages.shareProfile(mine.publicName)} />}
      {note !== null && (
        <p className="notice" role="status">
          {note}
        </p>
      )}
      {error !== null && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

type Row = NonNullable<ReturnType<typeof useMine>>["listings"][number];
function useMine() {
  return useQuery(api.market.listings.mine);
}

function Listings({ commissionPercent }: { commissionPercent: number }) {
  const t = copy.market;
  const mine = useMine();
  const [adding, setAdding] = useState(false);
  if (mine === undefined) return <p className="app-loading">{copy.loading}</p>;
  return (
    <div className="stack">
      {mine.listings.map((l) => (
        <ListingRow key={l._id} listing={l} commissionPercent={commissionPercent} />
      ))}
      {adding ? (
        <ListingForm notebooks={mine.notebooks} commissionPercent={commissionPercent} onDone={() => setAdding(false)} />
      ) : (
        <button type="button" className="pill" onClick={() => setAdding(true)}>
          {t.newListing}
        </button>
      )}
    </div>
  );
}

type Pricing = "paid" | "free";
type Form = { notebookId: string; title: string; subject: string; level: string; exam: string; description: string; pricing: Pricing; freeChapters: number; previewCount: number; buy: string; d7: string; d30: string; d90: string };

function emptyForm(notebookId: string): Form {
  // "Share notes free" in the marketplace opens this form with free already chosen.
  const startFree = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("share") === "free";
  return { notebookId, title: "", subject: "", level: "", exam: "", description: "", pricing: startFree ? "free" : "paid", freeChapters: 0, previewCount: 1, buy: "", d7: "", d30: "", d90: "" };
}

function formOf(l: Row): Form {
  const free = l.pricing === "free";
  return { notebookId: "", title: l.title, subject: l.subject, level: l.level, exam: l.exam, description: l.description, pricing: l.pricing, freeChapters: l.freeChapters, previewCount: l.previewCount, buy: free ? "" : centsText(l.buyCents), d7: centsText(l.rentCents?.d7), d30: centsText(l.rentCents?.d30), d90: centsText(l.rentCents?.d90) };
}

type Prices = { pricing: Pricing; freeChapters: number; previewCount: number; buyCents?: number; rentCents?: { d7?: number; d30?: number; d90?: number } };

/** The form's prices as cents, or an error to show. A free listing sends no prices. */
function pricesOf(f: Form): Prices | string {
  if (f.pricing === "free") return { pricing: "free", freeChapters: 0, previewCount: f.previewCount };
  const buy = parseDollars(f.buy);
  const rent = { d7: parseDollars(f.d7), d30: parseDollars(f.d30), d90: parseDollars(f.d90) };
  if ([buy, rent.d7, rent.d30, rent.d90].some((n) => n !== undefined && Number.isNaN(n))) return copy.market.priceFormat;
  const rentCents = Object.fromEntries(Object.entries(rent).filter(([, c]) => c !== undefined));
  return { pricing: "paid", freeChapters: f.freeChapters, previewCount: f.previewCount, ...(buy === undefined ? {} : { buyCents: buy }), ...(Object.keys(rentCents).length === 0 ? {} : { rentCents }) };
}

/**
 * What the seller receives per sale, shown before publishing (DECISIONS.md,
 * 28 November 2026): the buy price, else the first rental price entered.
 */
function Receive({ form, percent }: { form: Form; percent: number }) {
  const t = copy.market;
  if (form.pricing === "free") return null;
  const first = [form.buy, form.d7, form.d30, form.d90].map(parseDollars).find((c): c is number => c !== undefined && !Number.isNaN(c) && c > 0);
  return (
    <p className="notice small-text" data-testid="seller-receives">
      {first === undefined ? t.receiveNone(percent) : t.receive(dollars(first), dollars(sellerReceives(first)), percent)}
    </p>
  );
}

function Fields({ form, set, prefix, percent }: { form: Form; set: (f: Form) => void; prefix: string; percent: number }) {
  const t = copy.market;
  const field = (key: "title" | "subject" | "level" | "exam", label: string) => (
    <div className="field">
      <label htmlFor={`${prefix}-${key}`}>{label}</label>
      <input id={`${prefix}-${key}`} type="text" value={form[key]} onChange={(e) => set({ ...form, [key]: e.target.value })} />
    </div>
  );
  return (
    <>
      {field("title", t.listingTitle)}
      {field("subject", t.subject)}
      {field("level", t.level)}
      {field("exam", t.exam)}
      <div className="field">
        <label htmlFor={`${prefix}-description`}>{t.description}</label>
        <textarea id={`${prefix}-description`} rows={4} maxLength={1200} value={form.description} onChange={(e) => set({ ...form, description: e.target.value })} />
      </div>
      <fieldset className="field pricing-choice">
        <legend>{t.pricing}</legend>
        {(["paid", "free"] as const).map((p) => {
          const o = p === "paid" ? t.pricingPaid : t.pricingFree;
          return (
            <label key={p} className="check-row">
              <input type="radio" name={`${prefix}-pricing`} checked={form.pricing === p} onChange={() => set({ ...form, pricing: p })} />
              <span>
                <b>{o.name}</b>
                <br />
                <span className="soft small-text">{o.line}</span>
              </span>
            </label>
          );
        })}
      </fieldset>
      <div className="field">
        <label htmlFor={`${prefix}-preview`}>{t.previewCount}</label>
        <select id={`${prefix}-preview`} value={form.previewCount} onChange={(e) => set({ ...form, previewCount: Number(e.target.value) })}>
          {[0, 1, 2, 3].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </div>
      {form.pricing === "paid" && (
        <>
          <div className="field">
            <label htmlFor={`${prefix}-free`}>{t.freeChapters}</label>
            <select id={`${prefix}-free`} value={form.freeChapters} onChange={(e) => set({ ...form, freeChapters: Number(e.target.value) })}>
              {Array.from({ length: MAX_FREE_CHAPTERS + 1 }, (_, n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <span className="soft small-text">{t.freeChaptersLine}</span>
          </div>
          <div className="field">
            <label htmlFor={`${prefix}-buy`}>{t.buyPrice}</label>
            <input id={`${prefix}-buy`} type="text" inputMode="decimal" value={form.buy} onChange={(e) => set({ ...form, buy: e.target.value })} />
          </div>
          {RENT_DAYS.map((days) => {
            const key = `d${days}` as "d7" | "d30" | "d90";
            return (
              <div className="field" key={days}>
                <label htmlFor={`${prefix}-${key}`}>{t.rentPrice(days)}</label>
                <input id={`${prefix}-${key}`} type="text" inputMode="decimal" value={form[key]} onChange={(e) => set({ ...form, [key]: e.target.value })} />
              </div>
            );
          })}
          <p className="soft small-text">{t.blankNotOffered}</p>
          <Receive form={form} percent={percent} />
        </>
      )}
      <p className="small-text not-allowed">{t.notAllowed}</p>
    </>
  );
}

function ListingForm({ notebooks, commissionPercent, onDone }: { notebooks: { _id: Id<"notebooks">; title: string }[]; commissionPercent: number; onDone: () => void }) {
  const t = copy.market;
  const create = useMutation(api.market.listings.create);
  const [form, setForm] = useState<Form>(() => emptyForm(notebooks[0]?._id ?? ""));
  const [error, setError] = useState<string | null>(null);
  if (notebooks.length === 0) return <p className="soft">{t.noNotebooks}</p>;
  return (
    <form
      className="panel stack"
      aria-label={t.newListing}
      onSubmit={(e) => {
        e.preventDefault();
        const prices = pricesOf(form);
        if (typeof prices === "string") return setError(prices);
        void create({ notebookId: form.notebookId as Id<"notebooks">, title: form.title, subject: form.subject, level: form.level, exam: form.exam, description: form.description, ...prices })
          .then(onDone)
          .catch((err: unknown) => setError(errorText(err, copy.errors.generic)));
      }}
    >
      <h2>{t.newListing}</h2>
      <div className="field">
        <label htmlFor="l-notebook">{t.fromNotebook}</label>
        <select id="l-notebook" value={form.notebookId} onChange={(e) => setForm({ ...form, notebookId: e.target.value })}>
          {notebooks.map((n) => (
            <option key={n._id} value={n._id}>
              {n.title}
            </option>
          ))}
        </select>
      </div>
      <Fields form={form} set={setForm} prefix="new" percent={commissionPercent} />
      <button type="submit" className="pill">
        {t.create}
      </button>
      {error !== null && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

function ListingRow({ listing: l, commissionPercent }: { listing: Row; commissionPercent: number }) {
  const t = copy.market;
  const edit = useMutation(api.market.listings.edit);
  const setOpen = useMutation(api.market.listings.setOpen);
  const submit = useAction(api.market.publish.submit);
  const [form, setForm] = useState<Form>(() => formOf(l));
  const [rights, setRights] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fail = (err: unknown) => setError(errorText(err, copy.errors.generic));
  const live = l.status === "live";
  const words = { title: form.title, subject: form.subject, level: form.level, exam: form.exam, description: form.description };
  const save = async (): Promise<boolean> => {
    const prices = pricesOf(form);
    if (typeof prices === "string") {
      setError(prices);
      return false;
    }
    await edit({ listingId: l._id, ...words, ...prices });
    return true;
  };
  const send = () => {
    setBusy(true);
    setError(null);
    setNote(t.sending);
    void save()
      .then(async (ok) => {
        if (!ok) return setNote(null);
        const r = await submit({ listingId: l._id, rights, ...(live ? { details: words } : {}) });
        if (r.ok) setNote(t.sent);
        else {
          setNote(null);
          setError(r.message);
        }
      })
      .catch((err: unknown) => {
        setNote(null);
        fail(err);
      })
      .finally(() => setBusy(false));
  };
  return (
    <section className="panel stack" aria-label={l.title} data-testid="seller-listing">
      <div className="row-between">
        <h2>{l.title}</h2>
        <span className="tag">{l.waiting ? t.waiting : l.closed ? t.closed : t.statuses[l.status]}</span>
      </div>
      <p className="soft small-text">
        {l.version > 0 ? `${t.version(l.version)}. ` : ""}
        {t.salesCount(l.sales)}
        {l.adultsOnly ? `. ${t.adultsOnly}` : ""}
      </p>
      {l.note !== null && (
        <p className="notice" role="status">
          {l.note}
        </p>
      )}
      {l.status !== "removed" && (
        <>
          <Fields form={form} set={setForm} prefix={l._id} percent={commissionPercent} />
          {live && <p className="soft small-text">{t.newWords}</p>}
          <div className="actions">
            <button type="button" className="pill small ghost" disabled={busy} onClick={() => void save().catch(fail)}>
              {t.save}
            </button>
          </div>
          <label className="check-row">
            <input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} />
            <span>{t.rightsTick}</span>
          </label>
          <div className="actions">
            <button type="button" className="pill" disabled={busy || l.publishing} onClick={send}>
              {live ? t.submitNew : t.submit}
            </button>
            {live && (
              <button type="button" className="pill small ghost" onClick={() => void setOpen({ listingId: l._id, open: l.closed }).catch(fail)}>
                {l.closed ? t.sellAgain : t.stopSelling}
              </button>
            )}
          </div>
        </>
      )}
      {note !== null && (
        <p className="notice" role="status">
          {note}
        </p>
      )}
      {error !== null && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
