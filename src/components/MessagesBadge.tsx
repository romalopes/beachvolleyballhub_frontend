import { useEffect, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { subscribeBadgeCounts } from "../services/badgeCounts";

/**
 * Badge showing the total unread private messages across all conversations
 * (IDENTITY-291). It reads the shared badge store (services/badgeCounts), so
 * the messages count rides the same single request as the notification bell's
 * unread count instead of running its own poll; every failure degrades to "no
 * badge" so a missing session never breaks the sidebar.
 */
export default function MessagesBadge() {
  const { user } = useAuth();
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!user) {
      setCount(0);
      return;
    }

    return subscribeBadgeCounts((next) => setCount(next.unread_messages_total));
  }, [user]);

  if (count === 0) return null;

  return (
    <span className="sidebar-link-badge" aria-label={`${count} unread message${count === 1 ? "" : "s"}`}>
      {count > 99 ? "99+" : count}
    </span>
  );
}
