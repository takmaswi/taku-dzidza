import { useEffect } from "react";
import { Link } from "react-router";
import { Layout } from "../components/Layout";
import { copy } from "../copy/en";
import { PlanCards } from "./PlanCards";

/** The public pricing page (/pricing), linked from the landing header and footer. */
export default function Pricing() {
  const t = copy.plans;
  useEffect(() => {
    document.getElementById("prerender")?.remove();
  }, []);
  return (
    <Layout white>
      <div className="page stack pricing-page">
        <h1>{t.pricingTitle}</h1>
        <p className="lead soft">{t.pricingLead}</p>
        <PlanCards
          current={null}
          action={() => (
            <Link to="/signin?mode=signUp" className="pill">
              {t.signUp}
            </Link>
          )}
        />
        <p className="soft small-text">{t.pricingNote}</p>
      </div>
    </Layout>
  );
}
