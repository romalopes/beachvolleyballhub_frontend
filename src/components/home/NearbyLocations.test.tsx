import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, type NearbyLocation } from "../../api";
import NearbyLocations from "./NearbyLocations";

vi.mock("../../api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api")>();
  return {
    ...actual,
    api: { ...actual.api, nearbyLocations: vi.fn() },
  };
});

const mockedApi = vi.mocked(api, true);

const location = (
  overrides: Partial<NearbyLocation> = {},
): NearbyLocation => ({
  id: 7,
  name: "A Very Long Beach Location Name That Still Wraps",
  slug: "coogee-beach",
  location_type: "beach",
  formatted_address: null,
  locality: "Coogee",
  administrative_area: "NSW",
  country_code: "AU",
  latitude: -33.92,
  longitude: 151.26,
  distance_km: 2.4,
  organisations_count: 2,
  independent_groups_count: 1,
  ...overrides,
});

function renderComponent() {
  return render(
    <MemoryRouter>
      <NearbyLocations latitude={-33.92} longitude={151.26} />
    </MemoryRouter>,
  );
}

describe("NearbyLocations", () => {
  beforeEach(() => vi.clearAllMocks());

  it("renders loading then location cards with fallbacks and links", async () => {
    let resolveRequest!: (value: { locations: NearbyLocation[] }) => void;
    mockedApi.nearbyLocations.mockReturnValue(
      new Promise((resolve) => { resolveRequest = resolve; }),
    );

    renderComponent();
    expect(screen.getByRole("status")).toHaveTextContent("Finding beach volleyball");

    resolveRequest({ locations: [location()] });

    // The name appears in h3 and in the venue strong - get all and check first (h3)
    const nameElements = await screen.findAllByText(/A Very Long Beach Location/);
    expect(nameElements.length).toBeGreaterThan(0);
    expect(nameElements[0].tagName).toBe("H3");
    const fallback = screen.getByTestId("location-fallback");
    expect(fallback).toHaveClass("nearby-locations-logo-fallback");
    expect(fallback.textContent).toMatch(/^[A-Z]{2}$/);
    expect(await screen.findByText("Coogee, NSW, AU")).toBeInTheDocument();
    expect(await screen.findByText("2.4 km away")).toBeInTheDocument();
    expect(await screen.findByText("Organisations: 2")).toBeInTheDocument();
    expect(await screen.findByText("Independent groups: 1")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /View location/ })).toHaveAttribute(
      "href",
      "/locations/coogee-beach",
    );
  });

  it("renders empty results", async () => {
    mockedApi.nearbyLocations.mockResolvedValue({ locations: [] });
    renderComponent();
    expect(await screen.findByText(/No curated locations with verified venues/)).toBeInTheDocument();
  });

  it("renders errors and retries", async () => {
    const user = userEvent.setup();
    // Use resolved value (not Once) to handle potential StrictMode extra calls
    mockedApi.nearbyLocations
      .mockRejectedValueOnce(new Error("Nearby service unavailable"))
      .mockResolvedValue({ locations: [location({ name: "Retry Beach" })] });

    renderComponent();
    expect(await screen.findByRole("alert")).toHaveTextContent("Nearby service unavailable");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    const nameElements = await screen.findAllByText("Retry Beach");
    expect(nameElements.length).toBeGreaterThan(0);
    expect(nameElements[0].tagName).toBe("H3");
    expect(mockedApi.nearbyLocations).toHaveBeenCalledTimes(2);
  });

  it("refetches for new coordinates and aborts the stale request", async () => {
    mockedApi.nearbyLocations.mockReturnValue(new Promise(() => {}));
    const { rerender } = render(
      <MemoryRouter>
        <NearbyLocations latitude={-33.92} longitude={151.26} />
      </MemoryRouter>,
    );
    const firstSignal = mockedApi.nearbyLocations.mock.calls[0][1];

    rerender(
      <MemoryRouter>
        <NearbyLocations latitude={-33.87} longitude={151.21} />
      </MemoryRouter>,
    );

    await waitFor(() => expect(mockedApi.nearbyLocations).toHaveBeenCalledTimes(2));
    expect(firstSignal?.aborted).toBe(true);
    expect(mockedApi.nearbyLocations).toHaveBeenLastCalledWith(
      { latitude: -33.87, longitude: 151.21, radius_km: 25, limit: 6 },
      expect.any(AbortSignal),
    );
  });
});