import { useConvexAuth } from "convex/react";
import { ArrowRight, CheckCircle2, Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { BrandMark } from "../components/BrandMark";
import { AppShell } from "../components/Layout";
import { copy } from "../copy/en";
import { getLabTheme, loadLabProgress, saveLabTheme, type LabTheme } from "../labs/progress";
import { LABS } from "../labs/registry";
import type { LabSlug, LabSubject } from "../labs/types";

function LabPreviewThumb({ slug }: { slug: LabSlug }) {
  switch (slug) {
    case "graph-explorer":
      return (
        <svg viewBox="0 0 280 124" aria-hidden="true">
          <line x1={20} y1={68} x2={260} y2={68} stroke="var(--thumb-grid)" strokeWidth={1.5} />
          <line x1={140} y1={14} x2={140} y2={112} stroke="var(--thumb-grid)" strokeWidth={1.5} />
          <path d="M 52 22 Q 140 124 228 22" fill="none" stroke="var(--thumb-honey)" strokeWidth={3} strokeLinecap="round" />
          <circle cx={90} cy={68} r={5} fill="var(--thumb-ok)" className="lab-anim-pulse" />
          <circle cx={190} cy={68} r={5} fill="var(--thumb-ok)" className="lab-anim-pulse" />
          <circle cx={140} cy={73} r={5.5} fill="var(--thumb-coral)" />
        </svg>
      );
    case "circle-theorems":
      return (
        <svg viewBox="0 0 280 124" aria-hidden="true">
          <circle cx={140} cy={62} r={44} fill="none" stroke="var(--thumb-ink)" strokeWidth={2.2} />
          <polygon points="103,86 177,86 150,19" fill="none" stroke="var(--thumb-honey)" strokeWidth={2.4} strokeLinejoin="round" />
          <polyline points="103,86 140,62 177,86" fill="none" stroke="var(--thumb-coral)" strokeWidth={2.2} strokeLinejoin="round" />
          <circle cx={140} cy={62} r={4.2} fill="var(--thumb-ink)" />
          <circle cx={150} cy={19} r={5} fill="var(--thumb-ok)" className="lab-anim-pulse" />
        </svg>
      );
    case "ray-optics":
      return (
        <svg viewBox="0 0 280 124" aria-hidden="true">
          <line x1={18} y1={62} x2={262} y2={62} stroke="var(--thumb-grid)" strokeWidth={1.5} />
          <path d="M 140 20 Q 152 62 140 104 Q 128 62 140 20 Z" fill="var(--thumb-honey)" fillOpacity={0.28} stroke="var(--thumb-ink)" strokeWidth={1.8} />
          <line x1={74} y1={62} x2={74} y2={34} stroke="var(--thumb-ink)" strokeWidth={3} strokeLinecap="round" />
          <polyline points="74,34 140,34 218,92" fill="none" stroke="var(--thumb-honey)" strokeWidth={2.4} className="lab-anim-ray" />
          <line x1={74} y1={34} x2={218} y2={92} stroke="var(--thumb-ok)" strokeWidth={2} className="lab-anim-ray" />
          <line x1={218} y1={62} x2={218} y2={92} stroke="var(--thumb-coral)" strokeWidth={2.6} strokeLinecap="round" />
        </svg>
      );
    case "ramp-forces":
      return (
        <svg viewBox="0 0 280 124" aria-hidden="true">
          <polygon points="62,102 222,102 62,38" fill="var(--thumb-honey)" fillOpacity={0.18} stroke="var(--thumb-ink)" strokeWidth={2.2} strokeLinejoin="round" />
          <g className="lab-anim-block">
            <rect x={92} y={42} width={28} height={20} rx={4} transform="rotate(21.8 106 52)" fill="var(--thumb-honey)" stroke="var(--thumb-ink)" strokeWidth={1.6} />
            <line x1={106} y1={52} x2={118} y2={22} stroke="var(--thumb-ok)" strokeWidth={2.2} strokeLinecap="round" />
            <line x1={106} y1={52} x2={84} y2={43} stroke="var(--thumb-coral)" strokeWidth={2.2} strokeLinecap="round" />
          </g>
        </svg>
      );
    case "acid-base-titration":
      return (
        <svg viewBox="0 0 280 124" aria-hidden="true">
          <rect x={74} y={16} width={12} height={50} fill="var(--thumb-honey)" fillOpacity={0.4} stroke="var(--thumb-ink)" strokeWidth={1.8} />
          <polygon points="73,74 87,74 102,106 58,106" fill="var(--thumb-ok)" fillOpacity={0.25} stroke="var(--thumb-ink)" strokeWidth={2} strokeLinejoin="round" />
          <line x1={138} y1={18} x2={138} y2={106} stroke="var(--thumb-grid)" strokeWidth={1.5} />
          <line x1={138} y1={106} x2={246} y2={106} stroke="var(--thumb-grid)" strokeWidth={1.5} />
          <path d="M 140 100 C 178 99 182 95 190 62 C 198 29 204 25 244 24" fill="none" stroke="var(--thumb-honey)" strokeWidth={2.8} strokeLinecap="round" />
          <circle cx={190} cy={62} r={5} fill="var(--thumb-coral)" className="lab-anim-ph" />
        </svg>
      );
    case "osmosis-diffusion":
      return (
        <svg viewBox="0 0 280 124" aria-hidden="true">
          <rect x={52} y={20} width={176} height={84} rx={10} fill="none" stroke="var(--thumb-ink)" strokeWidth={2} />
          <line x1={140} y1={24} x2={140} y2={100} stroke="var(--thumb-grid)" strokeWidth={2.5} strokeDasharray="6 6" />
          <g className="lab-anim-float-a">
            <circle cx={80} cy={48} r={4.2} fill="var(--thumb-ok)" />
            <circle cx={106} cy={78} r={4.2} fill="var(--thumb-ok)" />
            <circle cx={84} cy={84} r={4.2} fill="var(--thumb-ok)" />
            <circle cx={116} cy={44} r={4.2} fill="var(--thumb-ok)" />
          </g>
          <g className="lab-anim-float-b">
            <circle cx={176} cy={44} r={6.8} fill="var(--thumb-honey)" />
            <circle cx={204} cy={74} r={6.8} fill="var(--thumb-honey)" />
            <circle cx={166} cy={82} r={5.5} fill="var(--thumb-coral)" />
            <circle cx={192} cy={48} r={4.2} fill="var(--thumb-ok)" />
          </g>
        </svg>
      );
  }
}

export default function Labs() {
  const { isAuthenticated } = useConvexAuth();
  const [filter, setFilter] = useState<"all" | LabSubject>("all");
  const [progress, setProgress] = useState(() => loadLabProgress());
  const [labTheme, setLabTheme] = useState<LabTheme>(() => getLabTheme());
  const l = copy.labs;

  useEffect(() => {
    document.getElementById("prerender")?.remove();
    setProgress(loadLabProgress());
  }, []);

  const toggleTheme = () => {
    const next: LabTheme = labTheme === "dark" ? "light" : "dark";
    setLabTheme(next);
    saveLabTheme(next);
  };

  const visible = filter === "all" ? LABS : LABS.filter((lab) => lab.subject === filter);
  const completedCount = LABS.filter((lab) => (progress[lab.slug]?.length ?? 0) >= lab.challengeCount).length;
  const pct = Math.round((completedCount / LABS.length) * 100);

  const themeButton = (
    <button
      type="button"
      className="pill ghost small"
      onClick={toggleTheme}
      aria-label={labTheme === "dark" ? l.lightMode : l.darkMode}
      data-testid="hub-theme-toggle"
    >
      {labTheme === "dark" ? <Sun size={15} aria-hidden="true" /> : <Moon size={15} aria-hidden="true" />}
      <span className="hide-narrow">{labTheme === "dark" ? l.lightMode : l.darkMode}</span>
    </button>
  );

  const hubBody = (
    <>
      <section className="labs-hero">
        <div className="labs-hero-grid" aria-hidden="true" />
        <svg className="labs-hero-waves" viewBox="0 0 900 180" preserveAspectRatio="none" aria-hidden="true">
          <path className="labs-wave-a" d="M-40 120 Q 120 45 280 110 T 600 95 T 960 115" fill="none" strokeWidth={2} />
          <path className="labs-wave-b" d="M-40 90 Q 150 155 340 80 T 680 125 T 960 75" fill="none" strokeWidth={1.6} />
          <path className="labs-wave-c" d="M-40 142 Q 180 95 400 135 T 760 88 T 960 132" fill="none" strokeWidth={1.4} />
        </svg>

        <div className="labs-hero-inner">
          <div className="labs-head">
            <div className="labs-head-copy">
              <span className="labs-eyebrow">{l.studioEyebrow}</span>
              <h1>{l.title}</h1>
              <p>{l.subtitle}</p>
            </div>
            <div className="labs-progress" aria-label={l.hubProgress(completedCount, LABS.length)}>
              <div className="labs-progress-row">
                <span className="labs-progress-label">{l.hubProgress(completedCount, LABS.length)}</span>
              </div>
              <div className="labs-progress-track" aria-hidden="true">
                <div className="labs-progress-fill" style={{ width: `${Math.max(10, pct)}%` }} />
              </div>
            </div>
          </div>

          <div className="labs-filters" role="group" aria-label="Filter by subject">
            {(["all", "maths", "physics", "chemistry", "biology"] as const).map((sub) => (
              <button
                key={sub}
                type="button"
                className="labs-filter"
                aria-pressed={filter === sub}
                onClick={() => setFilter(sub)}
              >
                {l.subjects[sub]}
              </button>
            ))}
          </div>
        </div>
      </section>

      <main className="labs-hub-main" data-testid="labs-hub">
        <div className="labs-grid">
          {visible.map((lab) => {
            const solved = progress[lab.slug]?.length ?? 0;
            const allDone = solved >= lab.challengeCount;
            return (
              <Link key={lab.slug} to={`/labs/${lab.slug}`} className="lab-card lift spotlight">
                <div className="lab-card-thumb">
                  <LabPreviewThumb slug={lab.slug} />
                </div>
                <div className="lab-card-body">
                  <div className="lab-card-meta">
                    <span className="lab-card-subject">
                      <span className={`lab-sub-dot is-${lab.subject}`} aria-hidden="true" />
                      {l.subjects[lab.subject]}
                    </span>
                    <span className="lab-card-dur">{lab.duration}</span>
                  </div>
                  <h2>{lab.title}</h2>
                  <p>{lab.summary}</p>
                </div>
                <div className="lab-card-foot">
                  <span className={`lab-card-status${allDone ? " done" : ""}`}>
                    {allDone && <CheckCircle2 size={15} aria-hidden="true" />}
                    {allDone
                      ? l.doneBadge
                      : solved > 0
                        ? l.checksDone(solved, lab.challengeCount)
                        : l.challengesBadge(lab.challengeCount)}
                  </span>
                  <span className="lab-card-cta">
                    {l.openLab} <ArrowRight size={15} aria-hidden="true" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </main>
    </>
  );

  if (isAuthenticated) {
    return (
      <AppShell
        title={l.title}
        bar={
          <>
            <Link to="/" className="topbar-mark" aria-label={`${copy.appName}, ${copy.nav.home}`}>
              <BrandMark />
            </Link>
            <span className="topbar-title">{l.title}</span>
            <span className="spacer" />
            {themeButton}
          </>
        }
      >
        <div className="lab-studio lab-hub-studio lab-hub-in-shell" data-lab-theme={labTheme} data-testid="labs-hub-studio">
          {hubBody}
        </div>
      </AppShell>
    );
  }

  return (
    <div className="lab-studio lab-hub-studio" data-lab-theme={labTheme} data-testid="labs-hub-studio">
      <header className="topbar">
        <Link to="/" className="topbar-mark" aria-label={`${copy.appName}, ${copy.nav.home}`}>
          <BrandMark />
        </Link>
        <span className="labs-brand-word">{copy.appName}</span>
        <span className="spacer" />
        {themeButton}
        <Link to="/signin" className="pill small">
          {copy.landing.nav.signIn}
        </Link>
      </header>
      {hubBody}
    </div>
  );
}
