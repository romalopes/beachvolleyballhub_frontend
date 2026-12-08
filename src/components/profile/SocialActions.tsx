import { useState } from "react";
import { UserPlus, UserCheck, UserMinus, UserX, Loader2, AlertTriangle, LogIn, User } from "lucide-react";
import { api, type RelationshipState } from "../../api";
import { useAuth } from "../../auth/AuthContext";

type SocialActionProps = {
  profileAccountId: number;
  relationship: RelationshipState;
  isOwner: boolean;
  onRelationshipChange?: (newState: RelationshipState) => void;
};

export function SocialActions({ profileAccountId, relationship, isOwner, onRelationshipChange }: SocialActionProps) {
  const { user } = useAuth();
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (isOwner) {
    return null;
  }

  // If not authenticated, show CTA to sign in
  if (!user?.account_id) {
    return (
      <div className="social-actions social-actions--unauthenticated">
        <div className="social-actions__cta">
          <p>Sign in to connect with <strong>{relationship?.pending_friendship ? "this person" : "others"}</strong></p>
          <div className="social-actions__cta-buttons">
            <a href="/login" className="btn btn-primary">
              <LogIn size={16} aria-hidden="true" /> Sign in
            </a>
            <a href="/signup" className="btn btn-outline">
              <User size={16} aria-hidden="true" /> Sign up
            </a>
          </div>
        </div>
        {error && <div className="social-actions__error" role="alert">{error}</div>}
      </div>
    );
  }

  const handleAction = async (action: () => Promise<void>) => {
    setLoading("action");
    setError(null);
    try {
      await action();
      // Refresh relationship state
      const rel = await api.getRelationship(profileAccountId);
      onRelationshipChange?.(rel.relationship);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Action failed";
      setError(message);
    } finally {
      setLoading(null);
    }
  };

  const handleFriendRequest = () => handleAction(async () => {
    await api.createFriendshipRequest(profileAccountId);
  });

  const handleAcceptFriendship = (friendshipId: number) => handleAction(async () => {
    await api.acceptFriendshipRequest(friendshipId);
  });

  const handleDeclineFriendship = (friendshipId: number) => handleAction(async () => {
    await api.declineFriendshipRequest(friendshipId);
  });

  const handleCancelFriendship = (friendshipId: number) => handleAction(async () => {
    await api.cancelFriendshipRequest(friendshipId);
  });

  const handleEndFriendship = (friendshipId: number) => handleAction(async () => {
    if (!window.confirm("End this friendship? This action cannot be undone.")) return;
    await api.endFriendship(friendshipId);
  });

  const handleFollow = () => handleAction(async () => {
    await api.followAccount(profileAccountId);
  });

  const handleUnfollow = () => handleAction(async () => {
    await api.unfollowAccount(profileAccountId);
  });

  const handleBlock = () => handleAction(async () => {
    if (!window.confirm("Block this account? This will end any friendship, remove follows, and prevent future interactions.")) return;
    await api.blockAccount(profileAccountId);
  });

  const handleUnblock = () => handleAction(async () => {
    await api.unblockAccount(profileAccountId);
  });

  // If blocked (either direction), show limited UI
  if (relationship.is_blocked || relationship.has_blocked_viewer) {
    return (
      <div className="social-actions social-actions--blocked">
        {relationship.is_blocked && (
          <button
            className="btn btn-outline social-actions__unblock"
            onClick={handleUnblock}
            disabled={loading === "action" || undefined}
          >
            <UserCheck size={16} aria-hidden="true" /> Unblock
          </button>
        )}
        {relationship.has_blocked_viewer && !relationship.is_blocked && (
          <span className="social-actions__blocked-by-you">You have blocked this account</span>
        )}
        {error && <div className="social-actions__error" role="alert">{error}</div>}
      </div>
    );
  }

  // Friendship states
  const isPendingSent = relationship.friendship_status === "pending" && relationship.pending_friendship?.direction === "sent";
  const isPendingReceived = relationship.friendship_status === "pending" && relationship.pending_friendship?.direction === "received";
  const isAccepted = relationship.friendship_status === "accepted";
  const canRequest = relationship.can_send_friend_request && !isPendingSent && !isPendingReceived && !isAccepted;
  const cooldown = relationship.friendship_cooldown_until ? new Date(relationship.friendship_cooldown_until) : null;
  const isInCooldown = cooldown && cooldown > new Date();

  return (
    <div className="social-actions">
      {/* Friendship controls */}
      <div className="social-actions__group social-actions__friendship">
        {isPendingSent && (
          <div className="social-actions__pending">
            <span className="social-actions__pending-text">Friend request sent</span>
            {relationship.pending_friendship && (
              <button
                className="btn btn-ghost btn-sm social-actions__cancel"
                onClick={() => handleCancelFriendship(relationship.pending_friendship!.id)}
                disabled={loading === "action" || undefined}
              >
                <UserX size={14} aria-hidden="true" /> Cancel
              </button>
            )}
          </div>
        )}

        {isPendingReceived && relationship.pending_friendship && (
          <div className="social-actions__pending social-actions__pending--received">
            <span className="social-actions__pending-text">Wants to be friends</span>
            <button
              className="btn btn-primary btn-sm"
              onClick={() => handleAcceptFriendship(relationship.pending_friendship!.id)}
              disabled={loading === "action" || undefined}
            >
              <UserCheck size={14} aria-hidden="true" /> Accept
            </button>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => handleDeclineFriendship(relationship.pending_friendship!.id)}
              disabled={loading === "action" || undefined}
            >
              <UserX size={14} aria-hidden="true" /> Decline
            </button>
          </div>
        )}

        {isAccepted && (
          <div className="social-actions__friends">
            <span className="social-actions__friends-text">
              <UserCheck size={14} aria-hidden="true" className="social-actions__friend-icon" /> Friends
            </span>
            {relationship.pending_friendship && (
              <button
                className="btn btn-ghost btn-sm social-actions__unfriend"
                onClick={() => handleEndFriendship(relationship.pending_friendship!.id)}
                disabled={loading === "action" || undefined}
              >
                <UserMinus size={14} aria-hidden="true" /> Unfriend
              </button>
            )}
          </div>
        )}

        {canRequest && !isPendingSent && !isPendingReceived && !isAccepted && (
          <button
            className="btn btn-primary social-actions__add-friend"
            onClick={handleFriendRequest}
            disabled={loading === "action" || isInCooldown || undefined}
          >
            {loading === "action" ? <Loader2 size={16} className="animate-spin" /> : <UserPlus size={16} aria-hidden="true" />}
            {isInCooldown ? "Request later" : "Add Friend"}
          </button>
        )}

        {isInCooldown && !canRequest && !isPendingSent && !isPendingReceived && !isAccepted && (
          <div className="social-actions__cooldown">
            <AlertTriangle size={14} aria-hidden="true" />
            <span>New request available after {cooldown?.toLocaleDateString()}</span>
          </div>
        )}
      </div>

      {/* Follow controls (independent of friendship) */}
      <div className="social-actions__group social-actions__follow">
        {relationship.is_following ? (
          <button
            className="btn btn-ghost social-actions__unfollow"
            onClick={handleUnfollow}
            disabled={loading === "action" || undefined}
          >
            <UserMinus size={16} aria-hidden="true" /> Following
          </button>
        ) : (
          <button
            className="btn btn-outline social-actions__follow"
            onClick={handleFollow}
            disabled={loading === "action" || relationship.is_blocked || relationship.has_blocked_viewer || undefined}
          >
            <UserPlus size={16} aria-hidden="true" /> Follow
          </button>
        )}
      </div>

      {/* Block control */}
      {!relationship.is_blocked && !relationship.has_blocked_viewer && (
        <div className="social-actions__group social-actions__block">
          <button
            className="btn btn-ghost social-actions__block-btn"
            onClick={handleBlock}
            disabled={loading === "action" || undefined}
          >
            <UserX size={16} aria-hidden="true" /> Block
          </button>
        </div>
      )}

      {error && <div className="social-actions__error" role="alert">{error}</div>}
    </div>
  );
}