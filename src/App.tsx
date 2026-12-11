import { useAuthActions } from "@convex-dev/auth/react";
import { Authenticated, AuthLoading, Unauthenticated, useMutation, useQuery } from "convex/react";
import { lazy, Suspense, useEffect } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router";
import { api } from "../convex/_generated/api";
import type { Doc } from "../convex/_generated/dataModel";
import { canStudyState } from "./access";
import { storedJoinCode, useClearStoredJoin, useFlagsLoaded } from "./classes/flags";
import { copy } from "./copy/en";
import { applyTheme } from "./theme";
import { useTyping } from "./components/useTyping";
import { deviceId } from "./device";
import { GUEST_CHAT_KEY, GUEST_TOKEN_KEY } from "./plans/guestOpen";

const Landing = lazy(() => import("./pages/Landing"));
const SignIn = lazy(() => import("./pages/SignIn"));
const Setup = lazy(() => import("./pages/Setup"));
const Guardian = lazy(() => import("./pages/Guardian"));
const Onboarding = lazy(() => import("./pages/Onboarding"));
const Home = lazy(() => import("./pages/Home"));
const Settings = lazy(() => import("./pages/Settings"));
const Notebook = lazy(() => import("./pages/Notebook"));
const Chat = lazy(() => import("./pages/Chat"));
const Notebooks = lazy(() => import("./pages/Notebooks"));
const Output = lazy(() => import("./pages/Output"));
const Review = lazy(() => import("./pages/Review"));
const Contact = lazy(() => import("./pages/GetHelp"));
const Consent = lazy(() => import("./pages/Consent"));
const Legal = lazy(() => import("./pages/Legal"));
const Teach = lazy(() => import("./pages/teach/Teach"));
const ClassPage = lazy(() => import("./pages/teach/ClassPage"));
const MarkSheet = lazy(() => import("./pages/teach/MarkSheet"));
const LearnerClass = lazy(() => import("./pages/classes/LearnerClass"));
const SharedOutput = lazy(() => import("./pages/classes/LearnerClass").then((m) => ({ default: m.SharedOutput })));
const ClassWork = lazy(() => import("./pages/classes/ClassWork"));
const Join = lazy(() => import("./pages/classes/Join"));
const JoinSignedOut = lazy(() => import("./pages/classes/Join").then((m) => ({ default: m.JoinSignedOut })));
const Family = lazy(() => import("./pages/classes/Family"));
const OrgPage = lazy(() => import("./orgs/OrgPage"));
const OwnerOrgs = lazy(() => import("./orgs/OwnerOrgs"));
const OrgAdmin = lazy(() => import("./orgs/OrgAdmin"));
const Market = lazy(() => import("./market/Market"));
const ListingPage = lazy(() => import("./market/ListingPage"));
const Checkout = lazy(() => import("./market/Checkout"));
const Sell = lazy(() => import("./market/Sell"));
const SellerTerms = lazy(() => import("./market/SellerTerms"));
const OwnerMarket = lazy(() => import("./market/OwnerMarket"));
const PublicProfile = lazy(() => import("./market/PublicPages").then((m) => ({ default: m.PublicProfile })));
const BadgePage = lazy(() => import("./market/BadgePage"));
const Upgrade = lazy(() => import("./plans/Upgrade"));
const Pricing = lazy(() => import("./plans/Pricing"));
const GuestTry = lazy(() => import("./plans/GuestTry"));
const Progress = lazy(() => import("./pages/Progress"));
const Today = lazy(() => import("./pages/Today"));
const OwnerCodes = lazy(() => import("./plans/OwnerCodes"));
const PlanSheetHost = lazy(() => import("./plans/PlanPrompt").then((m) => ({ default: m.PlanSheetHost })));
const PendingCode = lazy(() => import("./plans/AccessCode").then((m) => ({ default: m.PendingCode })));
const PublicNotebook = lazy(() => import("./market/PublicPages").then((m) => ({ default: m.PublicNotebook })));
const Labs = lazy(() => import("./pages/Labs"));
const LabPage = lazy(() => import("./pages/LabPage"));

/**
 * Takudzidza routes. Public: "/", "/signin", "/contact" (and "/help", which goes there), "/privacy", "/terms",
 * "/pricing", the guest try page "/try" (only when the build opens it),
 * a seller's profile "/u/:handle", a notebook "/notes/:listingId" and
 * "/consent/:token" (a guardian's page, opened on their own phone). Signed in learners move
 * through setup, guardian consent (under 18), the optional onboarding, then
 * the app.
 */
