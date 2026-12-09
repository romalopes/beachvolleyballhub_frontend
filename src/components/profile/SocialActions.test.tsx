import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { SocialActions } from "./SocialActions";
import { api } from "../../api";
import { useAuth } from "../../auth/AuthContext";

vi.mock("../../api");
vi.mock("../../auth/AuthContext");
vi.mock("lucide-react", () => ({
  UserPlus: () => <svg data-testid="user-plus" />,
  UserCheck: () => <svg data-testid="user-check" />,
  UserMinus: () => <svg data-testid="user-minus" />,
  UserX: () => <svg data-testid="user-x" />,
  Loader2: () => <svg data-testid="loader" />,
  AlertTriangle: () => <svg data-testid="alert-triangle" />,
  LogIn: () => <svg data-testid="log-in" />,
  User: () => <svg data-testid="user" />,
  UserRound: () => <svg data-testid="user-round" />,
}));

const mockRelationship = {
  is_following: false,
  is_followed_by: false,
  is_friend: false,
  friendship_status: null,
  pending_friendship: null,
  is_blocked: false,
  has_blocked_viewer: false,
  can_send_friend_request: true,
  friendship_cooldown_until: null,
};

describe("SocialActions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (api.createFriendshipRequest as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);
    (api.acceptFriendshipRequest as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);
    (api.declineFriendshipRequest as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);
    (api.cancelFriendshipRequest as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);
    (api.endFriendship as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);
    (api.followAccount as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);
    (api.unfollowAccount as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);
    (api.blockAccount as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);
    (api.unblockAccount as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);
    (api.getRelationship as ReturnType<typeof vi.fn>).mockResolvedValue({ relationship: mockRelationship });
    (useAuth as ReturnType<typeof vi.fn>).mockReturnValue({ user: { account_id: 1 } });
  });

  const renderComponent = (overrides = {}) => render(
    <SocialActions profileAccountId={2} relationship={{ ...mockRelationship, ...overrides }} isOwner={false} onRelationshipChange={vi.fn()} />
  );

  describe("Unauthenticated user", () => {
    it("shows sign in CTA when user is not authenticated", () => {
      (useAuth as ReturnType<typeof vi.fn>).mockReturnValue({ user: null });
      renderComponent();
      expect(screen.getByText(/Sign in to connect/i)).toBeInTheDocument();
      expect(screen.getByRole("link", { name: /Sign in/i })).toHaveAttribute("href", "/login");
    });
  });

  describe("Profile owner", () => {
    it("returns null when isOwner is true", () => {
      renderComponent({ isOwner: true });
      expect(screen.queryByTestId("social-actions")).not.toBeInTheDocument();
    });
  });

  describe("Blocked state", () => {
    it("shows unblock button when current user has blocked the profile", () => {
      renderComponent({ is_blocked: true, has_blocked_viewer: false });
      expect(screen.getByRole("button", { name: /Unblock/i })).toBeInTheDocument();
    });

    it("shows blocked-by-you message when profile has blocked current user", () => {
      renderComponent({ is_blocked: false, has_blocked_viewer: true });
      expect(screen.getByText(/You have blocked this account/i)).toBeInTheDocument();
    });
  });
});