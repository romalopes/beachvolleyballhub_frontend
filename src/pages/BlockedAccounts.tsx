import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { User, UserCheck, Search, X, ChevronLeft, ChevronRight } from "lucide-react";
import { api, type BlockSummary } from "../api";
import { SocialSkeleton } from "../components/social/SocialSkeleton";
import { AuthorizedImage } from "../components/profile/AuthorizedImage";

export default function BlockedAccounts() {
  const [blocks, setBlocks] = useState<BlockSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const perPage = 20;

  const fetchBlocks = async (pageNum: number = 1) => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.getBlockedAccounts({ page: pageNum, per_page: perPage });
      setBlocks(response.data);
      setPage(response.meta.page);
      setTotalPages(response.meta.total_pages);
      setTotal(response.meta.total);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load blocked accounts";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBlocks(page);
  }, [page]);

  const filteredBlocks = blocks.filter((b) =>
    b.blocked.display_name.toLowerCase().includes(search.toLowerCase())
  );

  const handleUnblock = async (blockedId: number) => {
    if (!window.confirm("Unblock this account? They will be able to follow you and send friend requests again.")) return;
    try {
      await api.unblockAccount(blockedId);
      fetchBlocks(page);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to unblock account");
    }
  };

  if (loading && blocks.length === 0) {
    return <SocialSkeleton heading="Blocked Accounts" />;
  }

  if (error) {
    return <main className="page"><p className="auth-flash auth-flash-error">{error}</p></main>;
  }

  return (
    <main className="page blocked-accounts-page">
      <header className="page-header">
        <h1>Blocked Accounts</h1>
        <p className="page-header__subtitle">{total} blocked</p>
      </header>

      <div className="blocked-toolbar">
        <div className="search-box">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            placeholder="Search blocked accounts…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Escape") setSearch(""); }}
          />
          {search && <button type="button" className="search-clear" onClick={() => setSearch("")} aria-label="Clear search"><X size={16} /></button>}
        </div>
      </div>

      {filteredBlocks.length === 0 ? (
        <div className="blocked-empty">
          <User size={48} aria-hidden="true" />
          <h2>No blocked accounts</h2>
          <p>Accounts you block will appear here.</p>
        </div>
      ) : (
        <ul className="blocked-list" role="list">
          {filteredBlocks.map((block) => (
            <li key={block.id} className="blocked-item">
              <Link to={`/profiles/${block.blocked.slug || block.blocked.id}`} className="blocked-link">
                <AuthorizedImage
                  path={block.blocked.avatar_url}
                  alt=""
                  className="blocked-avatar"
                  fallback={<User size={24} aria-hidden="true" />}
                />
                <div className="blocked-info">
                  <span className="blocked-name">{block.blocked.display_name}</span>
                  <span className="blocked-since">Blocked {new Date(block.created_at).toLocaleDateString()}</span>
                </div>
              </Link>
              <button
                className="btn btn-primary blocked-unblock"
                onClick={() => handleUnblock(block.blocked.id)}
              >
                <UserCheck size={14} aria-hidden="true" /> Unblock
              </button>
            </li>
          ))}
        </ul>
      )}

      {totalPages > 1 && (
        <nav className="pagination" aria-label="Blocked accounts pagination">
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