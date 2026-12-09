import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { SocialActions } from "./SocialActions";
import { api } from "../../api";
import { useAuth } from "../../auth/AuthContext";

vi.mock("../../api");
vi.mock("../../auth/AuthContext");
vi.spyOn(window, "confirm").mockReturnValue(true);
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

describe("SocialActions - Part 3", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // jsdom's window.confirm returns undefined (falsy), which would make the
    // destructive-action guards return early. Stub it to approve every prompt.
    vi.spyOn(window, "confirm").mockReturnValue(true);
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

  describe("Actions", () => {
    it("calls createFriendshipRequest when Add Friend clicked", async () => {
      renderComponent({ can_send_friend_request: true });
      fireEvent.click(screen.getByRole("button", { name: /Add Friend/i }));
      await waitFor(() => expect(api.createFriendshipRequest).toHaveBeenCalledWith(2));
    });

    it("calls acceptFriendshipRequest when Accept clicked", async () => {
      renderComponent({ friendship_status: "pending", pending_friendship: { id: 5, direction: "received" } });
      fireEvent.click(screen.getByRole("button", { name: /Accept/i }));
      await waitFor(() => expect(api.acceptFriendshipRequest).toHaveBeenCalledWith(5));
    });

    it("calls declineFriendshipRequest when Decline clicked", async () => {
      renderComponent({ friendship_status: "pending", pending_friendship: { id: 5, direction: "received" } });
      fireEvent.click(screen.getByRole("button", { name: /Decline/i }));
      await waitFor(() => expect(api.declineFriendshipRequest).toHaveBeenCalledWith(5));
    });

    it("calls cancelFriendshipRequest when Cancel clicked", async () => {
      renderComponent({ friendship_status: "pending", pending_friendship: { id: 5, direction: "sent" } });
      fireEvent.click(screen.getByRole("button", { name: /Cancel/i }));
      await waitFor(() => expect(api.cancelFriendshipRequest).toHaveBeenCalledWith(5));
    });

    it("calls endFriendship when Unfriend clicked", async () => {
      renderComponent({ friendship_status: "accepted", pending_friendship: { id: 5, direction: "received" }, is_friend: true });
      fireEvent.click(screen.getByRole("button", { name: /Unfriend/i }));
      await waitFor(() => expect(api.endFriendship).toHaveBeenCalledWith(5));
    });

    it("calls followAccount when Follow clicked", async () => {
      renderComponent({ is_following: false });
      fireEvent.click(screen.getByRole("button", { name: /Follow/i }));
      await waitFor(() => expect(api.followAccount).toHaveBeenCalledWith(2));
    });

    it("calls unfollowAccount when Unfollow clicked", async () => {
      renderComponent({ is_following: true });
      fireEvent.click(screen.getByRole("button", { name: /Following/i }));
      await waitFor(() => expect(api.unfollowAccount).toHaveBeenCalledWith(2));
    });

    it("calls blockAccount when Block clicked", async () => {
      renderComponent({ is_blocked: false, has_blocked_viewer: false });
      fireEvent.click(screen.getByRole("button", { name: /Block/i }));
      await waitFor(() => expect(api.blockAccount).toHaveBeenCalledWith(2));
    });

    it("calls unblockAccount when Unblock clicked", async () => {
      renderComponent({ is_blocked: true });
      fireEvent.click(screen.getByRole("button", { name: /Unblock/i }));
      await waitFor(() => expect(api.unblockAccount).toHaveBeenCalledWith(2));
    });
  });

  describe("Error handling", () => {
    it("displays error message when action fails", async () => {
      vi.mocked(api.createFriendshipRequest).mockRejectedValueOnce(new Error("Failed"));
      renderComponent({ can_send_friend_request: true });
      fireEvent.click(screen.getByRole("button", { name: /Add Friend/i }));
      await waitFor(() => expect(screen.getByText(/Failed/i)).toBeInTheDocument());
    });
  });
});