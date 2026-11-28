import { useQuery } from "convex/react";
import { Award } from "lucide-react";
import { useEffect } from "react";
import { Link, useParams } from "react-router";
import { api } from "../../convex/_generated/api";
import { Layout } from "../components/Layout";
import { copy } from "../copy/en";
import { day } from "./format";
import { ShareButtons } from "./Share";

/** A badge's public page at /badge/<awardId>, made to be shared on LinkedIn (its preview image comes from the Worker). */
export default function BadgePage() {
  const t = copy.badges;
  const { awardId = "" } = useParams();
  const b = useQuery(api.market.badges.award, { awardId });
  useEffect(() => {
    document.getElementById("prerender")?.remove();
  }, []);
  useEffect(() => {
    if (b != null) document.title = t.pageTitle(b.holder, b.name);
  }, [b, t]);
  if (b === undefined) return <p className="app-loading">{copy.loading}</p>;
  return (
    <Layout>
      <div className="page-narrow stack badge-page">
        {b === null ? (
          <>
            <h1>{copy.publicPages.notFound}</h1>
            <p className="soft">{t.gone}</p>
          </>
        ) : (
          <>
            <span className="badge-medal" aria-hidden="true">
              <Award size={48} />
            </span>
            <span className="eyebrow">{t.eyebrow}</span>
            <h1>{b.name}</h1>
            <p className="lead">{t.earned(b.holder, day(b.earnedAt))}</p>
            <p className="soft">{b.line}</p>
            <ShareButtons path={`/badge/${awardId}`} text={t.shareText(b.name)} />
            {b.handle !== null && (
              <Link to={`/u/${b.handle}`} className="pill ghost">
                {t.seeProfile(b.holder)}
              </Link>
            )}
          </>
        )}
      </div>
    </Layout>
  );
}
