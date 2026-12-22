import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Sidebar from "./Sidebar";

vi.mock("../auth/AuthContext", () => ({
  useAuth: () => authState,
}));

vi.mock("../auth/TestAccessContext", () => ({
  useTestAccess: () => ({
    exit: testAccessState.exit,
    hasActiveSession: testAccessState.hasActiveSession,
  }),
}));

let testAccessState = {
  exit: vi.fn(),
  /** Whether a real test-access token is stored (drives the Exit control). */
  hasActiveSession: false,
};

let authState: {
  user: { roles?: string[]; email_address?: string; name?: string } | null;
  impersonation: { active: boolean; realAdmin: unknown };
  logout: () => void;
  stopImpersonating: () => void;
} = {
  user: null,
  impersonation: { active: false, realAdmin: null },
  logout: vi.fn(),
  stopImpersonating: vi.fn(),
};

const signInAs = (roles: string[]) => {
  authState = {
    ...authState,
    user: {
      email_address: `${roles[0]}@example.com`,
      name: roles[0],
      roles,
    },
  };
};

const renderSidebar = () =>
  render(
    <MemoryRouter>
      <Sidebar />
    </MemoryRouter>,
  );

/** Renders at a route so the active-group marking can be observed. */
const renderSidebarAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Sidebar />
    </MemoryRouter>,
  );

const groupToggle = (label: string) =>
  screen.getByRole("button", { name: new RegExp(`^${label}$`, "i") });

const groupPanel = (id: string) =>
  document.getElementById(`sidebar-group-${id}`) as HTMLElement;

beforeEach(() => {
  // The sidebar remembers folded groups per browser; each test starts clean.
  window.localStorage.clear();
  authState = {
    user: null,
    impersonation: { active: false, realAdmin: null },
    logout: vi.fn(),
    stopImpersonating: vi.fn(),
  };
  testAccessState = { exit: vi.fn(), hasActiveSession: false };
});

const renderCollapsedSidebar = (onExpandMenu = vi.fn()) =>
  render(
    <MemoryRouter>
      <Sidebar menuCollapsed onExpandMenu={onExpandMenu} />
    </MemoryRouter>,
  );

