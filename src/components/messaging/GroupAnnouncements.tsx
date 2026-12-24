import { useCallback, useEffect, useState } from "react";
import { Megaphone, Pencil, Trash2, User, X } from "lucide-react";
import { api, type AnnouncementPayload } from "../../api";
import { AuthorizedImage } from "../profile/AuthorizedImage";
import { emitNotificationsChanged } from "../../services/notificationEvents";

const PER_PAGE = 20;

interface GroupAnnouncementsProps {
  groupId: number | string;
  /**
   * Whether to render the owner's composer. This is an affordance decision
   * only: the API enforces owner-only publishing, and a forbidden response is
   * surfaced verbatim (the UI is never the security boundary).
   */
  isOwner: boolean;
}

/**
 * Group announcements area (IDENTITY-291 Phase 4).
 *
 * The current group owner can publish a text announcement; every current
 * member reads the history chronologically. There is deliberately no reply
 * composer and no attachment control: announcements are owner-published and
 * text-only, and member group chat is out of scope.
 */
export function GroupAnnouncements({ groupId, isOwner }: GroupAnnouncementsProps) {
  const [announcements, setAnnouncements] = useState<AnnouncementPayload[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [published, setPublished] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.getGroupAnnouncements(groupId, { per_page: PER_PAGE });
      setAnnouncements(response.data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load announcements");
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  useEffect(() => {
    load();
  }, [load]);

  const handlePublish = async (event: React.FormEvent) => {
    event.preventDefault();
    const body = draft.trim();
    if (!body || publishing) return;
    setPublishing(true);
    setError(null);
    setPublished(false);
    try {
      await api.publishGroupAnnouncement(groupId, body);
      setDraft("");
      setPublished(true);
      emitNotificationsChanged();
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not publish the announcement");
    } finally {
      setPublishing(false);
    }
  };

  return (
    <section className="detail-section group-announcements" aria-label="Announcements">
      <h2>Announcements</h2>

      {error && <p className="auth-flash auth-flash-error" role="alert">{error}</p>}
      {published && <p className="auth-flash auth-flash-success" role="status">Announcement published.</p>}

      {isOwner && (
        <form className="announcement-composer" onSubmit={handlePublish}>
          <label className="sr-only" htmlFor="announcement-body">Announcement text</label>
          <textarea
            id="announcement-body"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            rows={3}
            maxLength={4000}
            placeholder="Share something with every member of this group…"
            disabled={publishing}
          />
          <div className="announcement-composer__actions">
            <span className="announcement-composer__hint">Text only — attachments are not supported.</span>
            <button type="submit" className="btn btn-primary" disabled={publishing || !draft.trim()}>
              <Megaphone size={14} aria-hidden="true" /> {publishing ? "Publishing…" : "Send announcement"}
            </button>
          </div>
        </form>
      )}

      {loading && announcements.length === 0 ? (
        <p className="auth-flash" aria-busy="true">Loading announcements…</p>
      ) : announcements.length === 0 ? (
        <p className="group-announcements__empty">
          {isOwner ? "No announcements yet — publish the first one above." : "No announcements yet."}
        </p>
      ) : (
        <ul className="announcement-list" role="list">
          {announcements.map((announcement) => (
            <AnnouncementRow
              key={announcement.id}
              announcement={announcement}
              canManage={isOwner}
              onChanged={load}
              onError={setError}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

interface AnnouncementRowProps {
  announcement: AnnouncementPayload;
  canManage: boolean;
  onChanged: () => void;
  onError: (message: string | null) => void;
}

/** One announcement row: author, timestamp, edited state, owner-only actions. */
function AnnouncementRow({ announcement, canManage, onChanged, onError }: AnnouncementRowProps) {
  const [editing, setEditing] = useState(false);
  const [editDraft, setEditDraft] = useState("");

  const handleEditSave = async () => {
    const body = editDraft.trim();
    if (!body) return;
    try {
      await api.editGroupAnnouncement(announcement.id, body);
      setEditing(false);
      onChanged();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : "Could not edit the announcement");
    }
  };

  const handleDelete = async () => {
    if (!window.confirm("Remove this announcement? Members keep the notification they received.")) return;
    try {
      await api.deleteGroupAnnouncement(announcement.id);
      onChanged();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : "Could not remove the announcement");
    }
  };

  return (
    <li className="announcement-item">
      <div className="announcement-item__head">
        <AuthorizedImage
          path={announcement.author?.avatar_url ?? null}
          alt=""
          className="messages-avatar messages-avatar--sm"
          fallback={<User size={16} aria-hidden="true" />}
        />
        <span className="announcement-author">{announcement.author?.display_name ?? "Unknown"}</span>
        <span className="announcement-time">
          {new Date(announcement.created_at).toLocaleString()}
          {announcement.edited && " · edited"}
        </span>
        {canManage && !editing && (
          <span className="message-actions">
            <button
              type="button"
              className="message-action"
              aria-label="Edit announcement"
              onClick={() => {
                setEditDraft(announcement.body ?? "");
                setEditing(true);
              }}
            >
              <Pencil size={14} />
            </button>
            <button type="button" className="message-action" aria-label="Remove announcement" onClick={handleDelete}>
              <Trash2 size={14} />
            </button>
          </span>
        )}
      </div>
      {editing ? (
        <form
          className="announcement-edit-form"
          onSubmit={(event) => {
            event.preventDefault();
            handleEditSave();
          }}
        >
          <textarea
            value={editDraft}
            onChange={(event) => setEditDraft(event.target.value)}
            rows={3}
            maxLength={4000}
            aria-label="Edited announcement text"
            autoFocus
          />
          <div className="announcement-composer__actions">
            <button type="submit" className="btn btn-primary btn-sm">Save</button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              aria-label="Cancel edit"
              onClick={() => setEditing(false)}
            >
              <X size={14} /> Cancel
            </button>
          </div>
        </form>
      ) : (
        <p className="announcement-body">{announcement.body}</p>
      )}
    </li>
  );
}
