import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { PAID_PLANS, PLANS, type PaidPlan } from "../../convex/plans/config";
import { copy } from "../copy/en";

/** One price, from cents: $3, $10, $20. */
function price(cents: number): string {
  return `$${(cents / 100).toLocaleString("en", { maximumFractionDigits: 2 })}`;
}

/** What one plan includes, from convex/plans/config.ts, in plain words. */
function planFeatures(plan: "trial" | PaidPlan): string[] {
  const p = PLANS[plan].period;
  const f = copy.plans.features;
  if (plan === "trial") return [f.fast(p.fast), f.notebook, f.pages(p.pages), f.tools(p.tools)];
  return [
    f.smart(p.smart, plan === "weekly"),
    ...(p.deep > 0 ? [f.deep(p.deep)] : []),
    f.pages(p.pages),
    ...(p.audio > 0 ? [f.audio(p.audio)] : []),
    f.fastDaily,
  ];
}

/** The trial and the three paid plans side by side. `action` is the button under each paid plan. */
export function PlanCards({ current, action }: { current: string | null; action: (plan: PaidPlan) => ReactNode }) {
  const t = copy.plans;
  return (
    <div className="plan-grid">
      <section className={current === "trial" ? "panel plan-card is-current" : "panel plan-card"} aria-labelledby="plan-trial">
        <h2 id="plan-trial">{t.trialName}</h2>
        <p className="plan-price">{t.trialPrice}</p>
        <ul className="plan-list">
          {planFeatures("trial").map((line) => (
            <li key={line}>
              <Check size={16} aria-hidden="true" /> {line}
            </li>
          ))}
        </ul>
        <p className="soft small-text">{t.trialHow}</p>
      </section>
      {PAID_PLANS.map((plan) => (
        <section key={plan} className={current === plan ? "panel plan-card is-current" : "panel plan-card"} aria-labelledby={`plan-${plan}`}>
          <h2 id={`plan-${plan}`}>{PLANS[plan].name}</h2>
          <p className="plan-price">
            <b>{price(PLANS[plan].priceCents)}</b> {plan === "weekly" ? t.perWeek : t.perMonth}
          </p>
          <ul className="plan-list">
            {planFeatures(plan).map((line) => (
              <li key={line}>
                <Check size={16} aria-hidden="true" /> {line}
              </li>
            ))}
          </ul>
          {action(plan)}
        </section>
      ))}
    </div>
  );
}
