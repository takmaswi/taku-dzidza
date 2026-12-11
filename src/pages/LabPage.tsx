import { Suspense, useEffect } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { Layout } from "../components/Layout";
import { copy } from "../copy/en";
import { safeFrom } from "../labs/links";
import { findLab, LAB_COMPONENTS } from "../labs/registry";

export default function LabPage() {
  const { slug } = useParams();
  const meta = findLab(slug);
  // The lab itself reads ?from= for its exit (LabShell); an unknown lab offers the same way back.
  const [params] = useSearchParams();
  const from = safeFrom(params.get("from"));

  useEffect(() => {
    document.getElementById("prerender")?.remove();
  }, []);

  if (meta === null) {
    return (
      <Layout>
        <div className="narrow stack">
          <h1>{copy.labs.title}</h1>
          <p className="soft">{copy.errors.generic}</p>
          <Link to={from ?? "/labs"} className="pill small">
            {from === null ? copy.labs.backToHub : copy.labs.backToFrom}
          </Link>
        </div>
      </Layout>
    );
  }

  const ActiveLab = LAB_COMPONENTS[meta.slug];
  return (
    <Suspense fallback={<p className="app-loading">{copy.loading}</p>}>
      <ActiveLab />
    </Suspense>
  );
}
