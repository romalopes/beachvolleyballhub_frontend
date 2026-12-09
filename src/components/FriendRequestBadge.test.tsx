import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import FriendRequestBadge from "./FriendRequestBadge";
import { api } from "../api";
import { useAuth } from "../auth/AuthContext";

vi.mock("../api");
vi.mock("../auth/AuthContext");

describe("FriendRequestBadge", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (api.getPendingFriendRequestCount as ReturnType<typeof vi.fn>).mockResolvedValue({ count: 0 });
    (useAuth as ReturnType<typeof vi.fn>).mockReturnValue({
      user: { account_id: 1 },
      loading: false,
      login: vi.fn(),
      register: vi.fn(),
      resetPassword: vi.fn(),
      logout: vi.fn(),
      impersonation: { active: false, realAdmin: null },
      startImpersonating: vi.fn(),
      stopImpersonating: vi.fn()
    });
  });

  it("renders nothing when user is not authenticated", () => {
    vi.mocked(useAuth).mockReturnValue({
      user: null,
      loading: false,
      login: vi.fn(),
      register: vi.fn(),
      resetPassword: vi.fn(),
      logout: vi.fn(),
      impersonation: { active: false, realAdmin: null },
      startImpersonating: vi.fn(),
      stopImpersonating: vi.fn()
    });
    render(<FriendRequestBadge />);
    expect(screen.queryByTestId("sidebar-link-badge")).not.toBeInTheDocument();
  });

  it("renders nothing when count is 0", () => {
    vi.mocked(api.getPendingFriendRequestCount).mockResolvedValue({ count: 0 });
    render(<FriendRequestBadge />);
    expect(screen.queryByTestId("sidebar-link-badge")).not.toBeInTheDocument();
  });

  it("renders count when there are pending requests", async () => {
    vi.mocked(api.getPendingFriendRequestCount).mockResolvedValue({ count: 3 });
    render(<FriendRequestBadge />);

    await waitFor(() => {
      expect(screen.getByText("3")).toBeInTheDocument();
    });
  });

  it("shows 99+ for counts over 99", async () => {
    vi.mocked(api.getPendingFriendRequestCount).mockResolvedValue({ count: 150 });
    render(<FriendRequestBadge />);

    await waitFor(() => {
      expect(screen.getByText("99+")).toBeInTheDocument();
    });
  });

  it("handles API error gracefully", async () => {
    vi.mocked(api.getPendingFriendRequestCount).mockRejectedValue(new Error("Failed"));
    render(<FriendRequestBadge />);

    await waitFor(() => {
      expect(screen.queryByText("99+")).not.toBeInTheDocument();
      expect(screen.queryByText("3")).not.toBeInTheDocument();
    });
  });
});