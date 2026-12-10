import { Suspense, useEffect } from "react";
import { Link, useParams } from "react-router";
import { Layout } from "../components/Layout";
import { copy } from "../copy/en";
import { findLab, LAB_COMPONENTS } from "../labs/registry";

export default function LabPage() {
  const { slug } = useParams();
  const meta = findLab(slug);

  useEffect(() => {
    document.getElementById("prerender")?.remove();
  }, []);

  if (meta === null) {
    return (
      <Layout>
        <div className="narrow stack">
          <h1>{copy.labs.title}</h1>
          <p className="soft">{copy.errors.generic}</p>
          <Link to="/labs" className="pill small">
            {copy.labs.backToHub}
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
