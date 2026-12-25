import { useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  ChevronDown,
  LogIn,
  LogOut,
  ShieldOff,
  Undo2,
  UserCog,
} from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import {
  homeLink,
  navGroups,
  userGroup,
  tournamentsLink,
  hireAnalysisLink,
  contactLink,
  peopleLink,
  type SidebarLink,
} from "./nav-config";
import { useTestAccess } from "../auth/TestAccessContext";
import NotificationBell from "./NotificationBell";
import FriendRequestBadge from "./FriendRequestBadge";
import MessagesBadge from "./MessagesBadge";
import AppearanceToggle from "./AppearanceToggle";

/**
 * Remembers which groups were folded away. Storage can be unavailable (private
 * mode) or hold something we did not write, and neither case may cost the user
 * their navigation, so every failure falls back to the expanded default.
 */
const STORAGE_KEY = "bvb.sidebar.collapsed-groups";

type CollapsedGroups = Record<string, boolean>;

function readCollapsedGroups(): CollapsedGroups {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (!stored) return {};

    const parsed: unknown = JSON.parse(stored);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      return {};

    const collapsed: CollapsedGroups = {};
    for (const [id, value] of Object.entries(
      parsed as Record<string, unknown>,
    )) {
      if (typeof value === "boolean") collapsed[id] = value;
    }
    return collapsed;
  } catch {
    return {};
  }
}

function writeCollapsedGroups(collapsed: CollapsedGroups) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(collapsed));
  } catch {
    // Remembering the fold is a convenience, never a requirement.
  }
}

/** Mirrors NavLink's own matching so a group can show it holds the page. */
function isPathActive(pathname: string, path: string) {
  if (path === "/") return pathname === "/";
  return pathname === path || pathname.startsWith(`${path}/`);
}

function SidebarNavLink({
  link,
  menuCollapsed,
  badge,
}: {
  link: SidebarLink;
  menuCollapsed: boolean;
  badge?: React.ReactNode;
}) {
  const { user } = useAuth();
  const Icon = link.icon;
  // Resolve dynamic segments like /profiles/:slug using the logged-in user's
  // account slug if available, otherwise fall back to account id.
  const to =
    link.path === "/profiles/:slug" && user?.account_slug != null
      ? `/profiles/${user.account_slug}`
      : link.path;
  return (
    <NavLink
      to={to}
      end={link.path === "/" || link.path === "/training"}
      className={({ isActive }) => `sidebar-link${isActive ? " active" : ""}`}
      title={menuCollapsed ? link.label : undefined}
    >
      <Icon aria-hidden="true" />
      <span className="sidebar-link-label">{link.label}</span>
      {badge && <span className="sidebar-link-badge">{badge}</span>}
    </NavLink>
  );
}

