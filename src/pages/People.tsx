import { useEffect, useState, useCallback, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Search,
  UserPlus,
  Users,
  User,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";
import { api, type PeopleAccountSummary } from "../api";
import { AccountCard } from "../components/social/AccountCard";
import { SocialSkeleton } from "../components/social/SocialSkeleton";

type RoleFilter = "all" | "player" | "coach";
export default function People() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState(searchParams.get("q") || "");
  const [role, setRole] = useState<RoleFilter>(
    (searchParams.get("role") as RoleFilter) || "all",
  );
  const [page, setPage] = useState(Number(searchParams.get("page")) || 1);
  const [results, setResults] = useState<PeopleAccountSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const perPage = 20;

  const fetchPeople = useCallback(
    async (pageNum: number = 1) => {
      setLoading(true);
      setError(null);
      try {
        const response = await api.searchPeople({
          q: query,
          role,
          page: pageNum,
          per_page: perPage,
        });
        setResults(response.data);
        setPage(response.meta.page);
        setTotalPages(response.meta.total_pages);
        setTotal(response.meta.total);
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : "Failed to search people";
        setError(message);
      } finally {
        setLoading(false);
      }
    },
    [query, role, perPage],
  );

  useEffect(() => {
    const newQuery = searchParams.get("q") || "";
    const newRole = (searchParams.get("role") as RoleFilter) || "all";
    const newPage = Number(searchParams.get("page")) || 1;

    if (newQuery !== query) setQuery(newQuery);
    if (newRole !== role) setRole(newRole);
    if (newPage !== page) setPage(newPage);
  }, [searchParams]);

  // Debounced search effect - only fetch after user stops typing for 300ms
  // and only if query has at least 2 characters
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isInitialMount = useRef(true);

  useEffect(() => {
    // Skip fetch on initial mount - let the initial render use the URL params
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }

    // Only search if query has at least 2 characters
    if (query.length > 0 && query.length < 2) {
      return;
    }

    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    debounceRef.current = setTimeout(() => {
      const params: Record<string, string> = {};
      if (query) params.q = query;
      if (role !== "all") params.role = role;
      if (page > 1) params.page = String(page);
      setSearchParams(params, { replace: true });
      fetchPeople(page);
    }, 300);

    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, [query, role, page, fetchPeople, setSearchParams]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim().length >= 2) {
      setPage(1);
    }
  };

  const handleClearSearch = () => {
    setQuery("");
    const sp2: Record<string, string> = {};
    if (role !== "all") sp2.role = role;
    setSearchParams(sp2, { replace: true });
  };

  const handleRoleChange = (newRole: RoleFilter) => {
    setRole(newRole);
    setPage(1);
  };

  if (loading && results.length === 0) {
    return <SocialSkeleton heading="People" rows={6} />;
  }

  if (error) {
    return (
      <main className="page people-page">
        <header className="page-header">
          <h1>People</h1>
          <p className="page-header__subtitle">
            Discover beach volleyball players and coaches
          </p>
        </header>
        <p className="auth-flash auth-flash-error">{error}</p>
      </main>
    );
  }

  return (
    <main className="page people-page">
      <header className="page-header">
        <h1>People</h1>
        <p className="page-header__subtitle">
          Discover beach volleyball players and coaches
        </p>
      </header>

      <div className="search-toolbar">
        <form onSubmit={handleSearchSubmit} className="search-toolbar__search">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            placeholder="Search by name or username..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search people"
          />
          {query && (
            <button
              type="button"
              className="search-clear"
              onClick={handleClearSearch}
              aria-label="Clear search"
            >
              <X size={16} />
            </button>
          )}
        </form>
        <div
          className="search-toolbar__filters"
          role="group"
          aria-label="Filter by role"
        >
          {["all", "player", "coach"].map((r) => (
            <button
              key={r}
              type="button"
              className={
                "filter-btn " + (role === r ? "filter-btn--active" : "")
              }
              onClick={() => handleRoleChange(r as RoleFilter)}
              aria-pressed={role === r}
            >
              {r === "all" ? (
                <Users size={14} aria-hidden="true" />
              ) : r === "player" ? (
                <User size={14} aria-hidden="true" />
              ) : (
                <UserPlus size={14} aria-hidden="true" />
              )}
              <span>{r.charAt(0).toUpperCase() + r.slice(1)}</span>
            </button>
          ))}
        </div>
      </div>

      {results.length === 0 ? (
        <div className="empty-state">
          {query.length >= 2 ? (
            <>
              <Users size={64} aria-hidden="true" />
              <h2>No people found</h2>
              <p>Try adjusting your search or filters.</p>
            </>
          ) : query.length > 0 ? (
            <>
              <Search size={64} aria-hidden="true" />
              <h2>Keep typing...</h2>
              <p>Enter at least 2 characters to search.</p>
            </>
          ) : (
            <>
              <Users size={64} aria-hidden="true" />
              <h2>Discover People</h2>
              <p>
                Search for beach volleyball players and coaches by name or
                username.
              </p>
            </>
          )}
          <Link to="/people" className="btn btn-primary">
            <UserPlus size={14} aria-hidden="true" />
            <span>Browse all</span>
          </Link>
        </div>
      ) : (
        <>
          <ul className="results-list" role="list">
            {results.map((person) => (
              <li key={person.id} className="result-item">
                <div className="result-info">
                  <AccountCard account={person} showAction />
                </div>
              </li>
            ))}
          </ul>

          {totalPages > 1 && (
            <nav className="pagination" aria-label="People pagination">
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
              >
                <ChevronLeft size={16} /> Previous
              </button>
              <span className="pagination-info">
                Page {page} of {totalPages} ({total} result
                {total !== 1 ? "s" : ""})
              </span>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
              >
                Next <ChevronRight size={16} />
              </button>
            </nav>
          )}
        </>
      )}
    </main>
  );
}
