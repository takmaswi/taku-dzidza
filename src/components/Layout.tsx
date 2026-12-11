import { useQuery } from "convex/react";
import { BookOpen, ChartNoAxesColumn, FlaskConical, Home, Lock, Mail, MessageCircle, Store, UserPlus, X } from "lucide-react";
import { useEffect, useLayoutEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { api } from "../../convex/_generated/api";
import { useFlags } from "../classes/flags";
import { copy } from "../copy/en";
import { BrandMark, Lockup } from "./BrandMark";
import { OrbitRing } from "./motion/OrbitRing";
import { SlidingPill } from "./motion/SlidingPill";
import { SignedInContext } from "./signedIn";
import { lookPicked, markLookPicked } from "../theme";
import { ThemeWelcome } from "./ThemePicker";
import { ThemeToggle } from "./ThemeToggle";

/**
 * The frame of every page. Public pages: a light top bar with the lockup
 * (the landing page brings its own, through top).
 * Signed in pages: a full height shell that never scrolls (100dvh). A slim
 * icon rail on wide screens, a frosted top bar, and a bottom tab bar on
 * phones that hides while the learner types. Only the content pane scrolls.
 */
export function Layout({ children, top, bleed = false, white = false }: { children: ReactNode; top?: ReactNode; bleed?: boolean; white?: boolean }) {
  return (
    // white: the landing page and sign in, on plain white with yellow accents (src/styles/landing.css, "White public pages").
    <div className={white ? "public-shell pw" : "public-shell"}>
      {top ?? (
        <header className="public-top">
          <Link to="/" className="brand-link">
            <Lockup />
          </Link>
          <Link to="/contact" className="pill ghost small">
            <Mail size={16} aria-hidden="true" />
            {copy.menu.help}
          </Link>
        </header>
      )}
      {/* bleed: the landing page, whose sections run edge to edge and set their own width. */}
      <main className={bleed ? "public-main bleed" : "public-main"}>{children}</main>
    </div>
  );
}

/**
 * Marks <html> while the app shell is up: the page itself stops scrolling and the learner's look applies.
 * The signed in lab studio (src/labs/LabShell.tsx) uses it too, so a lab follows the chosen look.
 */
export function useAppShellMarker(on = true) {
  // Before paint, so the look never flips for a frame, and before src/theme.ts endBootShell sees the page.
  useLayoutEffect(() => {
    if (!on) return;
    const root = document.documentElement;
    root.dataset.shell = "app";
    delete root.dataset.boot;
    return () => {
      delete root.dataset.shell;
    };
  }, [on]);
}

type Tab = "home" | "chat" | "notebooks" | "progress" | "labs" | "market" | "settings";
export type LockedTab = "notebooks" | "progress" | "market" | "settings";

/**
 * A guest on /try (src/plans/GuestTry.tsx): the same rail and tab bar, where
 * Home and Ask Taku switch the guest's view and the rest carry a small lock
 * and open the sign up prompt.
 */
export type GuestNav = { tab: "home" | "chat"; onTab: (tab: "home" | "chat") => void; onLocked: (tab: LockedTab) => void };

type NavItem = { tab: Tab; to: string; label: string; short?: string; Icon: typeof Home; badge?: number; locked?: boolean; onClick?: () => void; orbit?: boolean };

/**
 * The last count each badge showed in this visit. The shell remounts on every page, so a badge only pops
 * (src/styles/motion.css, .badge.pop) when its number really changes, not each time a page opens.
 */
const lastBadge = new Map<string, number>();

function useBadgePop(key: string, count: number | undefined): number {
  const [pops, setPops] = useState(0);
  useEffect(() => {
    if (count === undefined) return;
    const before = lastBadge.get(key);
    lastBadge.set(key, count);
    if (before !== undefined && before !== count) setPops((n) => n + 1);
  }, [key, count]);
  return pops;
}

/**
 * One item of the rail or the phone dock. The active item holds the honey pill, which slides from the item
 * it left (SlidingPill, shared layout). Ask Taku wears the orbital ring: small around its icon on the rail,
 * a round honey button inside the ring on the dock.
 */
function NavEntry({ item, active, rail }: { item: NavItem; active: boolean; rail: boolean }) {
  const { to, label, short, Icon, badge, locked, onClick, orbit } = item;
  const pops = useBadgePop(`${rail ? "rail" : "dock"}-${item.tab}`, badge);
  const dockOrbit = orbit === true && !rail;
  const inner = (
    <>
      {rail && active && <SlidingPill id="rail-pill" />}
      {dockOrbit ? (
        <span className="nav-icon dock-orbit" aria-hidden="true">
          <OrbitRing />
          <span className="dock-core">
            <Icon size={22} />
          </span>
        </span>
      ) : (
        <span className="nav-icon" aria-hidden="true">
          {!rail && active && <SlidingPill id="dock-pill" />}
          {orbit === true && <OrbitRing className="rail-orbit" />}
          <Icon size={20} />
        </span>
      )}
      {rail ? <span>{short ?? label}</span> : (short ?? label)}
      {badge !== undefined && badge > 0 && (
        <span key={pops} className={pops > 0 ? "badge pop" : "badge"}>
          {badge}
        </span>
      )}
      {locked === true && <Lock size={11} className="nav-lock" aria-hidden="true" />}
    </>
  );
  const className = [active ? "active" : "", dockOrbit ? "dock-ask" : ""].join(" ").trim() || undefined;
  const name = locked === true ? `${label}, ${copy.guest.locked}` : short === undefined ? undefined : label;
  if (onClick !== undefined) {
    return (
      <button type="button" className={className} aria-current={active ? "page" : undefined} aria-label={name} onClick={onClick}>
        {inner}
      </button>
    );
  }
  return (
    <Link to={to} className={className} aria-current={active ? "page" : undefined} aria-label={name}>
      {inner}
    </Link>
  );
}

function activeTab(path: string): Tab | null {
  if (path === "/") return "home";
  if (path.startsWith("/chat")) return "chat";
  if (path.startsWith("/progress") || /^\/n\/[^/]+\/review/.test(path)) return "progress";
  if (path.startsWith("/labs")) return "labs";
  if (path.startsWith("/notebooks") || path.startsWith("/n/")) return "notebooks";
  if (path.startsWith("/market")) return "market";
  if (path.startsWith("/settings")) return "settings";
  return null;
}

/** tabs={false}: no phone tab bar, for the notebook and Ask Taku, where the conversation takes the screen. The mark still leads home. */
export function AppShell({ children, bar, title, scroll = "page", tabs = true, guest }: { children: ReactNode; bar?: ReactNode; title?: string; scroll?: "page" | "panes"; tabs?: boolean; guest?: GuestNav }) {
  useAppShellMarker();
  const me = useQuery(api.accounts.profiles.me);
  const ready = me?.profile != null && (me.profile.consentState === "not_needed" || me.profile.consentState === "given") && me.profile.styleChosen;
  const [now] = useState(() => Date.now());
  const due = useQuery(api.study.cards.dueCount, ready ? { now } : "skip");
  const { pathname } = useLocation();
  const n = copy.nav;
  const dueCount = due?.count;
  const name = me?.profile?.displayName ?? "";
  const flags = useFlags();
  // The marketplace shows only while MARKETPLACE_MODE lets this account in (convex/lib/features.ts).
  // Desktop rail always shows Labs. Phone tab bar keeps five tabs at most (Android and Apple guidance),
  // Ask Taku in the middle as a round honey button in its orbit: Labs fills slot 5 while Market is off, otherwise reached from Notebooks and Home.
  const baseSignedIn: NavItem[] = [
    { tab: "home", to: "/", label: n.home, Icon: Home },
    { tab: "notebooks", to: "/notebooks", label: n.notebooks, Icon: BookOpen },
    { tab: "chat", to: "/chat", label: n.chat, Icon: MessageCircle, orbit: true },
    { tab: "progress", to: "/progress", label: n.progress, Icon: ChartNoAxesColumn, badge: dueCount },
  ];
  const labsItem: NavItem = { tab: "labs", to: "/labs", label: n.labs, Icon: FlaskConical };
  const marketItem: NavItem = { tab: "market", to: "/market", label: copy.market.nav, short: copy.market.navShort, Icon: Store };
  const signedInRailItems: NavItem[] = [...baseSignedIn, labsItem, ...(flags.market ? [marketItem] : [])];
  const signedInTabItems: NavItem[] = [...baseSignedIn, flags.market ? marketItem : labsItem];
  const lock = (tab: LockedTab) => () => guest?.onLocked(tab);
  const guestItems: NavItem[] = [
    { tab: "home", to: "/try", label: n.home, Icon: Home, onClick: () => guest?.onTab("home") },
    { tab: "notebooks", to: "/try", label: n.notebooks, Icon: BookOpen, locked: true, onClick: lock("notebooks") },
    { tab: "chat", to: "/try", label: n.chat, Icon: MessageCircle, onClick: () => guest?.onTab("chat"), orbit: true },
    { tab: "progress", to: "/try", label: n.progress, Icon: ChartNoAxesColumn, locked: true, onClick: lock("progress") },
    { tab: "market", to: "/try", label: copy.market.nav, short: copy.market.navShort, Icon: Store, locked: true, onClick: lock("market") },
  ];
  const railItems = guest === undefined ? signedInRailItems : guestItems;
  const tabItems = guest === undefined ? signedInTabItems : guestItems;
  const nav = ready || guest !== undefined;
  const current = guest?.tab ?? activeTab(pathname);
  const railActive = railItems.findIndex((i) => i.tab === current);
  const tabActive = tabItems.findIndex((i) => i.tab === current);
  const [welcome, setWelcome] = useState(() => !lookPicked());
  const tabCount = { ["--tabs" as string]: tabItems.length } as CSSProperties;

  return (
    <div className="app">
      {nav && (
        <nav className="rail" aria-label="Main">
          <Link to="/" className="rail-mark" aria-label={`${copy.appName} ${copy.byline}`}>
            <BrandMark />
          </Link>
          <div className="rail-items">
            {railItems.map((item, i) => (
              <NavEntry key={item.tab} item={item} active={i === railActive} rail />
            ))}
          </div>
          <ThemeToggle className="icon-button rail-theme" />
          {guest !== undefined ? (
            <Link to="/signin?mode=signUp" className="avatar" aria-label={copy.guest.signUp} title={copy.guest.signUp}>
              <UserPlus size={18} aria-hidden="true" />
            </Link>
          ) : (
            <Link to="/settings" className="avatar" aria-label={`${name}, ${n.settings}`} title={name}>
              {name.slice(0, 1).toUpperCase()}
            </Link>
          )}
        </nav>
      )}
      <div className="app-col">
        <header className="topbar">
          {bar ?? (
            <>
              <Link to="/" className="topbar-mark" aria-label={`${copy.appName}, ${copy.nav.home}`}>
                <BrandMark />
              </Link>
              <span className="topbar-title">{title ?? copy.appName}</span>
              <span className="spacer" />
              <ThemeToggle className="icon-button bar-theme" />
              {guest !== undefined ? (
                // A guest always sees both ways in: sign in for someone back on a new device, sign up for someone new.
                <span className="guest-auth">
                  <Link to="/signin" className="pill ghost small" data-testid="guest-signin">
                    {copy.guest.signIn}
                  </Link>
                  <Link to="/signin?mode=signUp" className="pill small" data-testid="guest-signup">
                    {copy.guest.signUpShort}
                  </Link>
                </span>
              ) : ready ? (
                // Settings lives here on a phone, as the learner's initial, like most apps.
                <Link to="/settings" className="avatar bar-avatar" aria-label={`${name}, ${n.settings}`} title={n.settings} data-testid="bar-settings">
                  {name.slice(0, 1).toUpperCase()}
                </Link>
              ) : (
                <Link to="/contact" className="pill ghost small">
                  <Mail size={16} aria-hidden="true" />
                  <span className="hide-narrow">{copy.menu.help}</span>
                  <span className="sr-only show-narrow">{copy.menu.help}</span>
                </Link>
              )}
            </>
          )}
        </header>
        {ready && welcome && me?.profile != null && (
          <ThemeWelcome
            onDone={() => {
              markLookPicked();
              setWelcome(false);
            }}
          />
        )}
        <main className={`app-main${scroll === "panes" ? " panes" : ""}`}>
          <SignedInContext.Provider value={ready}>{children}</SignedInContext.Provider>
        </main>
        {nav && tabs && (
          <nav className="tabbar" aria-label="Main" style={tabCount}>
            {tabItems.map((item, i) => (
              <NavEntry key={item.tab} item={item} active={i === tabActive} rail={false} />
            ))}
          </nav>
        )}
      </div>
    </div>
  );
}

/** Focus mode: flashcards, practice papers and Scroll take the whole screen with the menus hidden, and a clear way out. */
export function FocusShell({ children, exitTo, title, dark = false }: { children: ReactNode; exitTo: string; title: string; dark?: boolean }) {
  useAppShellMarker();
  return (
    <div className={`focus${dark ? " focus-dark" : ""}`} data-testid="focus-mode">
      <header className="focus-bar">
        <Link to={exitTo} className="pill ghost small focus-exit">
          <X size={16} aria-hidden="true" /> {copy.focus.exit}
        </Link>
        <span className="focus-title">{title}</span>
      </header>
      <main className="focus-main">
        <SignedInContext.Provider value={true}>{children}</SignedInContext.Provider>
      </main>
    </div>
  );
}

