import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useParams } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, type ConversationSummary } from "../api";
import { AuthContext, type AuthContextValue } from "../auth/AuthContext";
import Messages from "./Messages";

vi.mock("../api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api")>();
  return {
    ...actual,
    api: {
      ...actual.api,
      getConversations: vi.fn(),
    },
  };
});

const mockedApi = vi.mocked(api, true);

const conversation: ConversationSummary = {
  id: 11,
  participants: [],
  other_participant: { id: 2, slug: "bruno", display_name: "Bruno Costa", avatar_url: null },
  last_message_at: "2026-12-23T10:00:00Z",
  last_read_at: null,
  archived_at: null,
  muted_at: null,
  created_at: "2026-12-23T09:00:00Z",
  unread_count: 3,
  last_message: { id: 9, body: "See you at training", sender_id: 2, created_at: "2026-12-23T10:00:00Z" },
};

const auth: AuthContextValue = {
  user: { id: 7, name: "Alex", email_address: "a@example.com", roles: ["player"], account_id: 1 },
  loading: false,
  login: vi.fn(),
  register: vi.fn(),
  resetPassword: vi.fn(),
  logout: vi.fn(),
  impersonation: { active: false, realAdmin: null },
  startImpersonating: vi.fn(),
  stopImpersonating: vi.fn(),
};

function renderInbox() {
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={["/messages"]}>
        <Messages />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Messages inbox", () => {
  it("lists the caller's conversations with sender-marked preview and unread badge", async () => {
    mockedApi.getConversations.mockResolvedValue({
      data: [conversation],
      meta: { page: 1, per_page: 20, total: 1, total_pages: 1 },
    });

    renderInbox();

    expect(await screen.findByText("Bruno Costa")).toBeInTheDocument();
    expect(screen.getByText("See you at training")).toBeInTheDocument();
    expect(screen.getByLabelText("3 unread")).toBeInTheDocument();
    expect(mockedApi.getConversations).toHaveBeenCalledWith({ page: 1, per_page: 20 });
  });

  it("marks previews of the caller's own last message with You:", async () => {
    mockedApi.getConversations.mockResolvedValue({
      data: [
        {
          ...conversation,
          last_message: { id: 9, body: "On my way", sender_id: 1, created_at: conversation.last_message_at },
          unread_count: 0,
        },
      ],
      meta: { page: 1, per_page: 20, total: 1, total_pages: 1 },
    });

    renderInbox();

    expect(await screen.findByText("You: On my way")).toBeInTheDocument();
  });

  it("renders the empty state when there are no conversations", async () => {
    mockedApi.getConversations.mockResolvedValue({
      data: [],
      meta: { page: 1, per_page: 20, total: 0, total_pages: 0 },
    });

    renderInbox();

    expect(await screen.findByText("No conversations yet")).toBeInTheDocument();
  });

  it("surfaces the API error instead of a blank screen", async () => {
    mockedApi.getConversations.mockRejectedValue(new Error("Failed to load conversations"));

    renderInbox();

    expect(await screen.findByRole("alert")).toHaveTextContent("Failed to load conversations");
  });

  it("never renders an attachment, camera or upload control", async () => {
    mockedApi.getConversations.mockResolvedValue({
      data: [conversation],
      meta: { page: 1, per_page: 20, total: 1, total_pages: 1 },
    });

    const { container } = renderInbox();
    await screen.findByText("Bruno Costa");

    expect(container.textContent?.toLowerCase()).not.toContain("attach");
    expect(container.querySelectorAll("input[type='file']")).toHaveLength(0);
  });
});

describe("Messages inbox navigation", () => {
  it("shows the conversation count subtitle from the API meta", async () => {
    mockedApi.getConversations.mockResolvedValue({
      data: [conversation],
      meta: { page: 1, per_page: 20, total: 4, total_pages: 1 },
    });

    renderInbox();
    await screen.findByText("Bruno Costa");

    await waitFor(() => expect(screen.getByText(/4 conversations/)).toBeInTheDocument());
  });

  it("opens a conversation by the other participant's slug, never the numeric id", async () => {
    mockedApi.getConversations.mockResolvedValue({
      data: [conversation],
      meta: { page: 1, per_page: 20, total: 1, total_pages: 1 },
    });

    function ThreadProbe() {
      const { slug } = useParams();
      return <div data-testid="thread-probe">{slug}</div>;
    }

    render(
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={["/messages"]}>
          <Routes>
            <Route path="/messages" element={<Messages />} />
            <Route path="/messages/:slug" element={<ThreadProbe />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    await userEvent.click(await screen.findByText("Bruno Costa"));

    expect(await screen.findByTestId("thread-probe")).toHaveTextContent("bruno");
    // The URL must carry the person's slug, not the conversation's numeric id.
    expect(screen.getByTestId("thread-probe")).not.toHaveTextContent("11");
  });
});
