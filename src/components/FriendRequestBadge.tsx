import { useEffect, useState } from "react";
import { api } from "../api";
import { useAuth } from "../auth/AuthContext";

/**
 * Badge showing the count of pending friend requests.
 * Only renders when user is authenticated and count > 0.
 */
export default function FriendRequestBadge() {
  const { user } = useAuth();
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setCount(0);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);

    api
      .getPendingFriendRequestCount()
      .then((res) => {
        if (!cancelled) setCount(res.count ?? 0);
      })
      .catch(() => {
        if (!cancelled) setCount(0);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user]);

  if (loading || count === 0) return null;

  return (
    <span className="sidebar-link-badge" aria-label={`${count} pending friend request${count === 1 ? "" : "s"}`}>
      {count > 99 ? "99+" : count}
    </span>
  );
}