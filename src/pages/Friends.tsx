import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { User, Search, X, UserMinus } from "lucide-react";
import { api, type FriendshipSummary } from "../api";
import { SocialSkeleton } from "../components/social/SocialSkeleton";
import { AuthorizedImage } from "../components/profile/AuthorizedImage";

export default function Friends() {
  const [friends, setFriends] = useState<FriendshipSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const perPage = 20;
  const [unfriendingId, setUnfriendingId] = useState<number | null>(null);

  const fetchFriends = async (pageNum: number = 1) => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.getFriendships({
        page: pageNum,
        per_page: perPage,
      });
      setFriends(response.data);
      setPage(response.meta.page);
      setTotalPages(response.meta.total_pages);
      setTotal(response.meta.total);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to load friends";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFriends(page);
  }, [page]);

  const handleUnfriend = async (friendshipId: number) => {
    if (!window.confirm("Unfriend? This cannot be undone.")) return;

    setUnfriendingId(friendshipId);
    try {
      await api.endFriendship(friendshipId);
      // Remove from local state
      setFriends((prev) => prev.filter((f) => f.id !== friendshipId));
      setTotal((prev) => prev - 1);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to unfriend";
      alert(message);
    } finally {
      setUnfriendingId(null);
    }
  };

  const filteredFriends = friends.filter((f) => {
    const other = f.viewer_is_requester ? f.recipient : f.requester;
    return other.display_name.toLowerCase().includes(search.toLowerCase());
  });

  if (loading && friends.length === 0) {
    return <SocialSkeleton heading="Friends" />;
  }

  if (error) {
    return (
      <main className="page">
        <p className="auth-flash auth-flash-error">{error}</p>
      </main>
    );
  }

  return (
    <main className="page friends-page">
      <header className="page-header">
        <h1>Friends</h1>
        <p className="page-header__subtitle">
          {total} friend{total !== 1 ? "s" : ""}
        </p>
      </header>

      <div className="friends-toolbar">
        <div className="search-box">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            placeholder="Search friends…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setSearch("");
            }}
          />
          {search && (
            <button
              type="button"
              className="search-clear"
              onClick={() => setSearch("")}
              aria-label="Clear search"
            >
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      {filteredFriends.length === 0 ? (
        <div className="friends-empty">
          <User size={48} aria-hidden="true" />
          <h2>No friends yet</h2>
          <p>Send a friend request to start building your network.</p>
        </div>
      ) : (
        <ul className="friends-list" role="list">
          {filteredFriends.map((friendship) => {
            const other = friendship.viewer_is_requester
              ? friendship.recipient
              : friendship.requester;
            return (
              <li key={friendship.id} className="friend-item">
                <Link
                  to={`/profiles/${other.slug || other.id}`}
                  className="friend-link"
                >
                  <AuthorizedImage
                    path={other.avatar_url}
                    alt=""
                    className="friend-avatar"
                    fallback={<User size={24} aria-hidden="true" />}
                  />
                  <div className="friend-info">
                    <span className="friend-name">{other.display_name}</span>
                    <span className="friend-since">
                      Friends since{" "}
                      {new Date(
                        friendship.responded_at || friendship.requested_at,
                      ).toLocaleDateString()}
                    </span>
                  </div>
                </Link>
                <button
                  className="btn btn-ghost btn-sm friend-unfriend"
                  onClick={() => handleUnfriend(friendship.id)}
                  disabled={unfriendingId === friendship.id}
                  aria-label={`Unfriend ${other.display_name}`}
                >
                  {unfriendingId === friendship.id ? (
                    <span className="btn-spinner" aria-hidden="true" />
                  ) : (
                    <>
                      <UserMinus size={14} aria-hidden="true" />
                      <span>Unfriend</span>
                    </>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {totalPages > 1 && (
        <nav className="pagination" aria-label="Friends pagination">
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
          >
            Previous
          </button>
          <span className="pagination-info">
            Page {page} of {totalPages}
          </span>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
          >
            Next
          </button>
        </nav>
      )}
    </main>
  );
}
