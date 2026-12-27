import {
  BrowserRouter,
  Routes,
  Route,
  Outlet,
  useLocation,
  useNavigate,
  Navigate,
} from "react-router-dom";
import { useState, useEffect, useRef, lazy, Suspense } from "react";
import { ChevronsLeft, ChevronsRight, X } from "lucide-react";
import { AuthProvider } from "./auth/AuthProvider";
import { useAuth } from "./auth/AuthContext";
import { TestAccessProvider } from "./auth/TestAccessProvider";
import { useTestAccess } from "./auth/TestAccessContext";
import Sidebar from "./components/Sidebar";
import Footer from "./components/Footer";
import NotificationBell from "./components/NotificationBell";
import OfflineStatus, { InstallPrompt } from "./components/OfflineStatus";
import MobileBottomNav from "./components/MobileBottomNav";
import { featureFlags } from "./config/featureFlags";
import { ThemeProvider } from "./theme/ThemeProvider";
import { useDrawerFocus } from "./hooks/useDrawerFocus";
import LoadingState from "./components/LoadingState";
import { PublicProfileRoute } from "./pages/PublicProfile";
// Global stylesheets must stay imported here — the Phase 11 lazy-conversion
// accidentally dropped these two, which un-styled the entire app (caught by
// the user; jsdom tests and `vite build` cannot see a missing CSS import).
import "./App.css";
import "./hire-analysis.css";
// Route pages are code-split (Phase 11): each page becomes its own chunk that
// loads on first navigation, so the initial bundle carries only the shell,
// providers and guards. The <Suspense> around <Routes> renders <LoadingState />
// for the brief chunk-load. PublicProfileRoute stays a plain import: it is a
// named export, which React.lazy cannot consume directly.
const NotificationsPage = lazy(() => import("./pages/Notifications"));
const WeatherShareReportPage = lazy(() => import("./pages/WeatherShareReportPage"));
const AssessmentSessionSharePage = lazy(() => import("./pages/AssessmentSessionSharePage"));
const OfflinePage = lazy(() => import("./pages/OfflinePage"));
const PlayingAvailabilityPage = lazy(() => import("./pages/PlayingAvailabilityPage"));
const MyAvailabilityPage = lazy(() => import("./pages/MyAvailabilityPage"));
const Home = lazy(() => import("./pages/Home"));
const Skills = lazy(() => import("./pages/Skills"));
const SkillDetail = lazy(() => import("./pages/SkillDetail"));
const Drills = lazy(() => import("./pages/Drills"));
const DrillDetail = lazy(() => import("./pages/DrillDetail"));
const Videos = lazy(() => import("./pages/Videos"));
const Training = lazy(() => import("./pages/Training"));
const TrainingDetail = lazy(() => import("./pages/TrainingDetail"));
const TrainingFormPage = lazy(() => import("./pages/TrainingFormPage"));
const TrainingTemplates = lazy(() => import("./pages/TrainingTemplates"));
const TrainingTemplateFormPage = lazy(() => import("./pages/TrainingTemplateFormPage"));
const TrainingSeriesPage = lazy(() => import("./pages/TrainingSeries"));
const TrainingSeriesFormPage = lazy(() => import("./pages/TrainingSeriesFormPage"));
const TrainingSeriesDetail = lazy(() => import("./pages/TrainingSeriesDetail"));
const Schedule = lazy(() => import("./pages/Schedule"));
const LocationDetail = lazy(() => import("./pages/LocationDetail"));
const Tournaments = lazy(() => import("./pages/Tournaments"));
const TournamentDetail = lazy(() => import("./pages/TournamentDetail"));
const MyTournaments = lazy(() => import("./pages/MyTournaments"));
const Players = lazy(() => import("./pages/Players"));
const PlayerDetail = lazy(() => import("./pages/PlayerDetail"));
const CalculateSkillLevelPage = lazy(() => import("./pages/CalculateSkillLevelPage"));
const Coaches = lazy(() => import("./pages/Coaches"));
const People = lazy(() => import("./pages/People"));
const CoachDetail = lazy(() => import("./pages/CoachDetail"));
const Assessments = lazy(() => import("./pages/Assessments"));
const AssessmentDefinitions = lazy(() => import("./pages/AssessmentDefinitions"));
const AssessmentSessions = lazy(() => import("./pages/AssessmentSessions"));
const AssessmentSessionDetail = lazy(() => import("./pages/AssessmentSessionDetail"));
const RankingConsolidations = lazy(() => import("./pages/RankingConsolidations"));
const Groups = lazy(() => import("./pages/Groups"));
const GroupDetail = lazy(() => import("./pages/GroupDetail"));
const Messages = lazy(() => import("./pages/Messages"));
const Conversation = lazy(() => import("./pages/Conversation"));
const Organisations = lazy(() => import("./pages/Organisations"));
const OrganisationDetail = lazy(() => import("./pages/OrganisationDetail"));
const RankingConsolidationDetail = lazy(() => import("./pages/RankingConsolidationDetail"));
const ProfileEditPage = lazy(() => import("./pages/ProfileEditPage"));
const AdminUsers = lazy(() => import("./pages/AdminUsers"));
const AdminUserDetail = lazy(() => import("./pages/AdminUserDetail"));
const TournamentFormPage = lazy(() => import("./pages/TournamentFormPage"));
const SettingsDashboard = lazy(() => import("./pages/settings/SettingsDashboard"));
const Locations = lazy(() => import("./pages/settings/Locations"));
const LocationCreatePage = lazy(() => import("./pages/settings/LocationCreatePage"));
const LocationEditPage = lazy(() => import("./pages/settings/LocationEditPage"));
const SkillsSettings = lazy(() => import("./pages/settings/Skills"));
const SkillFormPage = lazy(() => import("./pages/settings/SkillFormPage"));
const DisciplinesSettings = lazy(() => import("./pages/settings/Disciplines"));
const DisciplineDetailSettings = lazy(() => import("./pages/settings/DisciplineDetail"));
const DisciplineFormPage = lazy(() => import("./pages/settings/DisciplineFormPage"));
const DrillsSettings = lazy(() => import("./pages/settings/Drills"));
const DrillFormPage = lazy(() => import("./pages/settings/DrillFormPage"));
const Logs = lazy(() => import("./pages/settings/Logs"));
const LogDetail = lazy(() => import("./pages/settings/LogDetail"));
const ConfigurationSettings = lazy(() => import("./pages/settings/ConfigurationSettings"));
const SystemLogs = lazy(() => import("./pages/settings/SystemLogs"));
const ApiHealth = lazy(() => import("./pages/settings/ApiHealth"));
const SubscriptionsSettings = lazy(() => import("./pages/settings/Subscriptions"));
const Subscribe = lazy(() => import("./pages/Subscribe"));
const Billing = lazy(() => import("./pages/Billing"));
const BillingReturn = lazy(() => import("./pages/BillingReturn"));
const OrganisationBilling = lazy(() => import("./pages/OrganisationBilling"));
const VideoCategoriesSettings = lazy(() => import("./pages/settings/VideoCategories"));
const CountryListSettings = lazy(() => import("./pages/settings/CountryList"));
const VideoTagsSettings = lazy(() => import("./pages/settings/VideoTags"));
const AnalysisPackagesSettings = lazy(() => import("./pages/settings/AnalysisPackages"));
const ContactMessagesSettings = lazy(() => import("./pages/settings/ContactMessages"));
const InvoicesSettings = lazy(() => import("./pages/settings/Invoices"));
const ContactMessageDetailPage = lazy(() => import("./pages/settings/ContactMessageDetail"));
const ContactPage = lazy(() => import("./pages/Contact"));
const VideosDetail = lazy(() => import("./pages/VideosDetail"));
const AnalysisListPage = lazy(() => import("./pages/AnalysisListPage"));
const AnalysisDetailPage = lazy(() => import("./pages/AnalysisDetailPage"));
const AnalysisFormPage = lazy(() => import("./pages/AnalysisFormPage"));
const HireAnalysisPage = lazy(() => import("./pages/HireAnalysisPage"));
const GuestAnalysisRequestPage = lazy(() => import("./pages/GuestAnalysisRequestPage"));
const MyAnalysisRequestsPage = lazy(() => import("./pages/MyAnalysisRequestsPage"));
const AnalysisRequestDetailPage = lazy(() => import("./pages/AnalysisRequestDetailPage"));
const AdminAnalysisRequestsPage = lazy(() => import("./pages/AdminAnalysisRequestsPage"));