export default function Sidebar({
  menuCollapsed = false,
  onExpandMenu,
}: {
  menuCollapsed?: boolean;
  onExpandMenu?: () => void;
} = {}) {
  const { user, logout, impersonation, stopImpersonating } = useAuth();
  const {
    exit: exitTestAccess,
    hasActiveSession,
  } = useTestAccess();
  const navigate = useNavigate();
  // The current path decides which group is marked as holding the open page.
  const { pathname } = useLocation();
  const isStaff = Boolean(
    user?.roles?.some(
      (role) => role === "coach" || role === "curator" || role === "admin",
    ),
  );
  const isAdmin = Boolean(user?.roles?.includes("admin"));
  // Platform staff = the global curator/admin roles. Organisation-level roles
  // live on memberships and must never grant the platform inbox.
  const isPlatformStaff = Boolean(
    user?.roles?.some((role) => role === "curator" || role === "admin"),
  );
  const [collapsedGroups, setCollapsedGroups] =
    useState<CollapsedGroups>(readCollapsedGroups);

  const toggleGroup = (id: string, isCollapsed: boolean) => {
    setCollapsedGroups((previous) => {
      const next = { ...previous, [id]: !isCollapsed };
      writeCollapsedGroups(next);
      return next;
    });
  };

  // A group is left out entirely while none of its pages are reachable, so a
  // player never sees a heading that would only open a 403.
  const visibleGroups = navGroups.filter((group) => {
    if (group.adminOnly) return isAdmin;
    if (group.staffOnly) return isStaff;
    if (group.platformStaffOnly) return isPlatformStaff;
    return true;
  });

  const groups = [...visibleGroups, ...(user ? [userGroup] : [])];

  return (
    <>
      {/* The notification bell must NOT live inside the logo link: a <button>
          inside an <a> is invalid HTML, and the browser's native link
          activation wins over React's handlers — every bell tap followed the
          href and navigated to "/" instead of only opening the popup. */}
      <div className="sidebar-logo logo-text">
        <NavLink to="/" className="sidebar-logo-link">
          <span className="sidebar-logo-icon">
            <img src="/ball.png" width="24" height="24" alt="" />
          </span>
          BVB Hub
        </NavLink>
        <NotificationBell collapsed={menuCollapsed} align="left" />
      </div>

      <nav className="sidebar-nav" aria-label="Main">
        <SidebarNavLink link={homeLink} menuCollapsed={menuCollapsed} />
        <SidebarNavLink link={hireAnalysisLink} menuCollapsed={menuCollapsed} />
        <SidebarNavLink link={tournamentsLink} menuCollapsed={menuCollapsed} />
        {/* <SidebarNavLink
          link={trainingSessionsLink}
          menuCollapsed={menuCollapsed}
        />
        <SidebarNavLink
          link={organisationsLink}
          menuCollapsed={menuCollapsed}
        /> */}
        <SidebarNavLink link={contactLink} menuCollapsed={menuCollapsed} />
        <SidebarNavLink link={peopleLink} menuCollapsed={menuCollapsed} />
        {groups.map((group) => {
          const GroupIcon = group.icon;
          const isCollapsed = collapsedGroups[group.id] === true;
          const panelId = `sidebar-group-${group.id}`;
          const holdsCurrentPage = group.items.some((item) =>
            isPathActive(pathname, item.path),
          );

          // Clicking a group icon while the whole menu is folded opens the
          // menu AND that group: an icon that did nothing would be a dead end.
          const handleGroupToggle = () => {
            if (menuCollapsed) {
              onExpandMenu?.();
              setCollapsedGroups((previous) => {
                const next = { ...previous, [group.id]: false };
                writeCollapsedGroups(next);
                return next;
              });
              return;
            }
            toggleGroup(group.id, isCollapsed);
          };

          return (
            <div className="sidebar-group" key={group.id}>
              <button
                type="button"
                className={`sidebar-group-toggle${holdsCurrentPage ? " active" : ""}`}
                aria-expanded={!isCollapsed}
                aria-controls={panelId}
                title={menuCollapsed ? group.label : undefined}
                onClick={handleGroupToggle}
              >
                <GroupIcon aria-hidden="true" />
                <span className="sidebar-group-label">{group.label}</span>
                <ChevronDown
                  aria-hidden="true"
                  className={`sidebar-group-chevron${isCollapsed ? " collapsed" : ""}`}
                />
              </button>
              {/* Kept in the DOM while folded so `aria-controls` still resolves;
                  the attribute hides it from sight and from assistive tech. */}
              <div
                id={panelId}
                className="sidebar-group-items"
                hidden={menuCollapsed || isCollapsed}
              >
                {group.items
                  .filter((item) => !item.adminOnly || isAdmin)
                  .filter((item) => !item.staffOnly || isStaff)
                  .filter((item) => !item.platformStaffOnly || isPlatformStaff)
                  .map((item) => {
                    const badge =
                      item.path === "/friend-requests" ? (
                        <FriendRequestBadge />
                      ) : item.path === "/messages" ? (
                        <MessagesBadge />
                      ) : undefined;
                    return (
                      <SidebarNavLink
                        key={item.path}
                        link={item}
                        menuCollapsed={menuCollapsed}
                        badge={badge}
                      />
                    );
                  })}
              </div>
            </div>
          );
        })}
      </nav>
      {/* Only offered when a real test-access token is stored. With the
          server-side gate disabled (TEST_ACCESS_PASSWORD unset) the app is
          simply open — this used to render unconditionally, so every user saw
          an "Exit Test Mode" control that cleared nothing and bounced them to
          a gate page that immediately returned them. */}
      {hasActiveSession && (
        <div className="sidebar-test-access">
          <button
            type="button"
            className="test-access-exit"
            onClick={() => {
              exitTestAccess();
              navigate("/test-access");
            }}
            title="Clear private test access"
          >
            <ShieldOff size={14} />
            Exit Test Mode
          </button>
        </div>
      )}
      {impersonation.active && impersonation.realAdmin && (
        <div
          className="sidebar-impersonation"
          role="note"
          aria-label="Impersonation active"
        >
          <div className="sidebar-impersonation-status">
            <span className="sidebar-impersonation-dot" aria-hidden="true" />
            <UserCog aria-hidden="true" />
            <span>Impersonating</span>
          </div>
          <div className="sidebar-impersonation-title">
            Acting as {user?.name || user?.email_address}
          </div>
          <div className="sidebar-impersonation-sub">
            Browsing with their permissions. Your admin session is preserved.
          </div>
          <button
            type="button"
            className="sidebar-impersonation-btn"
            onClick={(e) => {
              e.preventDefault();
              stopImpersonating();
            }}
          >
            <Undo2 aria-hidden="true" />
            Return to Admin
          </button>
        </div>
      )}
      <div className="sidebar-user">
        <AppearanceToggle collapsed={menuCollapsed} />
        {user ? (
          <>
            <span className="sidebar-user-email" title={user.email_address}>
              {user.name || user.email_address}
            </span>
            <span className="sidebar-user-roles">
              {user.roles?.map((role) => (
                <span key={role} className="role-badge">
                  {role}
                </span>
              ))}
            </span>
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                logout();
              }}
            >
              <LogOut size={14} />
              Sign out
            </a>
          </>
        ) : (
          <NavLink to="/login" className="sidebar-login">
            <LogIn size={14} />
            Sign in
          </NavLink>
        )}
      </div>
    </>
  );
}
