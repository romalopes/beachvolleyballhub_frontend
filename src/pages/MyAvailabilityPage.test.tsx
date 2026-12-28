import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, playingAvailabilityApi, playingProposalsApi } from "../api";
import { useAuth } from "../auth/AuthContext";
import MyAvailabilityPage from "./MyAvailabilityPage";

vi.mock("../api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api")>();
  return {
    ...actual,
    api: {
      ...actual.api,
      groups: vi.fn(),
      organisations: vi.fn(),
    },
    playingAvailabilityApi: {
      ...actual.playingAvailabilityApi,
      listForGroup: vi.fn(),
      listForOrganisation: vi.fn(),
      week: vi.fn(),
    },
    playingProposalsApi: {
      ...actual.playingProposalsApi,
      listForGroup: vi.fn(),
      listForOrganisation: vi.fn(),
    },
  };
});

vi.mock("../auth/AuthContext", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../auth/AuthContext")>();
  return {
    ...actual,
    useAuth: vi.fn(() => ({ user: { id: 1 }, loading: false })),
  };
});

const mockedApi = vi.mocked(api, true);
const mockedPlaying = vi.mocked(playingAvailabilityApi, true);
const mockedProposals = vi.mocked(playingProposalsApi, true);

const weekPayload = {
  id: 11,
  status: "open",
  status_label: "Open",
  starts_on: "2026-01-05",
  timezone: "UTC",
  slot_minutes: 60,
  participants_count: 1,
  max_participants: null,
  is_participant: false,
  is_full: false,
  can_edit: false,
  week: { start: "2026-01-05", end: "2026-01-11" },
  slots: [],
} as never;

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useAuth).mockReturnValue({ user: { id: 1 }, loading: false } as never);
  // The hub's default tab is "Propose a game"; give the panel an empty list
  // unless a test overrides it.
  mockedProposals.listForGroup.mockResolvedValue([]);
  mockedProposals.listForOrganisation.mockResolvedValue([]);
});

function renderPage() {
  return render(
    <MemoryRouter>
      <MyAvailabilityPage />
    </MemoryRouter>,
  );
}

describe("MyAvailabilityPage", () => {
  it("lists every group and organisation the account belongs to as a selectable board", async () => {
    mockedApi.groups.mockResolvedValue({
      data: [{ id: 7, name: "Beach Squad" } as never],
      meta: { page: 1, per_page: 20, total: 1, total_pages: 1 },
    } as never);
    mockedApi.organisations.mockResolvedValue({
      data: [{ id: 3, name: "CBVA" } as never],
      meta: { page: 1, per_page: 20, total: 1, total_pages: 1 },
    } as never);
    mockedPlaying.listForGroup.mockResolvedValue([]);
    mockedPlaying.listForOrganisation.mockResolvedValue([]);

    renderPage();

    expect(await screen.findByRole("button", { name: /Beach Squad/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /CBVA/ })).toBeInTheDocument();
    // The default tab is "Propose a game"; the first owner's (empty) proposals render.
    expect(await screen.findByText(/No proposals yet/i)).toBeInTheDocument();
    expect(mockedPlaying.listForGroup).toHaveBeenCalledWith("7");
    expect(mockedPlaying.listForOrganisation).toHaveBeenCalledWith("3");
  });

  it("defaults to the first owner that has an open schedule", async () => {
    mockedApi.groups.mockResolvedValue({
      data: [
        { id: 7, name: "Beach Squad" } as never,
        { id: 9, name: "Doubles Crew" } as never,
      ],
      meta: { page: 1, per_page: 20, total: 2, total_pages: 1 },
    } as never);
    mockedApi.organisations.mockResolvedValue({
      data: [],
      meta: { page: 1, per_page: 20, total: 0, total_pages: 0 },
    } as never);
    mockedPlaying.listForGroup.mockImplementation((id: number | string) =>
      String(id) === "9"
        ? Promise.resolve([
            {
              id: 11,
              title: "Tuesday night",
              status: "open",
              status_label: "Open",
              timezone: "UTC",
              slot_minutes: 60,
              participants_count: 1,
              max_participants: null,
            } as never,
          ])
        : Promise.resolve([]),
    );
    mockedPlaying.week.mockResolvedValue(weekPayload);

    renderPage();

    expect(await screen.findByRole("button", { name: /Doubles Crew/ })).toBeInTheDocument();

    // The weekly grid lives on the second tab now.
    await userEvent.click(screen.getByRole("tab", { name: "Weekly grid" }));
    await waitFor(() => {
      expect(mockedPlaying.week).toHaveBeenCalledWith(11, expect.any(String));
    });
    expect(await screen.findByText("Tuesday night")).toBeInTheDocument();
  });

  it("keeps the hub usable when one owner's board is not accessible", async () => {
    mockedApi.groups.mockResolvedValue({
      data: [{ id: 7, name: "Beach Squad" } as never],
      meta: { page: 1, per_page: 20, total: 1, total_pages: 1 },
    } as never);
    mockedApi.organisations.mockResolvedValue({
      data: [],
      meta: { page: 1, per_page: 20, total: 0, total_pages: 0 },
    } as never);
    const notFound = Object.assign(new Error("Not found"), { status: 404 });
    mockedPlaying.listForGroup.mockRejectedValue(notFound);

    renderPage();

    // The owner stays selectable and the proposals tab degrades to an empty
    // list instead of taking the whole page down.
    expect(await screen.findByRole("button", { name: /Beach Squad/ })).toBeInTheDocument();
    expect(await screen.findByText(/No proposals yet/i)).toBeInTheDocument();
  });

  it("shows an empty state for an account with no memberships", async () => {
    mockedApi.groups.mockResolvedValue({
      data: [],
      meta: { page: 1, per_page: 20, total: 0, total_pages: 0 },
    } as never);
    mockedApi.organisations.mockResolvedValue({
      data: [],
      meta: { page: 1, per_page: 20, total: 0, total_pages: 0 },
    } as never);

    renderPage();

    expect(await screen.findByText(/Nothing to show yet/i)).toBeInTheDocument();
  });
});