const AccountPage = lazy(() => import("./pages/Account"));
const AccountDetail = lazy(() => import("./pages/AccountDetail"));
const IdentityPage = lazy(() => import("./pages/Identity"));
const PublicProfileEditPage = lazy(() => import("./pages/PublicProfileEditPage"));
const Login = lazy(() => import("./pages/Login"));
const Signup = lazy(() => import("./pages/Signup"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const VerifyEmail = lazy(() => import("./pages/VerifyEmail"));
const TestAccessPage = lazy(() => import("./pages/TestAccess"));

// Social pages (IDENTITY-277)
const Friends = lazy(() => import("./pages/Friends"));
const FriendRequests = lazy(() => import("./pages/FriendRequests"));
const Followers = lazy(() => import("./pages/Followers"));
const Following = lazy(() => import("./pages/Following"));
const BlockedAccounts = lazy(() => import("./pages/BlockedAccounts"));

/**
 * Private test-access gate: while the app is not authenticated for testing,
 * render ONLY the gate page — no app shell, no routes, no deep links.
 */
function TestAccessGate({ children }: { children: React.ReactNode }) {
  const { authenticated, verifying } = useTestAccess();
  if (!authenticated && !verifying) return <TestAccessPage />;
  return <>{children}</>;
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  const isAdmin = user?.roles?.includes("admin");
  if (!isAdmin) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function ManagerRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  const canManage = user?.roles?.some(
    (role) => role === "coach" || role === "curator" || role === "admin",
  );
  if (!canManage) return <Navigate to="/" replace />;
  return <>{children}</>;
}

/**
 * Platform-staff route (contact message inbox, IDENTITY-259).
 *
 * `curator` and `admin` are the platform-wide roles; organisation-level roles
 * live on memberships and are unrelated. This guard only keeps the UI honest —
 * the API authorises every request with ContactMessagePolicy.
 */
function PlatformStaffRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  const isPlatformStaff = user?.roles?.some(
    (role) => role === "curator" || role === "admin",
  );
  if (!isPlatformStaff) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function GroupCreatorRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  const canCreateGroups = user?.roles?.some(
    (role) =>
      role === "player" ||
      role === "coach" ||
      role === "curator" ||
      role === "admin",
  );
  if (!canCreateGroups) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function AuthenticatedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

/**
 * Remembers whether the whole desktop sidebar is folded to its icon rail.
 * Same convention as the per-group fold: localStorage, expanded default,
 * every failure falls back to expanded so navigation is never lost.
 */
const SIDEBAR_COLLAPSED_KEY = "bvb.sidebar.collapsed";

function readSidebarCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "true";
  } catch {
    return false;
  }
}

