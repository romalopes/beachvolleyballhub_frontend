import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, type Tournament, type WeatherResponse } from "../api";
import { useAuth } from "../auth/AuthContext";
import Home from "./Home";

vi.mock("../api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api")>();
  return {
    ...actual,
    api: {
      ...actual.api,
      disciplines: vi.fn(),
      skills: vi.fn(),
      drills: vi.fn(),
      trainingSessions: vi.fn(),
      tournaments: vi.fn(),
      weather: vi.fn(),
      geocode: vi.fn(),
      nearbyOrganisations: vi.fn(),
      getPeopleSuggestions: vi.fn(),
      getFriendships: vi.fn(),
      getPendingFriendRequestCount: vi.fn(),
    },
  };
});

const mockedApi = vi.mocked(api, true);

// Home reads the session to decide whether to load the friends strip, and the
// weather widget reads the AuthContext object directly through useContext, so
// the module is partially mocked: the real context stays exported.
vi.mock("../auth/AuthContext", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../auth/AuthContext")>();
  return {
    ...actual,
    // A vi.fn so a test can act as a signed-in reader (the social sections
    // only load for one) while every other test stays anonymous.
    useAuth: vi.fn(() => ({ user: null, loading: false })),
  };
});

function futureIso(daysFromNow: number, hour: number): string {
  const date = new Date();
  date.setDate(date.getDate() + daysFromNow);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useAuth).mockReturnValue({ user: null, loading: false } as never);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 9, 28, 12));
  vi.stubEnv("VITE_GOOGLE_MAPS_EMBED_API_KEY", "embed-key");
  mockedApi.disciplines.mockResolvedValue([]);
  mockedApi.skills.mockResolvedValue([]);
  mockedApi.drills.mockResolvedValue([]);
  mockedApi.trainingSessions.mockResolvedValue([]);
  mockedApi.tournaments.mockResolvedValue({
    data: [],
    meta: { page: 1, per_page: 100, total: 0, total_pages: 0 },
  });
  mockedApi.weather.mockResolvedValue({
    forecast: [],
    hourly: [],
    current: null,
    location: { latitude: -33.9, longitude: 151.2, timezone: "Australia/Sydney" },
    updated_at: "2026-10-28T00:00:00Z",
    stale: false,
    volleyball: null,
    attribution: { name: "WeatherAPI.com", url: "https://www.weatherapi.com/" },
  });
  mockedApi.nearbyOrganisations.mockResolvedValue({ organisations: [] });
  mockedApi.getPeopleSuggestions.mockResolvedValue({
    data: [],
    meta: { page: 1, per_page: 5, total: 0, total_pages: 0 },
  });
  mockedApi.geocode.mockResolvedValue({
    latitude: -33.92,
    longitude: 151.26,
    formatted_address: "Coogee NSW, Australia",
    locality: "Coogee",
    administrative_area: "NSW",
    country_code: "AU",
  });

  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: {
      getCurrentPosition: vi.fn((success: PositionCallback) => {
        success({
          coords: {
            latitude: -33.9,
            longitude: 151.2,
          },
        } as GeolocationPosition);
      }),
    },
  });
});

const tournament = (overrides: Partial<Tournament> = {}): Tournament => ({
  id: 2,
  slug: "future-sand-series",
  name: "Future Sand Series",
  organisation: { id: 1, name: "Beach Club", acronym: "BC" } as Tournament["organisation"],
  scope: "club",
  division_scheme: "letter",
  publication_state: "active",
  website_url: null,
  description: null,
  location_name: "Maroubra Beach",
  timezone: "UTC",
  all_day: false,
  starts_at: futureIso(7, 6),
  ends_at: futureIso(7, 10),
  created_by_account_id: 1,
  divisions: [],
  participations: [],
  watch_links: [],
  ...overrides,
});

