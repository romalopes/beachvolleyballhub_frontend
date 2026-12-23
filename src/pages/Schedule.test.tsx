import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth/AuthProvider";
import { api, type TrainingSession } from "../api";
import Schedule from "./Schedule";

vi.mock("../api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api")>();
  return {
    ...actual,
    api: {
      me: vi.fn(),
      trainingSessions: vi.fn(),
      // The unified calendar hook fetches tournaments and training sessions in
      // parallel; leaving tournaments undefined made Promise.all reject before
      // either list could render.
      tournaments: vi.fn(),
    },
  };
});

const mockedApi = vi.mocked(api, true);
const playerUser = {
  id: 1,
  name: "Player",
  email_address: "player@x.com",
  roles: ["player"],
};

/** Local wall-clock date-time on today's date, matching isoOnToday in Training.test.tsx. */
function isoToday(hour: number): string {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour).toISOString();
}

const session = (overrides: Partial<TrainingSession>): TrainingSession => ({
  id: 1,
  title: "Morning Session",
  description: null,
  starts_at: isoToday(9),
  ends_at: isoToday(11),
  location: "Coogee Beach",
  status: "scheduled",
  visibility: "shared",
  created_by_id: 2,
  ...overrides,
});

const renderSchedule = () =>
  render(
    <MemoryRouter>
      <AuthProvider>
        <Schedule />
      </AuthProvider>
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  mockedApi.me.mockResolvedValue(playerUser);
  mockedApi.trainingSessions.mockResolvedValue([session({})]);
  mockedApi.tournaments.mockResolvedValue({
    data: [],
    meta: { page: 1, per_page: 100, total: 0, total_pages: 0 },
  });
});

afterEach(() => vi.clearAllMocks());

describe("Schedule — my schedule", () => {
  it("loads the shared schedule first", async () => {
    renderSchedule();

    expect(await screen.findByText("Morning Session")).toBeInTheDocument();
    // The schedule now asks for the visible month's grid range, not an
    // unfiltered list, so the request carries the window. "All" means no mine
    // key at all; the hook only adds mine when the personal filter is selected.
    const firstCall = mockedApi.trainingSessions.mock.calls[0][0];
    expect(firstCall).toEqual(
      expect.objectContaining({
        starts_at_from: expect.any(String),
        starts_at_to: expect.any(String),
      }),
    );
    expect(firstCall).not.toHaveProperty("mine");
  });

  it("refetches with mine=1 for the signed-in player", async () => {
    renderSchedule();
    await screen.findByText("Morning Session");

    mockedApi.trainingSessions.mockResolvedValue([
      session({ id: 7, title: "My Own Session" }),
    ]);
    await userEvent.click(
      screen.getByRole("checkbox", { name: /My schedule only/ }),
    );

    expect(mockedApi.trainingSessions).toHaveBeenLastCalledWith(
      expect.objectContaining({ mine: true, starts_at_from: expect.any(String), starts_at_to: expect.any(String) }),
      expect.anything(),
    );
    expect(
      (await screen.findAllByText("My Own Session")).length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("explains an empty personal schedule", async () => {
    mockedApi.trainingSessions.mockResolvedValue([]);
    renderSchedule();
    await screen.findByText("No scheduled sessions");

    await userEvent.click(
      screen.getByRole("checkbox", { name: /My schedule only/ }),
    );

    expect(mockedApi.trainingSessions).toHaveBeenLastCalledWith(
      expect.objectContaining({ mine: true, starts_at_from: expect.any(String), starts_at_to: expect.any(String) }),
      expect.anything(),
    );
    expect(
      await screen.findByText("No sessions for you yet"),
    ).toBeInTheDocument();
  });

  it("flags a private session", async () => {
    mockedApi.trainingSessions.mockResolvedValue([
      session({ visibility: "private", title: "One-to-one block work" }),
    ]);
    renderSchedule();

    expect(await screen.findByText("One-to-one block work")).toBeInTheDocument();
    expect(screen.getByText("Private")).toBeInTheDocument();
  });
});