export default function App() {
  useTyping();
  return (
    <Suspense fallback={<p className="app-loading">{copy.loading}</p>}>
      <Routes>
        <Route path="/contact" element={<Contact />} />
        <Route path="/help" element={<HelpRedirect />} />
        <Route path="/consent/:token" element={<Consent />} />
        <Route path="/privacy" element={<Legal page="privacy" />} />
        <Route path="/terms" element={<Legal page="terms" />} />
        <Route path="/pricing" element={<Pricing />} />
        <Route path="/try" element={<GuestTry />} />
        <Route path="/labs" element={<Labs />} />
        <Route path="/labs/:slug" element={<LabPage />} />
        <Route path="/u/:handle" element={<PublicProfile />} />
        <Route path="/notes/:listingId" element={<PublicNotebook />} />
        <Route path="/badge/:awardId" element={<BadgePage />} />
        <Route
          path="*"
          element={
            <>
              <AuthLoading>
                <p className="app-loading">{copy.loading}</p>
              </AuthLoading>
              <Unauthenticated>
                <Routes>
                  <Route path="/" element={<Landing />} />
                  <Route path="/signin" element={<SignIn />} />
                  <Route path="/join/:code" element={<JoinSignedOut />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Unauthenticated>
              <Authenticated>
                <SignedIn />
              </Authenticated>
            </>
          }
        />
      </Routes>
    </Suspense>
  );
}

/** The old Get help address keeps working: it goes to Contact us with its hash, so /help#safety still lands on the safety line. */
function HelpRedirect() {
  const { hash } = useLocation();
  return <Navigate to={`/contact${hash}`} replace />;
}

function SignedIn() {
  const me = useQuery(api.accounts.profiles.me);
  const { signOut } = useAuthActions();
  const profile = me?.profile ?? null;
  useEffect(() => {
    applyTheme(profile);
  }, [profile]);
  useEffect(() => {
    if (me === null) void signOut();
  }, [me, signOut]);
  useEffect(() => {
    document.getElementById("prerender")?.remove();
  }, []);
  if (me === undefined || me === null) return <p className="app-loading">{copy.loading}</p>;
  if (profile === null) return <Setup />;
  if (!canStudyState(profile.consentState)) return <Guardian state={profile.consentState} />;
  if (!profile.styleChosen) return <Onboarding profile={profile} />;
  return <AppRoutes profile={profile} email={me.email} />;
}

/** A chat started as a guest on /try becomes this learner's chat once they are in (convex/plans/guest.ts, claim), and opens. */
function useClaimGuestChat() {
  const claim = useMutation(api.plans.guest.claim);
  const navigate = useNavigate();
  useEffect(() => {
    const token = localStorage.getItem(GUEST_TOKEN_KEY);
    if (token === null) return;
    void claim({ token })
      .then((chatId) => {
        localStorage.removeItem(GUEST_TOKEN_KEY);
        localStorage.removeItem(GUEST_CHAT_KEY);
        if (chatId !== null) navigate(`/chat/${chatId}`, { replace: true });
      })
      .catch(() => undefined);
  }, [claim, navigate]);
}

function AppRoutes({ profile, email }: { profile: Doc<"profiles">; email: string }) {
  const flags = useFlagsLoaded();
  // Starts the trial on first visit, and tells the plan gate this device (convex/plans/gate.ts, start).
  const startPlan = useMutation(api.plans.gate.start);
  useEffect(() => {
    void startPlan({ device: deviceId() }).catch(() => undefined);
  }, [startPlan]);
  useClaimGuestChat();
  const { pathname } = useLocation();
  // With classes off there is no join page, so a waiting code is dropped.
  useClearStoredJoin(flags !== null && !flags.teacher);
  if (flags === null) return <p className="app-loading">{copy.loading}</p>;
  const joinCode = flags.teacher ? storedJoinCode() : null;
  const joinPath = joinCode === null ? null : `/join/${encodeURIComponent(joinCode)}`;
  if (joinPath !== null && pathname !== joinPath) return <Navigate to={joinPath} replace />;
  return (
    <>
    <PendingCode />
    <PlanSheetHost />
    <Routes>
      <Route path="/" element={<Home profile={profile} />} />
      <Route path="/owner/codes" element={<OwnerCodes />} />
      <Route path="/progress" element={<Progress profile={profile} />} />
      <Route path="/today" element={<Today profile={profile} />} />
      <Route path="/settings" element={<Settings profile={profile} email={email} />} />
      <Route path="/upgrade" element={<Upgrade />} />
      <Route path="/chat" element={<Chat profile={profile} />} />
      <Route path="/chat/:chatId" element={<Chat profile={profile} />} />
      <Route path="/notebooks" element={<Notebooks />} />
      <Route path="/n/:id" element={<Notebook profile={profile} />} />
      <Route path="/n/:id/o/:outputId" element={<Output profile={profile} />} />
      <Route path="/n/:id/review" element={<Review />} />
      {flags.teacher && (
        <>
          <Route path="/teach" element={<Teach />} />
          <Route path="/teach/:classId" element={<ClassPage />} />
          <Route path="/teach/:classId/a/:assignmentId" element={<MarkSheet />} />
          <Route path="/class/:classId" element={<LearnerClass />} />
          <Route path="/class/:classId/o/:outputId" element={<SharedOutput profile={profile} />} />
          <Route path="/class/:classId/a/:assignmentId" element={<ClassWork />} />
          <Route path="/join/:code" element={<Join />} />
          <Route path="/family" element={<Family />} />
          <Route path="/org/:organisationId" element={<OrgPage />} />
          <Route path="/org/:organisationId/admin" element={<OrgAdmin />} />
          <Route path="/owner/organisations" element={<OwnerOrgs />} />
        </>
      )}
      {flags.market && (
        <>
          <Route path="/market" element={<Market />} />
          <Route path="/market/l/:listingId" element={<ListingPage />} />
          <Route path="/market/checkout/:checkoutId" element={<Checkout />} />
          <Route path="/market/sell" element={<Sell />} />
          <Route path="/market/terms" element={<SellerTerms />} />
          <Route path="/owner/market" element={<OwnerMarket />} />
        </>
      )}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </>
  );
}
