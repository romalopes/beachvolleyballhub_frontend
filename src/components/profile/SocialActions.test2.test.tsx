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

describe("SocialActions - Part 2", () => {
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

  describe("Friendship states", () => {
    it("shows pending sent state with cancel button", () => {
      renderComponent({ friendship_status: "pending", pending_friendship: { id: 1, direction: "sent" } });
      expect(screen.getByText(/Friend request sent/i)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Cancel/i })).toBeInTheDocument();
    });

    it("shows accept/decline buttons for received request", () => {
      renderComponent({ friendship_status: "pending", pending_friendship: { id: 1, direction: "received" } });
      expect(screen.getByText(/Wants to be friends/i)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Accept/i })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Decline/i })).toBeInTheDocument();
    });

    it("shows friends state with unfriend button", () => {
      renderComponent({ friendship_status: "accepted", pending_friendship: { id: 1, direction: "received" }, is_friend: true });
      expect(screen.getByText(/Friends/i)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Unfriend/i })).toBeInTheDocument();
    });

    it("shows add friend button when can request", () => {
      renderComponent({ can_send_friend_request: true });
      expect(screen.getByRole("button", { name: /Add Friend/i })).toBeInTheDocument();
    });

    it("shows cooldown message when in cooldown", () => {
      const tomorrow = new Date(Date.now() + 86400000).toISOString();
      renderComponent({ friendship_cooldown_until: tomorrow, can_send_friend_request: false });
      expect(screen.getByText(/New request available after/i)).toBeInTheDocument();
    });
  });

  describe("Follow controls", () => {
    it("shows unfollow when following", () => {
      renderComponent({ is_following: true });
      expect(screen.getByRole("button", { name: /Following/i })).toBeInTheDocument();
    });

    it("shows follow button when not following", () => {
      renderComponent({ is_following: false });
      expect(screen.getByRole("button", { name: /Follow/i })).toBeInTheDocument();
    });

    it("hides follow controls entirely when blocked", () => {
      // A blocked pair gets the limited blocked-state UI, which offers only
      // Unblock — the follow button is never rendered.
      renderComponent({ is_following: false, is_blocked: true });
      expect(screen.queryByRole("button", { name: /^Follow$/i })).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Unblock/i })).toBeInTheDocument();
    });
  });

  describe("Block control", () => {
    it("shows block button when not blocked", () => {
      renderComponent({ is_blocked: false, has_blocked_viewer: false });
      expect(screen.getByRole("button", { name: /^Block$/i })).toBeInTheDocument();
    });

    it("does not show block button when blocked", () => {
      renderComponent({ is_blocked: true });
      // Anchored: the Unblock button must not satisfy a "Block" query.
      expect(screen.queryByRole("button", { name: /^Block$/i })).not.toBeInTheDocument();
    });
  });
});