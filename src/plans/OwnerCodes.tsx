import { useMutation, useQuery } from "convex/react";
import { Copy } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Navigate } from "react-router";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { CODE_PLANS, PLANS, type CodePlan } from "../../convex/plans/config";
import { errorText } from "../access";
import { AppShell } from "../components/Layout";
import { copy } from "../copy/en";

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

/**
 * The owner's access codes (/owner/codes, convex/plans/codes.ts): make a
 * code that gives a plan for some days to a number of people, see how many
 * have used each, copy it to share, and turn one off.
 */
export default function OwnerCodes() {
  const t = copy.codes.owner;
  const owner = useQuery(api.plans.codes.isOwner);
  const codes = useQuery(api.plans.codes.list, owner === true ? {} : "skip");
  const create = useMutation(api.plans.codes.create);
  const setActive = useMutation(api.plans.codes.setActive);
  const [code, setCode] = useState("");
  const [label, setLabel] = useState("");
  const [plan, setPlan] = useState<CodePlan>("standard");
  const [days, setDays] = useState("30");
  const [maxUses, setMaxUses] = useState("20");
  const [until, setUntil] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [bulk, setBulk] = useState("");
  const [bulkNote, setBulkNote] = useState<string | null>(null);
  if (owner === undefined) return <p className="app-loading">{copy.loading}</p>;
  if (owner !== true) return <Navigate to="/" replace />;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const expiresAt = until === "" ? undefined : new Date(`${until}T23:59:59`).getTime();
    void create({ code, label: label === "" ? code : label, plan, days: Number(days), maxUses: Number(maxUses), ...(expiresAt === undefined ? {} : { expiresAt }) })
      .then(() => {
        setCode("");
        setLabel("");
      })
      .catch((err: unknown) => setError(errorText(err, copy.errors.generic)));
  };
  // Lines copied from the codes sheet: CODE, plan, days, people, name (name optional).
  const addMany = async (e: FormEvent) => {
    e.preventDefault();
    setBulkNote(null);
    const lines = bulk.split(/\r?\n/).map((l) => l.trim()).filter((l) => l !== "");
    let made = 0;
    const problems: string[] = [];
    for (const line of lines) {
      const [rawCode = "", rawPlan = "", rawDays = "", rawPeople = "", ...rest] = line.split(/[,\t]/).map((x) => x.trim());
      const planKey = rawPlan.toLowerCase().replace(/\s+/g, "");
      const found = CODE_PLANS.find((p) => p === planKey || PLANS[p].name.toLowerCase().replace(/\s+/g, "") === planKey);
      if (found === undefined) {
        problems.push(`${rawCode}: ${t.badPlan}`);
        continue;
      }
      try {
        await create({ code: rawCode, label: rest.join(" ").trim() === "" ? rawCode : rest.join(" ").trim(), plan: found, days: Number(rawDays), maxUses: Number(rawPeople) });
        made += 1;
      } catch (err: unknown) {
        problems.push(`${rawCode}: ${errorText(err, copy.errors.generic)}`);
      }
    }
    setBulkNote([t.made(made), ...problems].join(" "));
    if (problems.length === 0) setBulk("");
  };
  const copyCode = (c: string) => {
    void navigator.clipboard.writeText(c).then(() => {
      setCopied(c);
      setTimeout(() => setCopied(null), 1500);
    });
  };

  return (
    <AppShell title={t.title}>
      <div className="page stack">
        <h1>{t.title}</h1>
        <p className="soft">{t.lead}</p>
        <form className="panel stack-tight" onSubmit={submit}>
          <h2>{t.newTitle}</h2>
          <div className="code-grid">
            <div className="field">
              <label htmlFor="oc-code">{t.code}</label>
              <input id="oc-code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="TAKUTESTER" required maxLength={32} autoCapitalize="characters" />
            </div>
            <div className="field">
              <label htmlFor="oc-label">{t.label}</label>
              <input id="oc-label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder={t.labelHint} maxLength={80} />
            </div>
            <div className="field">
              <label htmlFor="oc-plan">{t.plan}</label>
              <select id="oc-plan" value={plan} onChange={(e) => setPlan(e.target.value as CodePlan)}>
                {CODE_PLANS.map((p) => (
                  <option key={p} value={p}>
                    {PLANS[p].name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="oc-days">{t.days}</label>
              <input id="oc-days" type="number" min={1} max={365} value={days} onChange={(e) => setDays(e.target.value)} required />
            </div>
            <div className="field">
              <label htmlFor="oc-uses">{t.people}</label>
              <input id="oc-uses" type="number" min={1} max={10000} value={maxUses} onChange={(e) => setMaxUses(e.target.value)} required />
            </div>
            <div className="field">
              <label htmlFor="oc-until">{t.until}</label>
              <input id="oc-until" type="date" value={until} onChange={(e) => setUntil(e.target.value)} />
            </div>
          </div>
          {error !== null && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="pill">
            {t.make}
          </button>
        </form>

        <form className="panel stack-tight" onSubmit={(e) => void addMany(e)}>
          <h2>{t.bulkTitle}</h2>
          <p className="soft small-text">{t.bulkLead}</p>
          <label htmlFor="oc-bulk" className="sr-only">
            {t.bulkTitle}
          </label>
          <textarea id="oc-bulk" rows={5} value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder="TAKUTESTER687A, Standard, 30, 30, Main testers" />
          {bulkNote !== null && (
            <p className="notice" role="status">
              {bulkNote}
            </p>
          )}
          <button type="submit" className="pill ghost" disabled={bulk.trim() === ""}>
            {t.bulkGo}
          </button>
        </form>

        <section className="panel stack-tight">
          <h2>{t.listTitle}</h2>
          {codes === undefined ? (
            <p className="soft">{copy.loading}</p>
          ) : codes.length === 0 ? (
            <p className="soft">{t.none}</p>
          ) : (
            <ul className="code-list">
              {codes.map((c) => (
                <li key={c._id} className={c.active ? undefined : "is-off"}>
                  <div className="code-main">
                    <button type="button" className="code-chip" onClick={() => copyCode(c.code)} aria-label={t.copy(c.code)}>
                      {c.code} <Copy size={14} aria-hidden="true" />
                    </button>
                    {copied === c.code && <span className="soft small-text">{t.copied}</span>}
                    <span className="soft">{c.label}</span>
                  </div>
                  <span className="small-text">{t.summary(PLANS[c.plan].name, c.days, c.uses, c.maxUses, c.expiresAt === null ? null : DATE.format(c.expiresAt))}</span>
                  <button type="button" className="pill ghost small" onClick={() => void setActive({ codeId: c._id as Id<"accessCodes">, active: !c.active })}>
                    {c.active ? t.turnOff : t.turnOn}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </AppShell>
  );
}
