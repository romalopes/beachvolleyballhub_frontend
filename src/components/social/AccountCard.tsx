import { useState } from "react";
import { Link } from "react-router-dom";
import { User, UserCheck, Users, Shield, Loader2 } from "lucide-react";
import { api, type PeopleAccountSummary, type RelationshipState } from "../../api";
import { AuthorizedImage } from "../profile/AuthorizedImage";

interface AccountCardProps {
  account: PeopleAccountSummary;
  /** Show mutual friends count (for suggestions) */
  showMutualFriends?: boolean;
  /** Show relationship-aware action button */
  showAction?: boolean;
  /** Compact variant for homepage previews */
  compact?: boolean;
  /** Custom className */
  className?: string;
  /**
   * Called after a successful friendship action so the owning list can drop
   * the card (e.g. "People You May Know") without refetching the whole list.
   */
  onAction?: (account: PeopleAccountSummary, action: "requested" | "accepted") => void;
}

/**
 * Reusable account card for friends, suggestions, and search results.
 * Shows avatar, display name, role badges, optional mutual friend count,
 * and a contextual action button based on relationship state.
 *
 * The card is a CONTAINER, not a link: the identity (avatar + name) is the
 * link to the public profile and the action button is a sibling of it. A
 * button nested inside an anchor is invalid HTML, hides the button from
 * assistive technology (the link's aria-label replaces the content) and makes
 * every click on "Add Friend" navigate away instead of sending the request.
 */
export function AccountCard({
  account,
  showMutualFriends = false,
  showAction = false,
  compact = false,
  className = "",
  onAction,
}: AccountCardProps) {
  const roles = account.roles || [];
  const isPlayer = roles.includes("player");
  const isCoach = roles.includes("coach");

  // The relationship lives in local state so the card can show the result of
  // its own action right away; the list payload is not refetched for one click.
  const [relationship, setRelationship] = useState<RelationshipState | undefined>(
    account.relationship_state,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const state: RelationshipState = relationship ?? {
    is_friend: false,
    friendship_status: null,
    pending_friendship: null,
    is_following: false,
    is_followed_by: false,
    is_blocked: false,
    has_blocked_viewer: false,
    can_send_friend_request: false,
    friendship_cooldown_until: null,
  };

  const isFriend = state.is_friend;
  const pendingFriendship = state.pending_friendship;
  const canSendRequest = state.can_send_friend_request;
  const isBlocked = state.is_blocked || state.has_blocked_viewer;
  const cooldownUntil = state.friendship_cooldown_until
    ? new Date(state.friendship_cooldown_until)
    : null;
  const isInCooldown = !!cooldownUntil && cooldownUntil.getTime() > Date.now();

  const runAction = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Something went wrong",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleAddFriend = () =>
    runAction(async () => {
      const response = await api.createFriendshipRequest(account.id);
      setRelationship({
        ...state,
        is_friend: false,
        friendship_status: "pending",
        can_send_friend_request: false,
        pending_friendship: { id: response.friendship.id, direction: "sent" },
      });
      onAction?.(account, "requested");
    });

  const handleAccept = () =>
    runAction(async () => {
      if (!pendingFriendship) return;
      await api.acceptFriendshipRequest(pendingFriendship.id);
      setRelationship({
        ...state,
        is_friend: true,
        friendship_status: "accepted",
        can_send_friend_request: false,
        pending_friendship: null,
      });
      onAction?.(account, "accepted");
    });

  const getActionButton = () => {
    if (!showAction) return null;
    if (isFriend) return null; // Already friends - no action needed in card
    if (isBlocked) return null; // Blocked - no action
    if (pendingFriendship) {
      if (pendingFriendship.direction === "sent") {
        return (
          <button
            type="button"
            className="btn btn-ghost btn-sm account-card__action"
            disabled
            title="Friend request sent"
          >
            <Users size={14} aria-hidden="true" />
            <span>Requested</span>
          </button>
        );
      }
      return (
        <button
          type="button"
          className="btn btn-primary btn-sm account-card__action"
          onClick={handleAccept}
          disabled={busy}
          title="Accept friend request"
        >
          {busy ? (
            <Loader2 size={14} className="animate-spin" aria-hidden="true" />
          ) : (
            <UserCheck size={14} aria-hidden="true" />
          )}
          <span>Accept</span>
        </button>
      );
    }
    if (canSendRequest) {
      return (
        <button
          type="button"
          className="btn btn-primary btn-sm account-card__action"
          onClick={handleAddFriend}
          disabled={busy || isInCooldown}
          title={isInCooldown ? "Friend request available later" : "Add friend"}
        >
          {busy ? (
            <Loader2 size={14} className="animate-spin" aria-hidden="true" />
          ) : (
            <Users size={14} aria-hidden="true" />
          )}
          <span>{isInCooldown ? "Request later" : "Add Friend"}</span>
        </button>
      );
    }
    return null;
  };

  const getMutualFriends = () => {
    if (
      !showMutualFriends ||
      !account.mutual_friends_count ||
      account.mutual_friends_count === 0
    ) {
      return null;
    }
    return (
      <span
        className="account-card__mutual-friends"
        title={`${account.mutual_friends_count} mutual friend${account.mutual_friends_count !== 1 ? "s" : ""}`}
      >
        <Users size={12} aria-hidden="true" />
        <span>{account.mutual_friends_count} mutual</span>
      </span>
    );
  };

  const action = getActionButton();

  return (
    <div className={`account-card ${compact ? "account-card--compact" : ""} ${className}`}>
      <Link
        to={`/profiles/${account.slug || account.id}`}
        className="account-card__link"
        aria-label={`View ${account.display_name}'s profile`}
      >
        <div className="account-card__avatar-wrapper">
          <AuthorizedImage
            path={account.avatar_url}
            alt=""
            className="account-card__avatar"
            fallback={<User size={24} aria-hidden="true" />}
          />
        </div>
        <div className="account-card__info">
          <div className="account-card__name-row">
            <span className="account-card__name">{account.display_name}</span>
          </div>
          {(isPlayer || isCoach) && (
            <div className="account-card__roles" aria-label="Roles">
              {isPlayer && (
                <span className="role-badge role-badge--player">Player</span>
              )}
              {isCoach && (
                <span className="role-badge role-badge--coach">Coach</span>
              )}
            </div>
          )}
          {getMutualFriends()}
          {compact && account.location && (
            <span
              className="account-card__location"
              title={account.location.name}
            >
              <Shield size={12} aria-hidden="true" />
              <span>{account.location.locality || account.location.name}</span>
            </span>
          )}
        </div>
      </Link>
      {(action || error) && (
        <div className="account-card__actions">
          {action}
          {error && (
            <span className="account-card__error" role="alert">
              {error}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
