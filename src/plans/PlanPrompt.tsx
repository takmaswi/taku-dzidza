import { useQuery } from "convex/react";
import { Sparkles, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router";
import { api } from "../../convex/_generated/api";
import { DAY_MS, PAID_PLANS, PLANS } from "../../convex/plans/config";
import { Beam } from "../components/motion/Beam";
import { Fold } from "../components/motion/Fold";
import { Sheet } from "../components/ui";
import { copy } from "../copy/en";
import { AccessCodePanel } from "./AccessCode";
import { openPlans, PLANS_EVENT } from "./planText";

export { isPlanText, openPlans } from "./planText";

/**
 * The plan prompt (30 November 2026). Learners use the app freely on their
 * trial; when they reach for something their plan does not include, or use
 * it up, a sheet rises with the reason, an access code box and the plans.
 * Anything can open it with openPlans; the sheet lives once in the app
 * (PlanSheetHost in src/App.tsx). Plan refusals from the server are spotted
 * by their words (convex/plans/config.ts, PLAN_MESSAGES), so errorText and
 * the chats open it without new message kinds.
 */

const TRIAL_CARD_KEY = "takudzidza-trial-card";

const shown = new Set<string>();

/** In a chat: the plan refusal that is the latest message opens the sheet once, and always offers a See plans button. */
export function PlanNudge({ id, text, latest }: { id: string; text: string; latest: boolean }) {
  useEffect(() => {
    if (!latest || shown.has(id)) return;
    shown.add(id);
    openPlans(text);
  }, [id, text, latest]);
  return (
    <button type="button" className="pill small" onClick={() => openPlans(text)}>
      <Sparkles size={15} aria-hidden="true" /> {copy.plans.seePlans}
    </button>
  );
}

function price(cents: number): string {
  return `$${(cents / 100).toLocaleString("en", { maximumFractionDigits: 2 })}`;
}

/** The sheet itself, mounted once. */
export function PlanSheetHost() {
  const [open, setOpen] = useState<{ reason: string | null } | null>(null);
  const status = useQuery(api.plans.gate.status, open === null ? "skip" : {});
  const t = copy.plans;
  useEffect(() => {
    const on = (e: Event) => setOpen({ reason: (e as CustomEvent<string | null>).detail });
    window.addEventListener(PLANS_EVENT, on);
    return () => window.removeEventListener(PLANS_EVENT, on);
  }, []);
  if (open === null) return null;
  const close = () => setOpen(null);
  const checkout = status?.checkout === true && status.on;
  return createPortal(
    <Sheet title={t.promptTitle} onClose={close} testId="plan-sheet">
      <div className="plan-sheet">
        <p className="lead">{open.reason ?? t.promptLead}</p>
        <AccessCodePanel />
        <ul className="plan-rows">
          {PAID_PLANS.map((p) => (
            <li key={p} className={p === "standard" ? "plan-row is-pick" : "plan-row"}>
              <div className="plan-row-text">
                <b>{PLANS[p].name}</b>
                <span className="soft">{t.rowLine[p]}</span>
              </div>
              <div className="plan-row-price">
                <b>{price(PLANS[p].priceCents)}</b>
                <small className="soft">{p === "weekly" ? t.perWeek : t.perMonth}</small>
              </div>
            </li>
          ))}
        </ul>
        {checkout ? (
          <Link to="/upgrade" className="pill auth-wide" onClick={close}>
            {t.choosePlan}
          </Link>
        ) : (
          <p className="soft small-text">{t.soonLine}</p>
        )}
        <div className="actions plan-sheet-actions">
          <Link to="/upgrade" className="pill ghost" onClick={close}>
            {t.fullPlans}
          </Link>
          <button type="button" className="pill ghost" onClick={close}>
            {copy.guest.prompt.later}
          </button>
        </div>
      </div>
    </Sheet>,
    document.body,
  );
}

/** Home: one slim line saying what the trial gives, with the code box and plans a tap away. Closing it folds it away (Fold). */
export function TrialCard() {
  const status = useQuery(api.plans.gate.status);
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(TRIAL_CARD_KEY) === "closed";
    } catch {
      return false;
    }
  });
  const [now] = useState(() => Date.now());
  const t = copy.plans;
  if (status === undefined || !status.on) return null;
  const hide = () => {
    try {
      localStorage.setItem(TRIAL_CARD_KEY, "closed");
    } catch {
      // Private browsing: it hides for this visit.
    }
    setHidden(true);
  };
  if (status.plan !== null && status.plan !== "trial") return null;
  const daysLeft = status.endsAt === null ? 0 : Math.max(1, Math.ceil((status.endsAt - now) / DAY_MS));
  const fastLeft = Math.max(0, status.limits.fast - status.used.fast);
  return (
    <Fold show={!hidden}>
      <section className="panel trial-card" aria-labelledby="trial-card">
        <div className="trial-text">
          <b id="trial-card">{status.plan === "trial" ? t.trialTitle(daysLeft) : t.noPlanTitle}</b>
          <span>{status.plan === "trial" ? t.trialLine(fastLeft) : status.message}</span>
        </div>
        <div className="trial-actions">
          <Link to="/upgrade#code" className="pill ghost small">
            {t.haveCode}
          </Link>
          <button type="button" className="pill small" onClick={() => openPlans()}>
            {t.seePlans}
            <Beam on />
          </button>
        </div>
        <button type="button" className="icon-button trial-close" aria-label={t.closeCard} onClick={hide}>
          <X size={16} aria-hidden="true" />
        </button>
      </section>
    </Fold>
  );
}
