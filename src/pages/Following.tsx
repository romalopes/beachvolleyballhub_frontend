import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { User, UserX, Search, X, ChevronLeft, ChevronRight } from "lucide-react";
import { api, type FollowSummary } from "../api";
import { SocialSkeleton } from "../components/social/SocialSkeleton";
import { AuthorizedImage } from "../components/profile/AuthorizedImage";

export default function Following() {
  const [follows, setFollows] = useState<FollowSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const perPage = 20;

  const fetchFollowing = async (pageNum: number = 1) => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.getFollowing({ page: pageNum, per_page: perPage });
      setFollows(response.data);
      setPage(response.meta.page);
      setTotalPages(response.meta.total_pages);
      setTotal(response.meta.total);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load following";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFollowing(page);
  }, [page]);

  const filteredFollows = follows.filter((f) =>
    f.followed.display_name.toLowerCase().includes(search.toLowerCase())
  );

  const handleUnfollow = async (followedId: number) => {
    try {
      await api.unfollowAccount(followedId);
      fetchFollowing(page);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to unfollow");
    }
  };

  const handleBlock = async (followedId: number) => {
    if (!window.confirm("Block this account? This will unfollow and prevent future interactions.")) return;
    try {
      await api.blockAccount(followedId);
      fetchFollowing(page);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to block account");
    }
  };

  if (loading && follows.length === 0) {
    return <SocialSkeleton heading="Following" />;
  }

  if (error) {
    return <main className="page"><p className="auth-flash auth-flash-error">{error}</p></main>;
  }

  return (
    <main className="page following-page">
      <header className="page-header">
        <h1>Following</h1>
        <p className="page-header__subtitle">{total} account{total !== 1 ? "s" : ""}</p>
      </header>

      <div className="following-toolbar">
        <div className="search-box">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            placeholder="Search following…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Escape") setSearch(""); }}
          />
          {search && <button type="button" className="search-clear" onClick={() => setSearch("")} aria-label="Clear search"><X size={16} /></button>}
        </div>
      </div>

      {filteredFollows.length === 0 ? (
        <div className="following-empty">
          <User size={48} aria-hidden="true" />
          <h2>Not following anyone yet</h2>
          <p>Follow accounts to see their updates here.</p>
        </div>
      ) : (
        <ul className="following-list" role="list">
          {filteredFollows.map((follow) => (
            <li key={follow.id} className="following-item">
              <Link to={`/profiles/${follow.followed.slug || follow.followed.id}`} className="following-link">
                <AuthorizedImage
                  path={follow.followed.avatar_url}
                  alt=""
                  className="following-avatar"
                  fallback={<User size={24} aria-hidden="true" />}
                />
                <div className="following-info">
                  <span className="following-name">{follow.followed.display_name}</span>
                  <span className="following-since">Followed {new Date(follow.created_at).toLocaleDateString()}</span>
                </div>
              </Link>
              <div className="following-actions">
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => handleUnfollow(follow.followed.id)}
                >
                  <UserX size={14} aria-hidden="true" /> Unfollow
                </button>
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => handleBlock(follow.followed.id)}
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
        <nav className="pagination" aria-label="Following pagination">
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