function weatherWithHourly(): WeatherResponse {
  return {
    forecast: [],
    hourly: [
      {
        time: "2099-11-02 06:00",
        time_epoch: Date.parse("2099-11-02T06:00:00Z") / 1000,
        temperature_c: 24,
        feels_like_c: 25,
        condition: "Sunny",
        icon_url: null,
        rain_chance_percent: 5,
        wind_kph: 12,
        wind_gust_kph: 18,
        wind_direction: "NE",
      },
    ],
    current: null,
    location: { latitude: -33.9, longitude: 151.2, timezone: "UTC" },
    updated_at: "2099-11-02T05:00:00Z",
    stale: false,
    volleyball: null,
    attribution: { name: "WeatherAPI.com", url: "https://www.weatherapi.com/" },
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

function renderHome() {
  return render(
    <MemoryRouter>
      <Home />
    </MemoryRouter>,
  );
}

describe("Home people-you-may-know section", () => {
  // The social sections only load for a signed-in reader.
  function signIn() {
    vi.mocked(useAuth).mockReturnValue({
      user: {
        id: 1,
        name: "Player",
        email_address: "player@yahoo.com.br",
        roles: ["player"],
      },
      loading: false,
    } as never);
    mockedApi.getFriendships.mockResolvedValue({
      data: [],
      meta: { page: 1, per_page: 8, total: 0, total_pages: 0 },
    });
    mockedApi.getPendingFriendRequestCount.mockResolvedValue({ count: 0 });
  }

  it("explains a server failure and offers a retry instead of a dead error", async () => {
    signIn();
    mockedApi.getPeopleSuggestions.mockRejectedValueOnce(
      Object.assign(new Error("API Error: 500"), { status: 500 }),
    );

    renderHome();

    expect(
      await screen.findByText(
        "We couldn't load suggestions right now. Please try again.",
      ),
    ).toBeInTheDocument();

    const callsBeforeRetry = mockedApi.getPeopleSuggestions.mock.calls.length;
    const retry = screen.getByRole("button", { name: "Try again" });
    await userEvent.click(retry);

    await waitFor(() =>
      expect(mockedApi.getPeopleSuggestions.mock.calls.length).toBeGreaterThan(
        callsBeforeRetry,
      ),
    );
  });

  it("retries once on its own so a transient failure heals without a reload", async () => {
    signIn();
    mockedApi.getPeopleSuggestions.mockRejectedValueOnce(
      Object.assign(new Error("API Error: 500"), { status: 500 }),
    );

    renderHome();

    await screen.findByText(
      "We couldn't load suggestions right now. Please try again.",
    );

    await waitFor(
      () =>
        expect(mockedApi.getPeopleSuggestions.mock.calls.length).toBeGreaterThan(
          1,
        ),
      { timeout: 5000 },
    );
  });
});

describe("Home location search", () => {
  it("updates the map and external link when a textual location is submitted", async () => {
    const user = userEvent.setup();
    renderHome();

    const input = await screen.findByRole("searchbox", { name: "Search for a location" });
    await waitFor(() => expect(screen.getByTitle("Map of Your location")).toBeInTheDocument());

    await user.type(input, "  Miami Beach, Florida  {Enter}");

    expect(screen.getByRole("heading", { name: "Location Search" })).toBeInTheDocument();
    expect(screen.getByText("Showing Google Maps results for Miami Beach, Florida.")).toBeInTheDocument();

    const source = new URL(
      screen.getByTitle("Map of Miami Beach, Florida").getAttribute("src") ?? "",
    );
    expect(source.searchParams.get("q")).toBe("Miami Beach, Florida");

    const link = new URL(
      screen.getByRole("link", { name: /open in google maps/i }).getAttribute("href") ?? "",
    );
    expect(link.searchParams.get("query")).toBe("Miami Beach, Florida");
  });

  it("ignores an empty search and can restore the detected location", async () => {
    const user = userEvent.setup();
    renderHome();

    const input = await screen.findByRole("searchbox", { name: "Search for a location" });
    await waitFor(() => expect(screen.getByTitle("Map of Your location")).toBeInTheDocument());

    await user.type(input, "   {Enter}");
    expect(screen.getByRole("heading", { name: "Near You" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Use my location" })).not.toBeInTheDocument();

    await user.clear(input);
    await user.type(input, "Bondi Beach{Enter}");
    expect(screen.getByTitle("Map of Bondi Beach")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Use my location" }));

    expect(screen.getByRole("heading", { name: "Near You" })).toBeInTheDocument();
    expect(screen.getByTitle("Map of Your location")).toBeInTheDocument();
    expect(input).toHaveValue("");

    const source = new URL(screen.getByTitle("Map of Your location").getAttribute("src") ?? "");
    expect(source.searchParams.get("q")).toBe("-33.9,151.2");
  });
});

describe("Home upcoming agenda and weather layout", () => {
  it("keeps hourly weather out of the Home layout", async () => {
    mockedApi.weather.mockResolvedValue(weatherWithHourly());

    renderHome();

    expect(await screen.findByText("WeatherAPI.com")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Beach volleyball weather" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Next 24 hours" })).not.toBeInTheDocument();
  });

  it("refetches the visible month when the calendar navigates", async () => {
    // The Home calendar shows one month at a time. Its toolbar exposes
    // Previous/Next month and Today; each move must refetch the inclusive
    // grid range for that month (Sunday-start grid, exclusive end date).
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderHome();

    await waitFor(() => expect(mockedApi.trainingSessions).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole("button", { name: "Next month" }));
    await waitFor(() =>
      expect(mockedApi.trainingSessions).toHaveBeenLastCalledWith(
        expect.objectContaining({
          starts_at_from: "2026-11-01",
          starts_at_to: "2026-12-06",
        }),
      ),
    );

    await user.click(screen.getByRole("button", { name: "Previous month" }));
    await waitFor(() =>
      expect(mockedApi.tournaments).toHaveBeenLastCalledWith(
        expect.objectContaining({
          starts_at: "2026-09-27",
          ends_at: "2026-11-08",
          publication_state: "active",
        }),
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      ),
    );

    await user.click(screen.getByRole("button", { name: "Go to today" }));
    await waitFor(() =>
      expect(mockedApi.trainingSessions).toHaveBeenLastCalledWith(
        expect.objectContaining({
          starts_at_from: "2026-09-27",
          starts_at_to: "2026-11-08",
        }),
      ),
    );
  });

  it("loads every tournament page", async () => {
    mockedApi.tournaments
      .mockResolvedValueOnce({
        data: [tournament()],
        meta: { page: 1, per_page: 100, total: 2, total_pages: 2 },
      })
      .mockResolvedValueOnce({
        data: [tournament({ id: 3, name: "Second Sand Series" })],
        meta: { page: 2, per_page: 100, total: 2, total_pages: 2 },
      });

    renderHome();

    expect(await screen.findByText("Second Sand Series")).toBeInTheDocument();
    expect(mockedApi.tournaments).toHaveBeenCalledTimes(2);
    expect(mockedApi.tournaments).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ page: 2, per_page: 100 }),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("shows the agenda empty state and keeps rendering when a fetch fails", async () => {
    // The current Home agenda is the month calendar: an empty month renders
    // "No events scheduled for <Month Year>." A failed fetch is logged and
    // leaves the same empty state (Home does not surface an alert for it).
    const { unmount } = renderHome();
    expect(
      await screen.findByText(/No events scheduled for/),
    ).toBeInTheDocument();
    unmount();

    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    mockedApi.trainingSessions.mockRejectedValueOnce(new Error("agenda failed"));
    renderHome();
    expect(
      await screen.findByText(/No events scheduled for/),
    ).toBeInTheDocument();
    consoleError.mockRestore();
  });

  it("loads the agenda without a radius filter while no radius control is offered", async () => {
    // The "Within 25 km" toggle belonged to UpcomingAgenda, which the month
    // calendar replaced; MonthAgendaCalendar accepts localEventRadius but
    // renders no control for it. Home keeps its initial radius at "all", so
    // every agenda request must stay unfiltered. When a radius control is
    // reintroduced, restore the toggle assertions here.
    renderHome();

    await waitFor(() => expect(mockedApi.trainingSessions).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("checkbox", { name: "Within 25 km" })).not.toBeInTheDocument();

    for (const call of mockedApi.trainingSessions.mock.calls) {
      expect(call[0]).not.toHaveProperty("radius_km");
    }
    for (const call of mockedApi.tournaments.mock.calls) {
      expect(call[0]).not.toHaveProperty("radius_km");
    }
  });

  it("loads places to play from the same effective coordinates as the map and search", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    mockedApi.geocode.mockResolvedValue({
      latitude: -33.87,
      longitude: 151.21,
      formatted_address: "Sydney NSW, Australia",
      locality: "Sydney",
      administrative_area: "NSW",
      country_code: "AU",
    });
    renderHome();

    await waitFor(() =>
      expect(mockedApi.nearbyOrganisations).toHaveBeenCalledWith(
        { latitude: -33.9, longitude: 151.2, radius_km: 25, limit: 6 },
        expect.any(AbortSignal),
      ),
    );

    await user.type(screen.getByRole("searchbox", { name: "Search for a location" }), "Sydney");
    await user.click(screen.getByRole("button", { name: "Search" }));

    await waitFor(() =>
      expect(mockedApi.nearbyOrganisations).toHaveBeenLastCalledWith(
        { latitude: -33.87, longitude: 151.21, radius_km: 25, limit: 6 },
        expect.any(AbortSignal),
      ),
    );
  });

});