function writeSidebarCollapsed(collapsed: boolean) {
  try {
    window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(collapsed));
  } catch {
    // Remembering the fold is a convenience, never a requirement.
  }
}

function Layout() {
  const location = useLocation();
  const navigate = useNavigate();
  // The mobile sidebar closes on every navigation. Remembering which pathname
  // it was opened on makes that a derivation: as soon as the route changes the
  // stored pathname stops matching and the sidebar reads as closed, so no
  // state-syncing effect (and no cascading render) is needed.
  const [nav, setNav] = useState({ path: location.pathname, open: false });
  const sidebarOpen = nav.open && nav.path === location.pathname;
  const setSidebarOpen = (open: boolean) =>
    setNav({ path: location.pathname, open });
  // Refs for accessible drawer focus management (Phase 6): focus moves into
  // the drawer on open, is trapped while open, returns to the trigger on close.
  const sidebarRef = useDrawerFocus(sidebarOpen, () => setSidebarOpen(false));
  const menuToggleRef = useRef<HTMLButtonElement>(null);
  // Desktop-only whole-menu fold. Independent from the mobile drawer above:
  // the collapsed class only takes effect above the mobile breakpoint.
  const [menuCollapsed, setMenuCollapsed] =
    useState<boolean>(readSidebarCollapsed);
  const toggleMenuCollapsed = () =>
    setMenuCollapsed((previous) => {
      writeSidebarCollapsed(!previous);
      return !previous;
    });
  const CollapseIcon = menuCollapsed ? ChevronsRight : ChevronsLeft;
  // A persisted desktop icon-rail preference must not hide navigation groups
  // inside the full-width mobile drawer.
  const sidebarMenuCollapsed = menuCollapsed && !sidebarOpen;

  // Handle deep links for weather shares
  useEffect(() => {
    const handleDeepLink = (event: CustomEvent) => {
      const detail = event.detail as { type: string; token: string } | null;
      if (detail?.type === "weather-share" && detail.token) {
        navigate(`/weather/${detail.token}`);
      }
    };

    window.addEventListener("bvb-deep-link", handleDeepLink as EventListener);
    return () => {
      window.removeEventListener("bvb-deep-link", handleDeepLink as EventListener);
    };
  }, [navigate]);

  return (
    <div
      className={`app${menuCollapsed ? " sidebar-collapsed" : ""}${
        featureFlags.mobileLayoutEnabled ? "" : " mobile-layout-disabled"
      }`}
    >
      {featureFlags.mobileLayoutEnabled && <div className="mobile-header">
        <button
          type="button"
          className="mobile-menu-btn"
          ref={menuToggleRef}
          onClick={() => setSidebarOpen(!sidebarOpen)}
          aria-expanded={sidebarOpen}
          aria-controls="sidebar"
          aria-label={sidebarOpen ? "Close menu" : "Open menu"}
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <line x1="3" y1="6" x2="21" y2="6" />
            <line x1="3" y1="12" x2="21" y2="12" />
            <line x1="3" y1="18" x2="21" y2="18" />
          </svg>
        </button>
        <span className="mobile-logo">BVB Hub</span>
        <OfflineStatus />
        <NotificationBell />
      </div>}
      <aside
        className={`sidebar${sidebarOpen ? " open" : ""}`}
        id="sidebar"
        ref={sidebarRef}
      >
        <button
          type="button"
          className="sidebar-collapse-btn sidebar-collapse-btn--desktop"
          onClick={toggleMenuCollapsed}
          aria-expanded={!menuCollapsed}
          aria-controls="sidebar"
          aria-label={menuCollapsed ? "Expand menu" : "Collapse menu"}
          title={menuCollapsed ? "Expand menu" : "Collapse menu"}
        >
          <CollapseIcon aria-hidden="true" />
        </button>
        {featureFlags.mobileLayoutEnabled && (
          <button
            type="button"
            className="sidebar-collapse-btn sidebar-close-btn--mobile"
            onClick={() => setSidebarOpen(false)}
            aria-controls="sidebar"
            aria-label="Close menu"
            title="Close menu"
          >
            <X aria-hidden="true" />
          </button>
        )}
        <Sidebar
          menuCollapsed={sidebarMenuCollapsed}
          onExpandMenu={() => {
            if (sidebarMenuCollapsed) toggleMenuCollapsed();
          }}
        />
      </aside>
      {featureFlags.mobileLayoutEnabled && sidebarOpen && (
        <div
          className="sidebar-overlay open"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <main className="main">
        <Outlet />
        <Footer />
      </main>
      {featureFlags.mobileLayoutEnabled && <MobileBottomNav />}
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
    <TestAccessProvider>
      <BrowserRouter>
        <TestAccessGate>
          <AuthProvider>
            <Suspense fallback={<LoadingState />}>
            <Routes>
              <Route path="/weather/:publicToken" element={<WeatherShareReportPage />} />
              <Route path="/assessments/share/:shareToken" element={<AssessmentSessionSharePage />} />
              <Route element={<Layout />}>
                <Route path="/profiles/:slug" element={<PublicProfileRoute />} />
                <Route path="/test-access" element={<TestAccessPage />} />
                <Route path="/login" element={<Login />} />
                <Route path="/signup" element={<Signup />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route path="/verify-email" element={<VerifyEmail />} />
                <Route path="/" element={<Home />} />
                <Route path="/contact" element={<ContactPage />} />
                <Route path="/skills" element={<Skills />} />
                <Route path="/skills/:slug" element={<SkillDetail />} />
                <Route path="/drills" element={<Drills />} />
                <Route path="/drills/:slug" element={<DrillDetail />} />
                <Route path="/videos" element={<Videos />} />
                <Route path="/videos/:id" element={<VideosDetail />} />
                <Route path="/training" element={<Training />} />
                <Route
                  path="/training/new"
                  element={
                    <ManagerRoute>
                      <TrainingFormPage />
                    </ManagerRoute>
                  }
                />
                <Route
                  path="/training/:id/edit"
                  element={
                    <ManagerRoute>
                      <TrainingFormPage />
                    </ManagerRoute>
                  }
                />
                <Route
                  path="/training/templates"
                  element={
                    <ManagerRoute>
                      <TrainingTemplates />
                    </ManagerRoute>
                  }
                />
                <Route
                  path="/training/templates/new"
                  element={
                    <ManagerRoute>
                      <TrainingTemplateFormPage />
                    </ManagerRoute>
                  }
                />
                <Route
                  path="/training/templates/:id/edit"
                  element={
                    <ManagerRoute>
                      <TrainingTemplateFormPage />
                    </ManagerRoute>
                  }
                />
                <Route
                  path="/training/series"
                  element={
                    <ManagerRoute>
                      <TrainingSeriesPage />
                    </ManagerRoute>
                  }
                />
                <Route
                  path="/training/series/new"
                  element={
                    <ManagerRoute>
                      <TrainingSeriesFormPage />
                    </ManagerRoute>
                  }
                />
                <Route
                  path="/training/series/:id"
                  element={
                    <ManagerRoute>
                      <TrainingSeriesDetail />
                    </ManagerRoute>
                  }
                />
                <Route path="/training/:id" element={<TrainingDetail />} />
                <Route
                  path="/calendar"
                  element={<Navigate to="/training?view=calendar" replace />}
                />
                <Route path="/schedule" element={<Schedule />} />
                <Route path="/tournaments" element={<Tournaments />} />
                <Route
                  path="/my-tournaments"
                  element={
                    <AuthenticatedRoute>
                      <MyTournaments />
                    </AuthenticatedRoute>
                  }
                />
                <Route
                  path="/tournaments/new"
                  element={
                    <AuthenticatedRoute>
                      <TournamentFormPage />
                    </AuthenticatedRoute>
                  }
                />
                <Route path="/tournaments/:slug" element={<TournamentDetail />} />
                <Route
                  path="/tournaments/:slug/edit"
                  element={
                    <AuthenticatedRoute>
                      <TournamentFormPage />
                    </AuthenticatedRoute>
                  }
                />
                <Route
                  path="/players"
                  element={
                    <ManagerRoute>
                      <Players />
                    </ManagerRoute>
                  }
                />
                <Route
                  path="/players/:id/edit"
                  element={
                    <AuthenticatedRoute>
                      <ProfileEditPage kind="player" />
                    </AuthenticatedRoute>
                  }
                />
                <Route
                  path="/players/:id/calculate-skill-level"
                  element={
                    <AuthenticatedRoute>
                      <CalculateSkillLevelPage />
                    </AuthenticatedRoute>
                  }
                />
                <Route
                  path="/players/:id"
                  element={
                    <AuthenticatedRoute>
                      <PlayerDetail />
                    </AuthenticatedRoute>
                  }
                />
                <Route
                  path="/assessments"
                  element={
                    <ManagerRoute>
                      <Assessments />
                    </ManagerRoute>
                  }
                />
                <Route
                  path="/assessment-sessions"
                  element={
                    <ManagerRoute>
                      <AssessmentSessions />
                    </ManagerRoute>
                  }
                />
                <Route
                  path="/assessment-sessions/:id"
                  element={
                    <ManagerRoute>
                      <AssessmentSessionDetail />
                    </ManagerRoute>
                  }
                />
                <Route
                  path="/ranking-consolidations"
                  element={
                    <ManagerRoute>
                      <RankingConsolidations />
                    </ManagerRoute>
                  }
                />
                <Route
                  path="/ranking-consolidations/:id"
                  element={
                    <ManagerRoute>
                      <RankingConsolidationDetail />
                    </ManagerRoute>
                  }
                />
                <Route
                  path="/groups"
                  element={
                    <GroupCreatorRoute>
                      <Groups />
                    </GroupCreatorRoute>
                  }
                />
                <Route
                  path="/groups/:orgSlugGroupSlug"
                  element={
                    <AuthenticatedRoute>
                      <GroupDetail />
                    </AuthenticatedRoute>
                  }
                />
                {/* Playing availability (IDENTITY-293): the weekly timetable
                    for a group or an organisation. */}
                <Route
                  path="/groups/:orgSlugGroupSlug/availability"
                  element={
                    <AuthenticatedRoute>
                      <PlayingAvailabilityPage />
                    </AuthenticatedRoute>
                  }
                />
                <Route
                  path="/organisations/:id/availability"
                  element={
                    <AuthenticatedRoute>
                      <PlayingAvailabilityPage />
                    </AuthenticatedRoute>
                  }
                />
                {/* "My availability" hub: every group/organisation board the
                    account belongs to, selected Doodle-style from one page. */}
                <Route
                  path="/playing-availability"
                  element={
                    <AuthenticatedRoute>
                      <MyAvailabilityPage />
                    </AuthenticatedRoute>
                  }
                />
                {/* Private messaging (IDENTITY-291): the inbox and one thread. */}
                <Route
                  path="/messages"
                  element={
                    <AuthenticatedRoute>
                      <Messages />
                    </AuthenticatedRoute>
                  }
                />
                <Route
                  path="/messages/:slug"
                  element={
                    <AuthenticatedRoute>
                      <Conversation />
                    </AuthenticatedRoute>
                  }
                />
                <Route path="/organisations" element={<Organisations />} />
                <Route path="/organisations/:id" element={<OrganisationDetail />} />
                <Route
                  path="/organisations/:id/billing"
                  element={
                    <AuthenticatedRoute>
                      <OrganisationBilling />
                    </AuthenticatedRoute>
                  }
                />
                <Route
                  path="/assessment-definitions"
                  element={
                    <ManagerRoute>
                      <AssessmentDefinitions />
                    </ManagerRoute>
                  }
                />
                <Route
                  path="/coaches/:id/edit"
                  element={
                    <AuthenticatedRoute>
                      <ProfileEditPage kind="coach" />
                    </AuthenticatedRoute>
                  }
                />
                <Route
                  path="/coaches/:id"
                  element={
                    <AuthenticatedRoute>
                      <CoachDetail />
                    </AuthenticatedRoute>
                  }
                />
                <Route
                  path="/coaches"
                  element={
                    <ManagerRoute>
                      <Coaches />
                    </ManagerRoute>
                  }
                />
                <Route
                  path="/admin/users"
                  element={
                    <AdminRoute>
                      <AdminUsers />
                    </AdminRoute>
                  }
                />
                <Route
                  path="/admin/users/:id"
                  element={
                    <AdminRoute>
                      <AdminUserDetail />
                    </AdminRoute>
                  }
                />
                <Route
                  path="/tournaments/:slug/edit"
                  element={
                    <AuthenticatedRoute>
                      <TournamentFormPage />
                    </AuthenticatedRoute>
                  }
                />
                <Route
                  path="/settings"
                  element={
                    <AdminRoute>
                      <SettingsDashboard />
                    </AdminRoute>
                  }
                />
                <Route
                  path="/settings/subscriptions"
                  element={
                    <AdminRoute>
                      <SubscriptionsSettings />
                    </AdminRoute>
                  }
                />
                <Route
                  path="/locations"
                  element={
                    <AuthenticatedRoute>
                      <Locations />
                    </AuthenticatedRoute>
                  }
                />
                <Route
                  path="/locations/new"
                  element={
                    <AuthenticatedRoute>
                      <LocationCreatePage />
                    </AuthenticatedRoute>
                  }
                />
                <Route
                  path="/locations/:slug/edit"
                  element={
                    <AuthenticatedRoute>
                      <LocationEditPage />
                    </AuthenticatedRoute>
                  }
                />
                <Route
                  path="/locations/:slug"
                  element={
                    <AuthenticatedRoute>
                      <LocationDetail />
                    </AuthenticatedRoute>
                  }
                />
                <Route
                  path="/settings/skills"
                  element={
                    <AdminRoute>
                      <SkillsSettings />
                    </AdminRoute>
                  }
                />
                <Route
                  path="/settings/skills/new"
                  element={
                    <AdminRoute>
                      <SkillFormPage />
                    </AdminRoute>
                  }
                />
                <Route
                  path="/settings/skills/:slug/edit"
                  element={
                    <AdminRoute>
                      <SkillFormPage />
                    </AdminRoute>
                  }
                />
                <Route
                  path="/settings/disciplines"
                  element={
                    <AdminRoute>
                      <DisciplinesSettings />
                    </AdminRoute>
                  }
                />
                <Route
                  path="/settings/disciplines/new"
                  element={
                    <AdminRoute>
                      <DisciplineFormPage />
                    </AdminRoute>
                  }
                />
                <Route
                  path="/settings/disciplines/:slug/edit"
                  element={
                    <AdminRoute>
                      <DisciplineFormPage />
                    </AdminRoute>
                  }
                />
                <Route
                  path="/settings/disciplines/:slug"
                  element={
                    <AdminRoute>
                      <DisciplineDetailSettings />
                    </AdminRoute>
                  }
                />
                <Route
                  path="/settings/drills"
                  element={
                    <AdminRoute>
                      <DrillsSettings />
                    </AdminRoute>
                  }
                />
                <Route
                  path="/settings/drills/new"
                  element={
                    <AdminRoute>
                      <DrillFormPage />
                    </AdminRoute>
                  }
                />
                <Route
                  path="/settings/drills/:slug/edit"
                  element={
                    <AdminRoute>
                      <DrillFormPage />
                    </AdminRoute>
                  }
                />
                <Route
                  path="/settings/logs"
                  element={
                    <AdminRoute>
                      <Logs />
                    </AdminRoute>
                  }
                />
                <Route
                  path="/settings/logs/:id"
                  element={
                    <AdminRoute>
                      <LogDetail />
                    </AdminRoute>
                  }
                />
                <Route
                  path="/settings/configuration"
                  element={
                    <AdminRoute>
                      <ConfigurationSettings />
                    </AdminRoute>
                  }
                />
                <Route
                  path="/settings/system-logs"
                  element={
                    <AdminRoute>
                      <SystemLogs />
                    </AdminRoute>
                  }
                />
                <Route
                  path="/settings/api-health"
                  element={
                    <AdminRoute>
                      <ApiHealth />
                    </AdminRoute>
                  }
                />
                {/* Contact Messages inbox (IDENTITY-259): platform staff only.
                    The API remains authoritative for every request. */}
                <Route
                  path="/settings/contact-messages"
                  element={
                    <PlatformStaffRoute>
                      <ContactMessagesSettings />
                    </PlatformStaffRoute>
                  }
                />
                <Route
                  path="/settings/contact-messages/:id"
                  element={
                    <PlatformStaffRoute>
                      <ContactMessageDetailPage />
                    </PlatformStaffRoute>
                  }
                />
                {/* Invoice ledger (IDENTITY-265): the API allows admin/curator,
                    so the guard matches rather than the admin-only dashboard. */}
                <Route
                  path="/settings/invoices"
                  element={
                    <PlatformStaffRoute>
                      <InvoicesSettings />
                    </PlatformStaffRoute>
                  }
                />
                <Route
                  path="/settings/video-categories"
                  element={
                    <AdminRoute>
                      <VideoCategoriesSettings />
                    </AdminRoute>
                  }
                />
                <Route
                  path="/settings/countries"
                  element={
                    <AdminRoute>
                      <CountryListSettings />
                    </AdminRoute>
                  }
                />
                <Route
                  path="/settings/video-tags"
                  element={
                    <AdminRoute>
                      <VideoTagsSettings />
                    </AdminRoute>
                  }
                />
                {/* Analysis Packages (IDENTITY-265): admin-only CRUD for hire-analysis packages. */}
                <Route
                  path="/settings/analysis-packages"
                  element={
                    <AdminRoute>
                      <AnalysisPackagesSettings />
                    </AdminRoute>
                  }
                />
                <Route path="/account" element={<AccountPage />} />
                {/* Subscription pricing is public; billing settings require a session. */}
                <Route path="/subscribe" element={<Subscribe />} />
                <Route
                  path="/billing"
                  element={
                    <AuthenticatedRoute>
                      <Billing />
                    </AuthenticatedRoute>
                  }
                />
                <Route
                  path="/billing/return"
                  element={
                    <AuthenticatedRoute>
                      <BillingReturn />
                    </AuthenticatedRoute>
                  }
                />
                <Route
                  path="/notifications"
                  element={
                    <AuthenticatedRoute>
                      <NotificationsPage />
                    </AuthenticatedRoute>
                  }
                />
                <Route path="/accounts/:id" element={<AccountDetail />} />
                <Route path="/identity" element={<IdentityPage />} />
                <Route
                  path="/public-profile/edit"
                  element={<PublicProfileEditPage />}
                />
                {/* Social routes (IDENTITY-277) */}
                <Route
                  path="/people"
                  element={
                    <AuthenticatedRoute>
                      <People />
                    </AuthenticatedRoute>
                  }
                />
                <Route
                  path="/friends"
                  element={
                    <AuthenticatedRoute>
                      <Friends />
                    </AuthenticatedRoute>
                  }
                />
                <Route
                  path="/friend-requests"
                  element={
                    <AuthenticatedRoute>
                      <FriendRequests />
                    </AuthenticatedRoute>
                  }
                />
                <Route
                  path="/followers"
                  element={
                    <AuthenticatedRoute>
                      <Followers />
                    </AuthenticatedRoute>
                  }
                />
                <Route
                  path="/following"
                  element={
                    <AuthenticatedRoute>
                      <Following />
                    </AuthenticatedRoute>
                  }
                />
                <Route
                  path="/blocked"
                  element={
                    <AuthenticatedRoute>
                      <BlockedAccounts />
                    </AuthenticatedRoute>
                  }
                />
                <Route path="/analysis" element={<AnalysisListPage />} />
                <Route path="/analysis/new" element={<AnalysisFormPage />} />
                <Route path="/analysis/:id" element={<AnalysisDetailPage />} />
                <Route path="/analysis/:id/edit" element={<AnalysisFormPage />} />
                <Route path="/analyses" element={<AnalysisListPage />} />
                <Route path="/analyses/new" element={<AnalysisFormPage />} />
                <Route path="/analyses/:id" element={<AnalysisDetailPage />} />
                <Route path="/analyses/:id/edit" element={<AnalysisFormPage />} />
                <Route path="/hire-analysis" element={<HireAnalysisPage />} />
                {/* Analysis requests (IDENTITY-265): submitter list/detail and
                    the staff triage inbox linked from notifications. */}
                <Route
                  path="/my/analysis-requests"
                  element={
                    <AuthenticatedRoute>
                      <MyAnalysisRequestsPage />
                    </AuthenticatedRoute>
                  }
                />
                <Route
                  path="/analysis-requests/:id"
                  element={
                    <AuthenticatedRoute>
                      <AnalysisRequestDetailPage />
                    </AuthenticatedRoute>
                  }
                />
                <Route
                  path="/admin/analysis-requests"
                  element={
                    <PlatformStaffRoute>
                      <AdminAnalysisRequestsPage />
                    </PlatformStaffRoute>
                  }
                />
                {/* Notification target aliases (workflow_events.rb): staff and
                    coach bells deep-link with their own prefixes. Both render
                    the shared detail page, which authorises on the server. */}
                <Route
                  path="/admin/analysis-requests/:id"
                  element={
                    <PlatformStaffRoute>
                      <AnalysisRequestDetailPage />
                    </PlatformStaffRoute>
                  }
                />
                <Route
                  path="/coach/analysis-requests/:id"
                  element={
                    <AuthenticatedRoute>
                      <AnalysisRequestDetailPage />
                    </AuthenticatedRoute>
                  }
                />
                {/* Secure guest view linked from the confirmation email
                    (IDENTITY-265). Static segment wins over /analysis/:id. */}
                <Route path="/analysis/guest/:token" element={<GuestAnalysisRequestPage />} />
                <Route path="/offline" element={<OfflinePage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
            </Suspense>
            {featureFlags.pwaEnabled && <InstallPrompt />}
          </AuthProvider>
        </TestAccessGate>
      </BrowserRouter>
    </TestAccessProvider>
    </ThemeProvider>
  );
}
