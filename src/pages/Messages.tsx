import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { MessageCircle, Search, User, X, ChevronLeft, ChevronRight, Send } from "lucide-react";
import { api, type ConversationSummary, type PeopleAccountSummary } from "../api";
import { useAuth } from "../auth/AuthContext";
import { AuthorizedImage } from "../components/profile/AuthorizedImage";
import { emitNotificationsChanged } from "../services/notificationEvents";
import { ErrorBoundary } from "../components/ErrorBoundary";

const PER_PAGE = 20;

function formatTime(value: string): string {
  const date = new Date(value);
  const sameDay = new Date().toDateString() === date.toDateString();
  return sameDay
    ? date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString();
}

/**
 * Recipient picker for starting a conversation. Uses the existing member
 * search endpoint; the API decides whether the pair is permitted (blocked
 * accounts are rejected server-side and the error is surfaced verbatim).
 */
function NewConversationSearch({
  onStart,
  startingId,
}: {
  onStart: (account: PeopleAccountSummary) => void;
  startingId: number | null;
}) {
  const [term, setTerm] = useState("");
  const [results, setResults] = useState<PeopleAccountSummary[]>([]);
  const [searching, setSearching] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    if (timer.current) window.clearTimeout(timer.current);
    if (term.trim().length < 2) {
      setResults([]);
      return;
    }
    timer.current = window.setTimeout(async () => {
      setSearching(true);
      try {
        const response = await api.searchPeople({ q: term.trim(), per_page: 8, friend_only: true });
        setResults(response.data);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [term]);

  const showResults = term.trim().length >= 2;

  return (
    <section className="messages-new" aria-label="Start a new conversation">
      <label className="messages-new__label" htmlFor="messages-new-search">
        <Send size={16} aria-hidden="true" /> New conversation
      </label>
      <div className="search-box">
        <Search size={18} aria-hidden="true" />
        <input
          id="messages-new-search"
          type="search"
          placeholder="Search accounts by name…"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          aria-describedby="messages-new-help"
        />
        {term && (
          <button type="button" className="search-clear" onClick={() => { setTerm(""); setResults([]); }} aria-label="Clear search">
            <X size={16} />
          </button>
        )}
      </div>
      <p id="messages-new-help" className="messages-new__help">
        Pick an account to open (or resume) your private conversation with them.
      </p>
      {showResults && (
        <ul className="messages-new__results" role="listbox" aria-label="Search results">
          {searching && <li className="messages-new__empty">Searching…</li>}
          {!searching && results.length === 0 && <li className="messages-new__empty">No accounts found</li>}
          {!searching && results.map((account) => (
            <li key={account.id}>
              <button
                type="button"
                className="messages-new__result"
                onClick={() => onStart(account)}
                disabled={startingId === account.id}
              >
                <AuthorizedImage
                  path={account.avatar_url ?? null}
                  alt=""
                  className="messages-avatar messages-avatar--sm"
                  fallback={<User size={18} aria-hidden="true" />}
                />
                <span>{account.display_name}</span>
                <a href={`/profiles/${account.slug || account.id}`} className="messages-new__profile" onClick={(e) => e.stopPropagation()}>
                  View profile
                </a>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function MessagesInner() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [startingId, setStartingId] = useState<number | null>(null);

  const fetchConversations = useCallback(async (pageNum: number) => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.getConversations({ page: pageNum, per_page: PER_PAGE });
      setConversations(response.data);
      setPage(response.meta.page);
      setTotalPages(response.meta.total_pages);
      setTotal(response.meta.total);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load conversations");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchConversations(page);
  }, [fetchConversations, page]);

  const filtered = conversations.filter((conversation) =>
    (conversation.other_participant?.display_name ?? "").toLowerCase().includes(search.toLowerCase()),
  );

  const handleOpenConversation = (conversation: ConversationSummary) => {
    emitNotificationsChanged();
    // URLs identify the conversation by the other participant's slug — the same
    // slug as their public profile (/profiles/{slug}) — never by numeric id.
    navigate(`/messages/${conversation.other_participant?.slug}`);
  };

  const handleStart = async (account: PeopleAccountSummary) => {
    setStartingId(account.id);
    setError(null);
    try {
      const { conversation } = await api.startConversation(account.id);
      emitNotificationsChanged();
      navigate(`/messages/${conversation.other_participant?.slug}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not start the conversation");
    } finally {
      setStartingId(null);
    }
  };

  if (loading && conversations.length === 0) {
    return (
      <main className="page" aria-busy="true">
        <p className="auth-flash">Loading messages…</p>
      </main>
    );
  }

  return (
    <main className="page messages-page">
      <header className="page-header">
        <h1>Messages</h1>
        <p className="page-header__subtitle">{total} conversation{total === 1 ? "" : "s"}</p>
      </header>

      {error && <p className="auth-flash auth-flash-error" role="alert">{error}</p>}

      <NewConversationSearch onStart={handleStart} startingId={startingId} />

      <div className="messages-toolbar">
        <div className="search-box">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            placeholder="Filter conversations…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Escape") setSearch(""); }}
            aria-label="Filter conversations"
          />
          {search && (
            <button type="button" className="search-clear" onClick={() => setSearch("")} aria-label="Clear filter">
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="messages-empty">
          <MessageCircle size={48} aria-hidden="true" />
          <h2>No conversations yet</h2>
          <p>Start one by searching for an account above.</p>
        </div>
      ) : (
        <ul className="messages-list" role="list">
          {filtered.map((conversation) => {
            const other = conversation.other_participant;
            const mine = user?.account_id;
            const unread = conversation.unread_count > 0;
            return (
              <li key={conversation.id} className={`messages-item${unread ? " messages-item--unread" : ""}`}>
                <button
                  type="button"
                  className="messages-item__link"
                  onClick={() => handleOpenConversation(conversation)}
                >
                  <AuthorizedImage
                    path={other?.avatar_url ?? null}
                    alt=""
                    className="messages-avatar"
                    fallback={<User size={24} aria-hidden="true" />}
                  />
                  <span className="messages-item__body">
                    <span className="messages-item__top">
                      <span className="messages-name">{other?.display_name ?? "Unknown account"}</span>
                      <span className="messages-time">
                        {formatTime(conversation.last_message?.created_at ?? conversation.last_message_at)}
                      </span>
                    </span>
                    <span className="messages-item__bottom">
                      <span className="messages-preview">
                        {conversation.last_message
                          ? `${conversation.last_message.sender_id === mine ? "You: " : ""}${conversation.last_message.body}`
                          : "No messages yet"}
                      </span>
                      {unread && (
                        <span className="messages-unread-badge" aria-label={`${conversation.unread_count} unread`}>
                          {conversation.unread_count > 99 ? "99+" : conversation.unread_count}
                        </span>
                      )}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {totalPages > 1 && (
        <nav className="pagination" aria-label="Conversations pagination">
          <button className="btn btn-ghost btn-sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>
            <ChevronLeft size={16} /> Previous
          </button>
          <span className="pagination-info">Page {page} of {totalPages}</span>
          <button className="btn btn-ghost btn-sm" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages}>
            Next <ChevronRight size={16} />
          </button>
        </nav>
      )}
    </main>
  );
}

/**
 * Messages inbox (IDENTITY-291 Phase 2): the caller's one-to-one conversations,
 * newest activity first, with unread badges and a last-message preview.
 *
 * Text-only: there is no attachment, camera or upload control anywhere in this
 * screen, by design.
 */
export default function Messages() {
  return (
    <ErrorBoundary fallback={<div className="page"><p className="auth-flash auth-flash-error">Failed to load Messages. Please try again.</p></div>}>
      <MessagesInner />
    </ErrorBoundary>
  );
}
