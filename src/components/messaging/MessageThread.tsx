import { useState } from "react";
import { Check, Pencil, Trash2, X } from "lucide-react";
import type { MessagePayload } from "../../api";
import { formatMessageTime } from "../../lib/formatMessageTime";

interface MessageThreadProps {
  messages: MessagePayload[];
  /** The viewer's account id; own messages align right and get actions. */
  mine: number;
  onEditSave: (message: MessagePayload, body: string) => void;
  onDelete: (message: MessagePayload) => void;
}

/**
 * Chronological message list for one conversation (IDENTITY-291 Phase 2).
 *
 * Sender distinction is alignment plus colour-token; deleted messages render a
 * tombstone (the API never serializes their body); editing is inline and
 * sender-only. No attachment, camera or upload affordance exists here — the
 * feature is text-only by design.
 */
export function MessageThread({ messages, mine, onEditSave, onDelete }: MessageThreadProps) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState("");

  const cancelEdit = () => {
    setEditingId(null);
    setEditDraft("");
  };

  return (
    <ol className="messages-thread" aria-label="Message history">
      {messages.map((message) => {
        const own = message.sender?.id === mine;
        const editing = editingId === message.id;
        return (
          <li key={message.id} className={`message-bubble${own ? " message-bubble--own" : ""}`}>
            {message.deleted ? (
              <span className="message-tombstone">This message was deleted.</span>
            ) : (
              <>
                <p className="message-body">{message.body}</p>
                <span className="message-meta">
                  {formatMessageTime(message.created_at)}
                  {message.edited && " · edited"}
                </span>
              </>
            )}
            {own && !message.deleted && !editing && (
              <span className="message-actions">
                <button
                  type="button"
                  className="message-action"
                  aria-label="Edit message"
                  onClick={() => {
                    setEditingId(message.id);
                    setEditDraft(message.body ?? "");
                  }}
                >
                  <Pencil size={14} />
                </button>
                <button
                  type="button"
                  className="message-action"
                  aria-label="Delete message"
                  onClick={() => onDelete(message)}
                >
                  <Trash2 size={14} />
                </button>
              </span>
            )}
            {own && !message.deleted && editing && (
              <form
                className="message-edit-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  const body = editDraft.trim();
                  if (!body) return;
                  onEditSave(message, body);
                  cancelEdit();
                }}
              >
                <input
                  value={editDraft}
                  onChange={(event) => setEditDraft(event.target.value)}
                  aria-label="Edited message text"
                  maxLength={4000}
                  autoFocus
                />
                <button type="submit" className="message-action" aria-label="Save edit">
                  <Check size={14} />
                </button>
                <button type="button" className="message-action" aria-label="Cancel edit" onClick={cancelEdit}>
                  <X size={14} />
                </button>
              </form>
            )}
          </li>
        );
      })}
    </ol>
  );
}
