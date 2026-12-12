import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { User, UserCheck, UserX, Search, X, ChevronLeft, ChevronRight } from "lucide-react";
import { api, type FollowSummary } from "../api";
import { SocialSkeleton } from "../components/social/SocialSkeleton";
import { AuthorizedImage } from "../components/profile/AuthorizedImage";

export default function Followers() {
  const [follows, setFollows] = useState<FollowSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const perPage = 20;
  const fetchFollowers = async (pageNum: number = 1) => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.getFollowers({ page: pageNum, per_page: perPage });
      setFollows(response.data);
      setPage(response.meta.page);
      setTotalPages(response.meta.total_pages);
      setTotal(response.meta.total);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load followers";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFollowers(page);
  }, [page]);

  const filteredFollows = follows.filter((f) =>
    f.follower.display_name.toLowerCase().includes(search.toLowerCase())
  );

  const handleSilence = async (followId: number) => {
    try {
      await api.silenceFollower(followId);
      fetchFollowers(page);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to silence follower");
    }
  };

  const handleUnsilence = async (followId: number) => {
    try {
      await api.unsilenceFollower(followId);
      fetchFollowers(page);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to unsilence follower");
    }
  };

  const handleBlock = async (followerId: number) => {
    if (!window.confirm("Block this follower? This will remove the follow and prevent future interactions.")) return;
    try {
      await api.blockAccount(followerId);
      fetchFollowers(page);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to block follower");
    }
  };

  if (loading && follows.length === 0) {
    return <SocialSkeleton heading="Followers" />;
  }

  if (error) {
    return <main className="page"><p className="auth-flash auth-flash-error">{error}</p></main>;
  }
  return (
    <main className="page followers-page">
      <header className="page-header">
        <h1>Followers</h1>
        <p className="page-header__subtitle">{total} follower{total !== 1 ? "s" : ""}</p>
      </header>

      <div className="followers-toolbar">
        <div className="search-box">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            placeholder="Search followers…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Escape") setSearch(""); }}
          />
          {search && <button type="button" className="search-clear" onClick={() => setSearch("")} aria-label="Clear search"><X size={16} /></button>}
        </div>
      </div>

      {filteredFollows.length === 0 ? (
        <div className="followers-empty">
          <User size={48} aria-hidden="true" />
          <h2>No followers yet</h2>
          <p>When someone follows you, they'll appear here.</p>
        </div>
      ) : (
        <ul className="followers-list" role="list">
          {filteredFollows.map((follow) => (
            <li key={follow.id} className="follower-item">
              <Link to={`/profiles/${follow.follower.slug || follow.follower.id}`} className="follower-link">
                <AuthorizedImage
                  path={follow.follower.avatar_url}
                  alt=""
                  className="follower-avatar"
                  fallback={<User size={24} aria-hidden="true" />}
                />
                <div className="follower-info">
                  <span className="follower-name">{follow.follower.display_name}</span>
                  <span className="follower-since">Followed {new Date(follow.created_at).toLocaleDateString()}</span>
                </div>
              </Link>
              <div className="follower-actions">
                {follow.silenced_at ? (
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => handleUnsilence(follow.id)}
                    title="Unsilence notifications"
                  >
                    <UserCheck size={14} aria-hidden="true" /> Unsilence
                  </button>
                ) : (
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => handleSilence(follow.id)}
                    title="Silence notifications"
                  >
                    <UserX size={14} aria-hidden="true" /> Silence
                  </button>
                )}
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => handleBlock(follow.follower.id)}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
                  </svg>
                  Block
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {totalPages > 1 && (
        <nav className="pagination" aria-label="Followers pagination">
          <button className="btn btn-ghost btn-sm" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>
            <ChevronLeft size={16} /> Previous
          </button>
          <span className="pagination-info">Page {page} of {totalPages}</span>
          <button className="btn btn-ghost btn-sm" onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}>
            Next <ChevronRight size={16} />
          </button>
        </nav>
      )}
    </main>
  );
}