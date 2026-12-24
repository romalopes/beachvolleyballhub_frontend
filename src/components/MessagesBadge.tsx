import { useEffect, useState } from "react";
import { api } from "../api";
import { useAuth } from "../auth/AuthContext";

/**
 * Badge showing the total unread private messages across all conversations
 * (IDENTITY-291). Backed by the single-COUNT `unread_total` endpoint; only
 * renders when the user is signed in and the count is above zero, and every
 * failure degrades to "no badge" so a missing session never breaks the sidebar.
 */
export default function MessagesBadge() {
  const { user } = useAuth();
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!user) {
      setCount(0);
      return;
    }

    let cancelled = false;
    const refresh = () => {
      api
        .getConversationUnreadTotal()
        .then((data) => {
          if (!cancelled) setCount(data.unread_total ?? 0);
        })
        .catch(() => {
          if (!cancelled) setCount(0);
        });
    };

    refresh();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, 45_000);
    const onFocus = refresh;
    window.addEventListener("focus", onFocus);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [user]);

  if (count === 0) return null;

  return (
    <span className="sidebar-link-badge" aria-label={`${count} unread message${count === 1 ? "" : "s"}`}>
      {count > 99 ? "99+" : count}
    </span>
  );
}
