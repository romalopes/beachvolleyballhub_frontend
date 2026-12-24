import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, type AnnouncementPayload } from "../../api";
import { GroupAnnouncements } from "./GroupAnnouncements";

vi.mock("../../api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api")>();
  return {
    ...actual,
    api: {
      ...actual.api,
      getGroupAnnouncements: vi.fn(),
      publishGroupAnnouncement: vi.fn(),
      editGroupAnnouncement: vi.fn(),
      deleteGroupAnnouncement: vi.fn(),
    },
  };
});

const mockedApi = vi.mocked(api, true);

const announcement: AnnouncementPayload = {
  id: 3,
  group_id: 1,
  author: { id: 2, slug: "coach", display_name: "Coach Rita", avatar_url: null },
  body: "Training moved to Saturday.",
  deleted: false,
  edited: false,
  edited_at: null,
  created_at: "2026-12-23T09:00:00Z",
};

beforeEach(() => {
  vi.clearAllMocks();
  mockedApi.getGroupAnnouncements.mockResolvedValue({
    data: [announcement],
    meta: { page: 1, per_page: 20, total: 1, total_pages: 1 },
  });
});

describe("GroupAnnouncements", () => {
  it("shows the announcement history with author and timestamp to members", async () => {
    render(<GroupAnnouncements groupId={1} isOwner={false} />);

    expect(await screen.findByText("Training moved to Saturday.")).toBeInTheDocument();
    expect(screen.getByText("Coach Rita")).toBeInTheDocument();
    expect(mockedApi.getGroupAnnouncements).toHaveBeenCalledWith(1, { per_page: 20 });
  });

  it("hides the composer from ordinary members", async () => {
    render(<GroupAnnouncements groupId={1} isOwner={false} />);

    await screen.findByText("Training moved to Saturday.");
    expect(screen.queryByLabelText("Announcement text")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /send announcement/i })).not.toBeInTheDocument();
  });

  it("offers the owner a text-only composer and publishes through the API", async () => {
    mockedApi.publishGroupAnnouncement.mockResolvedValue({ announcement });
    const user = userEvent.setup();
    render(<GroupAnnouncements groupId={1} isOwner />);

    const composer = await screen.findByLabelText("Announcement text");
    await user.type(composer, "Court 3 is booked for us.");
    await user.click(screen.getByRole("button", { name: /send announcement/i }));

    await waitFor(() =>
      expect(mockedApi.publishGroupAnnouncement).toHaveBeenCalledWith(1, "Court 3 is booked for us."),
    );
    expect(await screen.findByRole("status")).toHaveTextContent("Announcement published.");
  });

  it("never renders a reply composer or attachment control", async () => {
    render(<GroupAnnouncements groupId={1} isOwner />);

    await screen.findByText("Training moved to Saturday.");

    expect(screen.queryByRole("button", { name: /reply/i })).not.toBeInTheDocument();
    expect(document.querySelectorAll("input[type='file']")).toHaveLength(0);
    expect(document.body.textContent?.toLowerCase()).not.toContain("attach a");
  });

  it("surfaces a forbidden publish attempt verbatim instead of hiding it", async () => {
    mockedApi.publishGroupAnnouncement.mockRejectedValue(new Error("Only the current group owner can publish an announcement"));
    const user = userEvent.setup();
    render(<GroupAnnouncements groupId={1} isOwner />);

    await user.type(await screen.findByLabelText("Announcement text"), "usurpation");
    await user.click(screen.getByRole("button", { name: /send announcement/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Only the current group owner can publish an announcement",
    );
  });

  it("marks edited announcements in the history", async () => {
    mockedApi.getGroupAnnouncements.mockResolvedValue({
      data: [{ ...announcement, edited: true, edited_at: "2026-12-23T10:00:00Z" }],
      meta: { page: 1, per_page: 20, total: 1, total_pages: 1 },
    });

    render(<GroupAnnouncements groupId={1} isOwner={false} />);

    expect(await screen.findByText(/· edited/)).toBeInTheDocument();
  });
});
