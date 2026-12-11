import { Plus } from "lucide-react";
import { copy } from "../copy/en";

/**
 * Questions about selling and sharing, in the app: what Takudzidza keeps, free notebooks, mixing, under 18s and payouts.
 * In a sheet (the Marketplace's Questions about selling) the sheet gives the title, so the heading is left out.
 */
export function MarketFaq({ heading = true }: { heading?: boolean }) {
  const t = copy.market;
  return (
    <section className="stack-tight market-faq" aria-labelledby={heading ? "market-faq-title" : undefined} aria-label={heading ? undefined : t.faqTitle}>
      {heading && <h2 id="market-faq-title">{t.faqTitle}</h2>}
      {t.faq.map((f) => (
        <details key={f.q} className="panel">
          <summary>
            {f.q} <Plus size={16} aria-hidden="true" />
          </summary>
          <p className="soft">{f.a}</p>
        </details>
      ))}
    </section>
  );
}
