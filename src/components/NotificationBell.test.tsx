import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth/AuthProvider";
import { api } from "../api";
import { __resetBadgeCountsForTests } from "../services/badgeCounts";
import NotificationBell from "./NotificationBell";

vi.mock("../api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api")>();
  return {
    ...actual,
    api: {
      me: vi.fn(),
      unreadBadges: vi.fn(),
      notifications: vi.fn(),
      markNotificationRead: vi.fn(),
      markAllNotificationsRead: vi.fn(),
    },
  };
});

const mockedApi = vi.mocked(api, true);

const user = { id: 1, name: "Player", email_address: "p@x.com", roles: ["player"] };

const notification = (overrides: Record<string, unknown> = {}) => ({
  id: 10,
  event_type: "training.cancelled",
  title: "Training cancelled",
  message: "Serve Reception Training has been cancelled.",
  target_path: "/training/1",
  target_label: "Serve Reception Training",
  metadata: {},
  read: false,
  read_at: null,
  created_at: new Date().toISOString(),
  actor: null,
  ...overrides,
});

function renderBell(props: { align?: "left" | "right" } = {}) {
  return render(
    <MemoryRouter>
      <AuthProvider>
        <NotificationBell {...props} />
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe("NotificationBell", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    __resetBadgeCountsForTests();
    mockedApi.me.mockResolvedValue(user as never);
    mockedApi.unreadBadges.mockResolvedValue({ unread_count: 3, unread_messages_total: 0 });
    mockedApi.notifications.mockResolvedValue({
      data: [notification()],
      meta: { page: 1, per_page: 8, total: 1, total_pages: 1 },
    });
    mockedApi.markAllNotificationsRead.mockResolvedValue({ marked: 3 });
    mockedApi.markNotificationRead.mockResolvedValue(notification({ read: true }) as never);
  });

  it("shows the unread count on the badge", async () => {
    renderBell();

    expect(
      await screen.findByRole("button", { name: "Notifications, 3 unread" }),
    ).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
  });

  it("opens the dropdown and lists recent notifications", async () => {
    renderBell();
    const trigger = await screen.findByRole("button", { name: "Notifications, 3 unread" });

    await userEvent.click(trigger);

    expect(await screen.findByText("Training cancelled")).toBeInTheDocument();
    expect(mockedApi.notifications).toHaveBeenCalledWith({ per_page: 8 });
    expect(trigger).toHaveAttribute("aria-expanded", "true");
  });

  it("marks all read from the dropdown and clears the badge", async () => {
    renderBell();
    await userEvent.click(await screen.findByRole("button", { name: "Notifications, 3 unread" }));
    await screen.findByText("Training cancelled");
    // The badge refetches after a read-state change; report zero from then on.
    mockedApi.unreadBadges.mockResolvedValue({ unread_count: 0, unread_messages_total: 0 });

    await userEvent.click(screen.getByRole("button", { name: "Mark all read" }));

    await waitFor(() => expect(mockedApi.markAllNotificationsRead).toHaveBeenCalled());
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Notifications" })).toBeInTheDocument(),
    );
  });

  it("opens its panel leftwards by default (header placement)", async () => {
    renderBell();
    await userEvent.click(await screen.findByRole("button", { name: "Notifications, 3 unread" }));

    const dialog = await screen.findByRole("dialog", { name: "Recent notifications" });
    expect(dialog).not.toHaveClass("notification-dropdown--align-left");
  });

  it("opens its panel rightwards when aligned left (sidebar placement)", async () => {
    // The sidebar bell sits near the left of the screen, so its panel must open
    // to the right or it would be clipped off the left edge.
    renderBell({ align: "left" });
    await userEvent.click(await screen.findByRole("button", { name: "Notifications, 3 unread" }));

    const dialog = await screen.findByRole("dialog", { name: "Recent notifications" });
    expect(dialog).toHaveClass("notification-dropdown--align-left");
  });

  it("renders nothing when there is no signed-in user", async () => {
    mockedApi.me.mockRejectedValue(new Error("unauthorized"));
    const { container } = renderBell();

    await waitFor(() => expect(container.querySelector(".notification-bell")).toBeNull());
  });

  it("does not follow a surrounding link when the bell is clicked (sidebar logo nesting)", async () => {
    // Regression (IDENTITY-291): the sidebar bell used to sit INSIDE the logo
    // NavLink to "/". A click that opens the dropdown must never reach the
    // surrounding link — React-bound handlers are stopped AND the native
    // anchor activation is prevented.
    let linkHandlerRan = false;

    render(
      <MemoryRouter initialEntries={["/bell-page"]}>
        <AuthProvider>
          <Routes>
            <Route
              path="/bell-page"
              element={
                <Link
                  to="/home"
                  data-testid="logo-link"
                  onClick={() => {
                    linkHandlerRan = true;
                  }}
                >
                  BVB Hub
                  <NotificationBell align="left" />
                </Link>
              }
            />
            <Route path="/home" element={<div data-testid="home-probe">HOME</div>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    );

    await userEvent.click(
      await screen.findByRole("button", { name: "Notifications, 3 unread" }),
    );

    // The popup opened…
    expect(await screen.findByRole("dialog", { name: "Recent notifications" })).toBeInTheDocument();
    // …the surrounding link's own handler never ran…
    expect(linkHandlerRan).toBe(false);
    // …and the SPA never navigated to the link target.
    expect(screen.queryByTestId("home-probe")).toBeNull();
  });
});