describe("Sidebar", () => {
  describe("the Contact links", () => {
    it("offers the public Contact page to a signed-out visitor", () => {
      renderSidebar();

      expect(screen.getByRole("link", { name: /^contact$/i })).toHaveAttribute(
        "href",
        "/contact",
      );
    });

    it.each(["admin", "curator"])(
      "offers the Contact Messages inbox to a platform %s",
      (role) => {
        signInAs([role]);

        renderSidebar();

        expect(
          screen.getByRole("link", { name: /contact messages/i }),
        ).toHaveAttribute("href", "/settings/contact-messages");
      },
    );

    it.each(["coach", "player"])(
      "hides the inbox from a %s (they would only get a 403)",
      (role) => {
        signInAs([role]);

        renderSidebar();

        expect(
          screen.queryByRole("link", { name: /contact messages/i }),
        ).not.toBeInTheDocument();
      },
    );

    it("hides the inbox from a signed-out visitor", () => {
      renderSidebar();

      expect(
        screen.queryByRole("link", { name: /contact messages/i }),
      ).not.toBeInTheDocument();
    });
  });

  describe("the Organisations link", () => {
    // `/organisations` is an unguarded public route (route inventory #31), so
    // the link is offered to everyone — a player or a signed-out visitor who
    // clicks it lands on the read-only directory, not a 403.
    it.each(["coach", "curator", "admin", "player"])("appears for a %s", (role) => {
      signInAs([role]);

      renderSidebar();

      expect(screen.getByRole("link", { name: /organisations/i })).toBeInTheDocument();
    });

    it("links to the page it navigates to", () => {
      signInAs(["coach"]);

      renderSidebar();

      expect(screen.getByRole("link", { name: /organisations/i })).toHaveAttribute(
        "href",
        "/organisations",
      );
    });

    it("is offered to a player", () => {
      signInAs(["player"]);

      renderSidebar();

      expect(screen.getByRole("link", { name: /organisations/i })).toBeInTheDocument();
    });

    it("is offered to a signed-out visitor", () => {
      renderSidebar();

      expect(screen.getByRole("link", { name: /organisations/i })).toBeInTheDocument();
    });

    it("keeps the community catalogues together with a People link", () => {
      signInAs(["coach"]);

      renderSidebar();

      // Order carries meaning in a sidebar. This pins the grouping rather than a
      // pixel position, so a restyle cannot break it.
      const labels = screen.getAllByRole("link").map((link) => link.textContent?.trim());
      const at = (label: string) => labels.indexOf(label);

      expect(at("Coaches")).toBeGreaterThanOrEqual(0);
      expect(at("Organisations")).toBeGreaterThan(at("Coaches"));
      expect(at("Organisations")).toBeLessThan(at("Groups"));
      expect(at("Discover People")).toBeGreaterThanOrEqual(0);
    });
  });

  describe("the staff catalogue links", () => {
    // `/players` and `/coaches` sit behind ManagerRoute (coach + curator +
    // admin). They were gated at platform-staff level, which hid them from a
    // coach who could in fact open the page.
    it.each(["coach", "curator", "admin"])(
      "offers Players and Coaches to a %s",
      (role) => {
        signInAs([role]);

        renderSidebar();

        expect(screen.getByRole("link", { name: /players/i })).toBeInTheDocument();
        expect(screen.getByRole("link", { name: /coaches/i })).toBeInTheDocument();
      },
    );

    it("hides them from a player", () => {
      signInAs(["player"]);

      renderSidebar();

      expect(screen.queryByRole("link", { name: /players/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("link", { name: /coaches/i })).not.toBeInTheDocument();
    });
  });

  describe("the collapsible groups", () => {
    it("opens Development, Community and Assessments by default", () => {
      signInAs(["coach"]);

      renderSidebar();

      expect(groupToggle("Development")).toHaveAttribute("aria-expanded", "true");
      expect(groupToggle("Community & Events")).toHaveAttribute("aria-expanded", "true");
      expect(groupToggle("Assessments")).toHaveAttribute("aria-expanded", "true");
    });

    it("folds a group away when its heading is clicked", async () => {
      signInAs(["coach"]);
      const user = userEvent.setup();

      renderSidebar();
      await user.click(groupToggle("Development"));

      expect(groupToggle("Development")).toHaveAttribute("aria-expanded", "false");
      expect(groupPanel("development")).toHaveAttribute("hidden");
      // The panel stays mounted so `aria-controls` still resolves, but its links
      // must leave the accessibility tree.
      expect(
        screen.queryByRole("link", { name: /^skills$/i }),
      ).not.toBeInTheDocument();
    });

    it("expands the group again on a second click", async () => {
      signInAs(["coach"]);
      const user = userEvent.setup();

      renderSidebar();
      await user.click(groupToggle("Development"));
      await user.click(groupToggle("Development"));

      expect(groupToggle("Development")).toHaveAttribute("aria-expanded", "true");
      expect(groupPanel("development")).not.toHaveAttribute("hidden");
      expect(screen.getByRole("link", { name: /^skills$/i })).toBeInTheDocument();
    });

    it("remembers the folded groups for the next visit", async () => {
      signInAs(["coach"]);
      const user = userEvent.setup();

      const first = renderSidebar();
      await user.click(groupToggle("Community & Events"));
      first.unmount();

      renderSidebar();

      expect(groupToggle("Community & Events")).toHaveAttribute("aria-expanded", "false");
      expect(
        screen.queryByRole("link", { name: /organisations/i }),
      ).not.toBeInTheDocument();
    });

    it("falls back to expanded when the stored state is unusable", () => {
      window.localStorage.setItem("bvb.sidebar.collapsed-groups", "{not json");
      signInAs(["coach"]);

      renderSidebar();

      // A corrupt or foreign payload must never leave the user with no links.
      expect(groupToggle("Development")).toHaveAttribute("aria-expanded", "true");
      expect(screen.getByRole("link", { name: /^skills$/i })).toBeInTheDocument();
    });

    it("marks the group that holds the open page", () => {
      signInAs(["coach"]);

      renderSidebarAt("/skills");

      expect(groupToggle("Development")).toHaveClass("active");
      expect(groupToggle("Community & Events")).not.toHaveClass("active");
    });

    it("shows Development but no staff group to a signed-out visitor", () => {
      renderSidebar();

      expect(groupToggle("Development")).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /^community$/i }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /^assessments$/i }),
      ).not.toBeInTheDocument();
    });

    it("keeps the staff groups away from a player", () => {
      signInAs(["player"]);

      renderSidebar();

      expect(groupToggle("Development")).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /^community$/i }),
      ).not.toBeInTheDocument();
    });

    it("hides the group panels while the whole menu is folded", () => {
      signInAs(["coach"]);

      renderCollapsedSidebar();

      expect(groupPanel("development")).toHaveAttribute("hidden");
    });

    it("asks to expand the menu and opens the group when a group icon is clicked", async () => {
      signInAs(["coach"]);
      const user = userEvent.setup();
      const onExpandMenu = vi.fn();

      renderCollapsedSidebar(onExpandMenu);
      await user.click(groupToggle("Development"));

      // The parent owns the folded state, so it expands the menu; the group
      // itself opens immediately so the click is never a dead end.
      expect(onExpandMenu).toHaveBeenCalledTimes(1);
      expect(groupToggle("Development")).toHaveAttribute(
        "aria-expanded",
        "true",
      );
    });
  });
});

describe("Sidebar impersonation banner", () => {
  it("names who is being acted as and offers the way back", async () => {
    const stopImpersonating = vi.fn();
    authState = {
      ...authState,
      user: { name: "Anderson", email_address: "anderson@example.com", roles: ["player"] },
      impersonation: {
        active: true,
        realAdmin: { id: 1, name: "Rita Admin", email_address: "rita@example.com" },
      },
      stopImpersonating,
    };

    renderSidebar();

    expect(screen.getByText("Acting as Anderson")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /return to admin/i }));

    expect(stopImpersonating).toHaveBeenCalledTimes(1);
  });

  it("stays hidden when no admin is impersonating anybody", () => {
    signInAs(["admin"]);

    renderSidebar();

    expect(
      screen.queryByRole("button", { name: /return to admin/i }),
    ).not.toBeInTheDocument();
  });

  it("hides Exit Test Mode while the server-side gate is disabled", () => {
    // TEST_ACCESS_PASSWORD unset -> the app is simply open. The control used to
    // render unconditionally, so every user was offered an exit that cleared
    // nothing and bounced them to a gate page that returned them immediately.
    testAccessState = { exit: vi.fn(), hasActiveSession: false };

    renderSidebar();

    expect(
      screen.queryByRole("button", { name: /exit test mode/i }),
    ).not.toBeInTheDocument();
  });

  it("offers Exit Test Mode when a real test-access token is stored", async () => {
    const exit = vi.fn();
    testAccessState = { exit, hasActiveSession: true };

    renderSidebar();

    await userEvent.click(
      screen.getByRole("button", { name: /exit test mode/i }),
    );
    expect(exit).toHaveBeenCalled();
  });
});
