import { useEffect, useState, useCallback } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { UserCheck, UserX, Clock, ChevronLeft, ChevronRight, User } from "lucide-react";
import { api, type FriendshipSummary } from "../api";
import { SocialSkeleton } from "../components/social/SocialSkeleton";
import { AuthorizedImage } from "../components/profile/AuthorizedImage";

type Tab = "received" | "sent";

export default function FriendRequests() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>(searchParams.get("tab") as Tab || "received");
  const [requests, setRequests] = useState<FriendshipSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const perPage = 20;

  const fetchRequests = useCallback(async (pageNum: number = 1) => {
    setLoading(true);
    setError(null);
    try {
      const response = tab === "received"
        ? await api.getReceivedFriendRequests({ page: pageNum, per_page: perPage })
        : await api.getSentFriendRequests({ page: pageNum, per_page: perPage });
      setRequests(response.data);
      setPage(response.meta.page);
      setTotalPages(response.meta.total_pages);
      setTotal(response.meta.total);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load requests";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [tab, perPage]);

  // Single effect for tab changes - updates URL and fetches first page
  useEffect(() => {
    setSearchParams({ tab }, { replace: true });
    setPage(1);
    fetchRequests(1);
  }, [tab, fetchRequests, setSearchParams]);

  // Effect for page changes only
  useEffect(() => {
    if (page > 1) {
      fetchRequests(page);
    }
  }, [page, fetchRequests]);

  const handleAccept = async (friendshipId: number) => {
    try {
      await api.acceptFriendshipRequest(friendshipId);
      fetchRequests(page);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to accept request");
    }
  };

  const handleDecline = async (friendshipId: number) => {
    if (!window.confirm("Decline this friend request?")) return;
    try {
      await api.declineFriendshipRequest(friendshipId);
      fetchRequests(page);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to decline request");
    }
  };

  const handleCancel = async (friendshipId: number) => {
    if (!window.confirm("Cancel this friend request?")) return;
    try {
      await api.cancelFriendshipRequest(friendshipId);
      fetchRequests(page);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to cancel request");
    }
  };

  if (loading && requests.length === 0) {
    return <SocialSkeleton heading="Friend Requests" hasTabs />;
  }

  if (error) {
    return <main className="page"><p className="auth-flash auth-flash-error">{error}</p></main>;
  }
  return (
    <main className="page friend-requests-page">
      <header className="page-header">
        <h1>Friend Requests</h1>
        <div className="tab-switcher" role="tablist" aria-label="Request type">
          <button
            role="tab"
            aria-selected={tab === "received"}
            className={tab === "received" ? "request-tab request-tab--active" : "request-tab"}
            onClick={() => setTab("received")}
          >
            Received <span className="badge">{total}</span>
          </button>
          <button
            role="tab"
            aria-selected={tab === "sent"}
            className={tab === "sent" ? "request-tab request-tab--active" : "request-tab"}
            onClick={() => setTab("sent")}
          >
            Sent
          </button>
        </div>
      </header>

      {requests.length === 0 ? (
        <div className="requests-empty">
          {tab === "received" ? (
            <>
              <h2>No friend requests</h2>
              <p>When someone sends you a request, it will appear here.</p>
            </>
          ) : (
            <>
              <h2>No sent requests</h2>
              <p>Your pending friend requests will appear here.</p>
            </>
          )}
        </div>
      ) : (
        <ul className="requests-list" role="list">
          {requests.map((request) => {
            const other = request.viewer_is_requester ? request.recipient : request.requester;
            const isReceived = tab === "received";
            return (
              <li key={request.id} className="request-item">
                <Link to={`/profiles/${other.slug || other.id}`} className="request-link">
                  <AuthorizedImage
                    path={other.avatar_url}
                    alt=""
                    className="request-avatar"
                    fallback={<User size={24} aria-hidden="true" />}
                  />
                  <div className="request-info">
                    <span className="request-name">{other.display_name}</span>
                    <span className="request-meta">
                      {isReceived ? (
                        <>
                          <Clock size={14} aria-hidden="true" />
                          Requested {new Date(request.requested_at).toLocaleDateString()}
                        </>
                      ) : (
                        <>
                          <Clock size={14} aria-hidden="true" />
                          Sent {new Date(request.requested_at).toLocaleDateString()}
                        </>
                      )}
                    </span>
                  </div>
                </Link>
                <div className="request-actions">
                  {isReceived && (
                    <>
                      <button
                        className="btn btn-primary btn-sm"
                        onClick={() => handleAccept(request.id)}
                      >
                        <UserCheck size={14} aria-hidden="true" /> Accept
                      </button>
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => handleDecline(request.id)}
                      >
                        <UserX size={14} aria-hidden="true" /> Decline
                      </button>
                    </>
                  )}
                  {!isReceived && (
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => handleCancel(request.id)}
                    >
                      <UserX size={14} aria-hidden="true" /> Cancel
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {totalPages > 1 && (
        <nav className="pagination" aria-label="Requests pagination">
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