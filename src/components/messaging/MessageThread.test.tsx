import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { MessagePayload } from "../../api";
import { MessageThread } from "./MessageThread";

const alice: MessagePayload["sender"] = { id: 1, slug: "alice", display_name: "Alice", avatar_url: null };
const bruno: MessagePayload["sender"] = { id: 2, slug: "bruno", display_name: "Bruno", avatar_url: null };

function message(overrides: Partial<MessagePayload> = {}): MessagePayload {
  return {
    id: 1,
    conversation_id: 5,
    sender: alice,
    body: "Hello",
    deleted: false,
    edited: false,
    edited_at: null,
    created_at: "2026-12-23T10:00:00Z",
    ...overrides,
  };
}

describe("MessageThread", () => {
  it("aligns and styles the viewer's own messages, not the other side's", () => {
    render(
      <MessageThread
        messages={[message({ body: "from Alice" }), message({ id: 2, sender: bruno, body: "from Bruno" })]}
        mine={1}
        onEditSave={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    const own = screen.getByText("from Alice").closest("li");
    const theirs = screen.getByText("from Bruno").closest("li");
    expect(own).toHaveClass("message-bubble--own");
    expect(theirs).not.toHaveClass("message-bubble--own");
  });

  it("shows edit and delete actions only on the viewer's own messages", () => {
    render(
      <MessageThread
        messages={[message({ body: "mine" }), message({ id: 2, sender: bruno, body: "theirs" })]}
        mine={1}
        onEditSave={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    expect(screen.getAllByLabelText("Edit message")).toHaveLength(1);
    expect(screen.getAllByLabelText("Delete message")).toHaveLength(1);
  });

  it("renders a tombstone for a deleted message and never its body", () => {
    render(
      <MessageThread
        messages={[message({ deleted: true, body: null })]}
        mine={1}
        onEditSave={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    expect(screen.getByText("This message was deleted.")).toBeInTheDocument();
    expect(screen.queryByText("Hello")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Edit message")).not.toBeInTheDocument();
  });

  it("marks edited messages and offers an inline edit that calls onEditSave", async () => {
    const onEditSave = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(
      <MessageThread
        messages={[message({ edited: true, body: "draft" })]}
        mine={1}
        onEditSave={onEditSave}
        onDelete={vi.fn()}
      />,
    );

    expect(screen.getByText(/edited/)).toBeInTheDocument();

    await user.click(screen.getByLabelText("Edit message"));
    const input = screen.getByLabelText("Edited message text");
    await user.clear(input);
    await user.type(input, "final text");
    await user.click(screen.getByLabelText("Save edit"));

    expect(onEditSave).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }), "final text");
  });

  it("reports the delete action to the caller", async () => {
    const onDelete = vi.fn();
    const user = userEvent.setup();
    render(
      <MessageThread messages={[message()]} mine={1} onEditSave={vi.fn()} onDelete={onDelete} />,
    );

    await user.click(screen.getByLabelText("Delete message"));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it("has no attachment, camera or upload affordance", () => {
    const { container } = render(
      <MessageThread messages={[message()]} mine={1} onEditSave={vi.fn()} onDelete={vi.fn()} />,
    );

    expect(container.querySelectorAll("input[type='file']")).toHaveLength(0);
    expect(container.textContent?.toLowerCase()).not.toContain("attach");
  });
});
