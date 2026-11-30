import { useMutation, useQuery } from "convex/react";
import { CircleCheck } from "lucide-react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import { METERS, PLANS, type Meter } from "../../convex/plans/config";
import { errorText } from "../access";
import { AppShell } from "../components/Layout";
import { copy } from "../copy/en";
import { AccessCodePanel } from "./AccessCode";
import { PlanCards } from "./PlanCards";

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" });

/**
 * The Upgrade screen (/upgrade): the learner's plan, what they have used of
 * it, the plans to choose from (a demo: no money moves) and any reward months
 * to use. Never money spent or tokens, only counts.
 */
export default function Upgrade() {
  const t = copy.plans;
  const status = useQuery(api.plans.gate.status);
  const subscribe = useMutation(api.plans.gate.subscribe);
  const claimReward = useMutation(api.plans.gate.useReward);
  const [error, setError] = useState<string | null>(null);
  const run = (p: Promise<unknown>) => {
    setError(null);
    void p.catch((e: unknown) => setError(errorText(e, copy.errors.generic)));
  };
  if (status === undefined) return <p className="app-loading">{copy.loading}</p>;

  return (
    <AppShell title={t.title}>
      <div className="page stack">
        <h1>{t.title}</h1>
        <AccessCodePanel />
        {!status.on ? (
          <>
            <p className="panel soft">{t.off}</p>
            {/* Plans are shown while closed, so testers see what each will cost. */}
            <PlanCards
              current={null}
              action={() => (
                <button type="button" className="pill ghost" disabled>
                  {t.soon}
                </button>
              )}
            />
            <p className="soft small-text">{t.soonLine}</p>
          </>
        ) : (
          <>
            <section className="panel stack-tight" aria-labelledby="plan-now">
              <span id="plan-now" className="eyebrow">
                {t.current}
              </span>
              {status.plan === null ? (
                <p className="lead">{status.message}</p>
              ) : (
                <>
                  <h2>{PLANS[status.plan].name}</h2>
                  {status.endsAt !== null && <p className="soft">{t.ends(DATE.format(status.endsAt))}</p>}
                  {status.queued.map((q) => (
                    <p key={q.startsAt} className="soft">
                      {t.startsLater(PLANS[q.plan].name, DATE.format(q.startsAt))}
                    </p>
                  ))}
                  <h3>{t.usedTitle}</h3>
                  <ul className="plan-used">
                    {METERS.filter((m: Meter) => status.limits[m] > 0 && m !== "notebooks").map((m) => (
                      <li key={m}>
                        <span>{t.meters[m]}</span>
                        <span className="plan-meter" aria-hidden="true">
                          <span style={{ width: `${Math.min(100, (status.used[m] / status.limits[m]) * 100)}%` }} />
                        </span>
                        <b>{t.usedLine(status.used[m], status.limits[m])}</b>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>

            {status.rewards.length > 0 && (
              <section className="panel stack-tight" aria-labelledby="plan-rewards">
                <h2 id="plan-rewards">{t.rewardsTitle}</h2>
                {status.rewards.map((r) => (
                  <div key={r._id} className="row-between">
                    <span>{t.reward(r.months)}</span>
                    {r.used ? (
                      <span className="status-chip">
                        <CircleCheck size={14} aria-hidden="true" /> {t.rewardUsed}
                      </span>
                    ) : (
                      <button type="button" className="pill small" onClick={() => run(claimReward({ rewardId: r._id }))}>
                        {t.useReward}
                      </button>
                    )}
                  </div>
                ))}
                <p className="soft small-text">{t.rewardHow}</p>
              </section>
            )}

            <PlanCards
              current={status.plan}
              action={(plan) =>
                status.plan === plan && status.source === "demo" ? (
                  <span className="status-chip">
                    <CircleCheck size={14} aria-hidden="true" /> {t.chosen}
                  </span>
                ) : status.checkout ? (
                  <button type="button" className="pill" onClick={() => run(subscribe({ plan }))}>
                    {t.choose}
                  </button>
                ) : (
                  <button type="button" className="pill ghost" disabled>
                    {t.soon}
                  </button>
                )
              }
            />
            <p className="soft small-text">{status.checkout ? t.demo : t.soonLine}</p>
            <p className="soft small-text">{t.sellLine}</p>
          </>
        )}
        {error !== null && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </div>
    </AppShell>
  );
}
