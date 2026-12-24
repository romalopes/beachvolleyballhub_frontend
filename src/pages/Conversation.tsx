import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, User } from "lucide-react";
import { api, type ConversationPayload, type MessagePayload } from "../api";
import { useAuth } from "../auth/AuthContext";
import { AuthorizedImage } from "../components/profile/AuthorizedImage";
import { emitNotificationsChanged } from "../services/notificationEvents";
import { MessageThread } from "../components/messaging/MessageThread";

const PAGE_SIZE = 30;
// Fallback refresh when the socket is unavailable; the API list is always
// authoritative (plan §6.5).
const REFRESH_MS = 10_000;

/**
 * One private conversation (IDENTITY-291 Phase 2): chronological thread,
 * text-only composer, sender distinction, timestamps, edit/delete on own
 * messages, tombstones for deleted ones.
 *
 * The API is the security boundary: a conversation the caller does not
 * participate in answers 404 and this screen renders the not-found state.
 */
export default function Conversation() {
  const { slug } = useParams();
  const { user } = useAuth();

  const [conversation, setConversation] = useState<ConversationPayload | null>(null);
  const [messages, setMessages] = useState<MessagePayload[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const mine = user?.account_id ?? -1;
  // The numeric conversation id is only known after the slug lookup succeeds.
  const conversationId = conversation?.id ?? null;

  const load = useCallback(async () => {
    if (!slug) return;
    try {
      // Resolve the conversation by the other participant's slug first; the
      // message endpoints need its numeric id, which only this lookup provides.
      const conversationResponse = await api.getConversationBySlug(slug);
      const resolved = conversationResponse.conversation;
      const messagesResponse = await api.getConversationMessages(resolved.id, {
        page: 1,
        per_page: PAGE_SIZE,
      });
      setConversation(resolved);
      setMessages(messagesResponse.data);
      setHasMore(messagesResponse.meta.page < messagesResponse.meta.total_pages);
      setNotFound(false);
      setError(null);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load the conversation";
      if (/404|not found/i.test(message)) setNotFound(true);
      else setError(message);
    } finally {
      setLoading(false);
    }
  }, [slug]);

  // Initial load marks the conversation read, which refreshes every badge.
  useEffect(() => {
    load();
  }, [load]);

  // Mark read once the conversation has been resolved by slug.
  useEffect(() => {
    if (conversationId == null) return;
    api
      .markConversationRead(conversationId)
      .then(() => emitNotificationsChanged())
      .catch(() => undefined);
  }, [conversationId]);

  // Fallback refresh: polite polling only, no socket dependency.
  useEffect(() => {
    if (notFound) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [load, notFound]);


  const handleSend = async (event: React.FormEvent) => {
    event.preventDefault();
    const body = draft.trim();
    if (!body || sending || conversationId == null) return;
    setSending(true);
    setError(null);
    try {
      await api.sendMessage(conversationId, body);
      setDraft("");
      await load();
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not send the message");
    } finally {
      setSending(false);
    }
  };

  const handleEditSave = async (message: MessagePayload, body: string) => {
    try {
      await api.editMessage(message.id, body);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not edit the message");
    }
  };

  const handleDelete = async (message: MessagePayload) => {
    if (!window.confirm("Delete this message? Participants will see a tombstone.")) return;
    try {
      await api.deleteMessage(message.id);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not delete the message");
    }
  };

  if (loading) {
    return (
      <main className="page" aria-busy="true">
        <p className="auth-flash">Loading conversation…</p>
      </main>
    );
  }

  if (notFound) {
    return (
      <main className="page">
        <p className="auth-flash auth-flash-error">Conversation not found.</p>
        <Link className="btn btn-ghost" to="/messages">
          <ArrowLeft size={16} /> Back to Messages
        </Link>
      </main>
    );
  }

  const other = conversation?.other_participant;

  return (
    <main className="page conversation-page">
      <header className="conversation-header">
        <Link to="/messages" className="btn btn-ghost btn-sm" aria-label="Back to Messages">
          <ArrowLeft size={16} />
        </Link>
        <AuthorizedImage
          path={other?.avatar_url ?? null}
          alt=""
          className="messages-avatar messages-avatar--sm"
          fallback={<User size={18} aria-hidden="true" />}
        />
        <div className="conversation-header__identity">
          {other?.slug ? (
            <Link to={`/profiles/${other.slug}`} className="conversation-name">
              {other.display_name}
            </Link>
          ) : (
            <span className="conversation-name">{other?.display_name ?? "Unknown account"}</span>
          )}
        </div>
      </header>

      {error && <p className="auth-flash auth-flash-error" role="alert">{error}</p>}

      <MessageThread messages={messages} mine={mine} onEditSave={handleEditSave} onDelete={handleDelete} />

      {hasMore && (
        <p className="messages-thread__more">
          Older messages are available — pagination keeps the thread light.
        </p>
      )}

      <form className="message-composer" onSubmit={handleSend}>
        <label className="sr-only" htmlFor="message-composer-input">Message text</label>
        <textarea
          id="message-composer-input"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              handleSend(event);
            }
          }}
          rows={2}
          maxLength={4000}
          placeholder="Write a message…"
          disabled={sending}
        />
        <button type="submit" className="btn btn-primary" disabled={sending || !draft.trim()}>
          {sending ? "Sending…" : "Send"}
        </button>
      </form>
      <div ref={bottomRef} />
    </main>
  );
}
