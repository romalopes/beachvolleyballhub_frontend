import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { playingProposalsApi } from "../../api";
import { useAuth } from "../../auth/AuthContext";
import ProposalsPanel from "./ProposalsPanel";

vi.mock("../../api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api")>();
  return {
    ...actual,
    playingProposalsApi: {
      ...actual.playingProposalsApi,
      listForGroup: vi.fn(),
      listForOrganisation: vi.fn(),
      createForGroup: vi.fn(),
      cancel: vi.fn(),
      setResponse: vi.fn(),
      withdrawResponse: vi.fn(),
    },
  };
});

vi.mock("../../auth/AuthContext", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../auth/AuthContext")>();
  return {
    ...actual,
    useAuth: vi.fn(() => ({ user: { id: 1 }, loading: false })),
  };
});

const mockedPlaying = vi.mocked(playingProposalsApi, true);

function proposal(overrides: Record<string, unknown> = {}) {
  return {
    id: 5,
    title: "Saturday 9am",
    description: "Bring sunscreen",
    location_text: "Brighton Beach",
    starts_at: "2026-12-26T22:00:00.000Z",
    ends_at: "2026-12-27T00:00:00.000Z",
    status: "open",
    status_label: "Open",
    owner_type: "group",
    max_players: 2,
    can_play_count: 1,
    maybe_count: 1,
    cant_play_count: 0,
    is_full: false,
    my_response: null,
    can_edit: true,
    rosters: {
      can_play: [{ account_id: 2, name: "Coach Account" }],
      maybe: [{ account_id: 3, name: "Player Account" }],
      cant_play: [],
    },
    created_by: { account_id: 2, name: "Coach Account" },
    ...overrides,
  } as never;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useAuth).mockReturnValue({ user: { id: 1 }, loading: false } as never);
});

function renderPanel() {
  return render(<ProposalsPanel ownerType="group" ownerId="7" ownerLabel="Beach Squad" />);
}

describe("ProposalsPanel", () => {
  it("lists proposals with slot, counts and rosters, and shows the full note only to non-participants", async () => {
    mockedPlaying.listForGroup.mockResolvedValue([
      proposal(),
      proposal({ id: 6, title: "Full game", is_full: true, my_response: null }),
    ]);

    renderPanel();

    expect(await screen.findByText("Saturday 9am")).toBeInTheDocument();
    expect(screen.getAllByText(/Brighton Beach/).length).toBe(2);
    // Both fixture proposals carry the same can-play roster.
    expect(screen.getAllByText("Coach Account").length).toBe(2);
    expect(screen.getAllByText(/Full — all places are taken/).length).toBe(1);
  });

  it("answers with the pressed state and mirrors the server payload", async () => {
    const user = userEvent.setup();
    mockedPlaying.listForGroup.mockResolvedValue([proposal()]);
    mockedPlaying.setResponse.mockResolvedValue(
      proposal({ my_response: "can_play", can_play_count: 2 }),
    );

    renderPanel();
    await screen.findByText("Saturday 9am");

    await user.click(screen.getByRole("button", { name: "Maybe" }));
    expect(mockedPlaying.setResponse).toHaveBeenCalledWith(5, "maybe");
    await screen.findByText("Response saved.");
  });

  it("surfaces the server's full-proposal wording on a capped answer", async () => {
    const user = userEvent.setup();
    mockedPlaying.listForGroup.mockResolvedValue([proposal()]);
    mockedPlaying.setResponse.mockRejectedValue(
      Object.assign(new Error("Proposal is full (2 / 2 players)"), {
        status: 422,
        errorCode: "proposal_full",
      }),
    );

    renderPanel();
    await screen.findByText("Saturday 9am");

    await user.click(screen.getByRole("button", { name: "Can play" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Proposal is full (2 / 2 players)");
  });

  it("creates a proposal through the form with absolute instants", async () => {
    const user = userEvent.setup();
    mockedPlaying.listForGroup.mockResolvedValue([]);
    mockedPlaying.createForGroup.mockResolvedValue(proposal());

    renderPanel();
    await user.click(await screen.findByRole("button", { name: "Propose a game" }));
    await user.type(screen.getByLabelText("Title"), "Beach night");
    await user.clear(screen.getByLabelText("Starts"));
    await user.type(screen.getByLabelText("Starts"), "18:00");
    await user.click(screen.getByRole("button", { name: "Create proposal" }));

    await waitFor(() => {
      expect(mockedPlaying.createForGroup).toHaveBeenCalled();
    });
    const input = mockedPlaying.createForGroup.mock.calls[0][1];
    expect(input.title).toBe("Beach night");
    expect(new Date(input.starts_at).getHours()).toBe(18);
  });

  it("keeps the empty state when the owner has no proposals", async () => {
    mockedPlaying.listForGroup.mockResolvedValue([]);
    renderPanel();
    expect(await screen.findByText(/No proposals yet/i)).toBeInTheDocument();
  });
});