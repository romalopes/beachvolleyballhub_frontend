import { Link } from "react-router-dom";
import { User, UserCheck, Users, Shield } from "lucide-react";
import type { PeopleAccountSummary } from "../../api";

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
}

/**
 * Reusable account card for friends, suggestions, and search results.
 * Shows avatar, display name, role badges, optional mutual friend count,
 * and a contextual action button based on relationship state.
 */
export function AccountCard({
  account,
  showMutualFriends = false,
  showAction = false,
  compact = false,
  className = "",
}: AccountCardProps) {
  const roles = account.roles || [];
  const isPlayer = roles.includes("player");
  const isCoach = roles.includes("coach");

  // Determine action based on relationship state
  const relationship = account.relationship_state;
  const isFriend = relationship?.is_friend;
  const pendingFriendship = relationship?.pending_friendship;
  const canSendRequest = relationship?.can_send_friend_request;
  const isBlocked =
    relationship?.is_blocked || relationship?.has_blocked_viewer;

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
      } else {
        return (
          <button
            type="button"
            className="btn btn-primary btn-sm account-card__action"
            title="Accept friend request"
          >
            <UserCheck size={14} aria-hidden="true" />
            <span>Accept</span>
          </button>
        );
      }
    }
    if (canSendRequest) {
      return (
        <button
          type="button"
          className="btn btn-primary btn-sm account-card__action"
          title="Add friend"
        >
          <Users size={14} aria-hidden="true" />
          <span>Add Friend</span>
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

  return (
    <Link
      to={`/profiles/${account.slug || account.id}`}
      className={`account-card ${compact ? "account-card--compact" : ""} ${className}`}
      aria-label={`View ${account.display_name}'s profile`}
    >
      <div className="account-card__avatar-wrapper">
        {account.avatar_url ? (
          <img
            src={account.avatar_url}
            alt=""
            className="account-card__avatar"
            loading="lazy"
          />
        ) : (
          <div
            className="account-card__avatar account-card__avatar--placeholder"
            aria-hidden="true"
          >
            <User size={24} />
          </div>
        )}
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
      {getActionButton()}
    </Link>
  );
}
