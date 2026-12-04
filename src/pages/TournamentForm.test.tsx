import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  api,
  type Division,
  type Organisation,
  type Tournament,
  type WatchLink,
} from "../api";
import { AuthContext, type AuthContextValue } from "../auth/AuthContext";
import TournamentForm from "./TournamentForm";

vi.mock("../api", async importOriginal => {
  const actual = await importOriginal<typeof import("../api")>();
  return {
    ...actual,
    api: {
      ...actual.api,
      tournamentOptions: vi.fn(),
      organisations: vi.fn(),
      locations: vi.fn(),
      locationCourts: vi.fn(),
      organisationLocations: vi.fn(),
      createLocation: vi.fn(),
      createDivision: vi.fn(),
      updateDivision: vi.fn(),
      deleteDivision: vi.fn(),
      createWatchLink: vi.fn(),
      updateWatchLink: vi.fn(),
      deleteWatchLink: vi.fn(),
      publishTournament: vi.fn(),
      archiveTournament: vi.fn(),
      cancelTournament: vi.fn(),
      restoreTournament: vi.fn(),
      deleteTournament: vi.fn(),
      createTournament: vi.fn(),
      updateTournament: vi.fn(),
    },
  };
});

const mockedApi = vi.mocked(api, true);

const organisation = {
  id: 2,
  name: "Beach Club",
  acronym: "BC",
} as Organisation;

const division = (overrides: Partial<Division> = {}): Division => ({
  id: 1,
  letter_level: "A",
  division_number: null,
  active: true,
  strength_order: 4,
  division_code: "A",
  ...overrides,
});

const watchLink = (overrides: Partial<WatchLink> = {}): WatchLink => ({
  id: 1,
  name: "Livestream",
  url: "https://example.com/stream",
  provider: "youtube",
  link_type: "youtube",
  description: null,
  starts_at: "2026-01-01T00:00:00Z",
  position: 0,
  active: true,
  ...overrides,
});

const tournament = (overrides: Partial<Tournament> = {}): Tournament => ({
  id: 7,
  slug: "sand-series",
  name: "Sand Series",
  organisation,
  scope: "club",
  division_scheme: "letter",
  publication_state: "active",
  website_url: null,
  description: null,
  location_name: null,
  timezone: "UTC",
  all_day: false,
  starts_at: "2026-07-10T16:00:00Z",
  ends_at: "2026-07-10T19:00:00Z",
  created_by_account_id: 1,
  divisions: [division()],
  participations: [],
  watch_links: [watchLink()],
  ...overrides,
});

const auth = (roles: string[] = ["admin"]): AuthContextValue => ({
  user: {
    id: 1,
    name: "Admin",
    email_address: "admin@example.com",
    roles,
    account_id: 1,
  },
  loading: false,
  login: vi.fn(),
  register: vi.fn(),
  resetPassword: vi.fn(),
  logout: vi.fn(),
  impersonation: { active: false, realAdmin: null },
  startImpersonating: vi.fn(),
  stopImpersonating: vi.fn(),
});

function renderForm(initial: Tournament) {
  return render(
    <AuthContext.Provider value={auth()}>
      <TournamentForm initial={initial} onCancel={vi.fn()} onSuccess={vi.fn()} />
    </AuthContext.Provider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mockedApi.tournamentOptions.mockResolvedValue({
    scopes: ["club", "state", "national", "international", "other"],
    schemes: ["letter", "numbered"],
    ordered_levels: ["A"],
    participation_roles: ["player", "coach", "referee", "organiser"],
  });
  mockedApi.organisations.mockResolvedValue({
    data: [organisation],
    meta: { page: 1, per_page: 25, total: 1, total_pages: 1 },
  } as never);
  mockedApi.organisationLocations.mockResolvedValue({ locations: [] });
  mockedApi.locations.mockResolvedValue({
    data: [],
    meta: { page: 1, per_page: 25, total: 0, total_pages: 0 },
  });
  mockedApi.locationCourts.mockResolvedValue([]);
});

describe("TournamentForm (edit mode)", () => {
  it("renders division, watch-link and lifecycle management sections", async () => {
    renderForm(tournament());

    expect(await screen.findByRole("heading", { name: "Divisions" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Watch links" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Lifecycle" })).toBeInTheDocument();
    expect(screen.getByText(/Livestream/)).toBeInTheDocument();
  });

  it("adds a division through the API using checkboxes", async () => {
    mockedApi.createDivision.mockResolvedValue(
      division({ id: 2, letter_level: null, division_number: 2, division_code: "2" }),
    );
    renderForm(tournament({ division_scheme: "numbered" }));

    await screen.findByRole("heading", { name: "Divisions" });
    // Check the Division 2 checkbox
    const checkbox = screen.getByLabelText(/Division 2/);
    await userEvent.click(checkbox);
    // Submit the form to trigger division creation
    await userEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() =>
      expect(mockedApi.createDivision).toHaveBeenCalledWith(7, { division_number: 2 }),
    );
  });

  it("preserves legacy letter tournaments without offering new letter divisions", async () => {
    renderForm(tournament());
    expect(await screen.findByLabelText("Division Scheme")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Add division" })).not.toBeInTheDocument();
  });

  it("cancels a tournament after confirmation", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    mockedApi.cancelTournament.mockResolvedValue(tournament({ publication_state: "cancelled" }));
    renderForm(tournament({ division_scheme: "numbered" }));

    await screen.findByRole("heading", { name: "Lifecycle" });
    await userEvent.click(screen.getByRole("button", { name: "Cancel tournament" }));

    await waitFor(() => expect(mockedApi.cancelTournament).toHaveBeenCalledWith(7));
  });

  it("updates without sending removed location attributes", async () => {
    mockedApi.updateTournament.mockResolvedValue(tournament());
    renderForm(tournament());

    await userEvent.click(await screen.findByRole("button", { name: "Save Changes" }));

    await waitFor(() => expect(mockedApi.updateTournament).toHaveBeenCalled());
    const payload = mockedApi.updateTournament.mock.calls[0][1];
    expect(payload).not.toHaveProperty("city");
    expect(payload).not.toHaveProperty("state");
    expect(payload).not.toHaveProperty("country");
  });
});

describe("TournamentForm (create)", () => {
  const paginated = (data: Organisation[]) =>
    ({
      data,
      meta: { page: 1, per_page: 25, total: data.length, total_pages: 1 },
    }) as never;

  // The server stamps `can_edit` per organisation: owner/administrator (or
  // oversight) only. The form's picker must mirror that judgement.
  const managed = { ...organisation, id: 2, can_edit: true };
  const plainMembership = { ...organisation, id: 3, name: "Member Club", can_edit: false };

  function renderCreateForm(roles: string[]) {
    return render(
      <AuthContext.Provider value={auth(roles)}>
        <TournamentForm initial={null} onCancel={vi.fn()} onSuccess={vi.fn()} />
      </AuthContext.Provider>,
    );
  }

  it("offers an ordinary user only the organisations they own or administer", async () => {
    mockedApi.organisations.mockResolvedValue(paginated([managed, plainMembership]));
    renderCreateForm(["player"]);

    // A non-admin asks for their own memberships (`mine`), not the whole tree.
    await waitFor(() =>
      expect(mockedApi.organisations).toHaveBeenCalledWith(
        "active", undefined, false, true,
      ),
    );
    const select = await screen.findByLabelText("Organisation *");
    expect(
      within(select).getByRole("option", { name: "Beach Club" }),
    ).toBeInTheDocument();
    expect(
      within(select).queryByRole("option", { name: "Member Club" }),
    ).not.toBeInTheDocument();
  });

  it("offers a site admin every active organisation", async () => {
    mockedApi.organisations.mockResolvedValue(paginated([managed, plainMembership]));
    renderCreateForm(["admin"]);

    await waitFor(() =>
      expect(mockedApi.organisations).toHaveBeenCalledWith(
        "active", undefined, false, false,
      ),
    );
    const select = await screen.findByLabelText("Organisation *");
    expect(
      within(select).getByRole("option", { name: "Member Club" }),
    ).toBeInTheDocument();
  });

  it("explains the empty picker to a user with no officer seats", async () => {
    mockedApi.organisations.mockResolvedValue(paginated([plainMembership]));
    renderCreateForm(["player"]);

    expect(
      await screen.findByText(
        /organisations where you are the owner or an administrator/,
      ),
    ).toBeInTheDocument();
  });

  it("selects a newly proposed venue and reports pending geocoding", async () => {
    mockedApi.organisations.mockResolvedValue(paginated([managed]));
    mockedApi.createLocation.mockResolvedValue({
      id: 42,
      name: "Coogee Beach",
      location_type: "beach",
      formatted_address: null,
      locality: "Sydney",
      administrative_area: null,
      country_code: "AU",
      timezone: "Australia/Sydney",
      latitude: null,
      longitude: null,
      status: "active",
      verification_status: "proposed",
      geocoding_status: "pending",
      coordinate_source: null,
      map_url: null,
    });
    renderCreateForm(["admin"]);

    await userEvent.click(await screen.findByRole("button", { name: "Propose a new venue" }));
    const proposal = within(screen.getByRole("region", { name: "Propose a new venue" }));
    await userEvent.type(proposal.getByLabelText("Name *"), "Coogee Beach");
    await userEvent.click(proposal.getByRole("button", { name: "Create venue proposal" }));

    await waitFor(() => expect(screen.getByLabelText("Verified venue")).toHaveValue("42"));
    expect(screen.getByLabelText("Venue label")).toHaveValue("Coogee Beach");
    expect(screen.getByRole("status")).toHaveTextContent("Coordinate lookup is pending");
  });

  describe("default venue prefill", () => {
    const defaultVenue = {
      id: 7,
      name: "Coogee Beach",
      location_type: "beach" as const,
      formatted_address: "Coogee Beach, Sydney NSW",
      locality: "Sydney",
      administrative_area: "NSW",
      country_code: "AU",
      timezone: "Australia/Sydney",
      latitude: -33.9167,
      longitude: 151.25,
      status: "active" as const,
      verification_status: "verified" as const,
      geocoding_status: "resolved" as const,
      coordinate_source: "geoapify",
      map_url: null,
    };

    const withDefault = { ...managed, default_location: defaultVenue };

    it("fills the venue label and timezone from the organisation's default location", async () => {
      mockedApi.organisations.mockResolvedValue(paginated([withDefault]));
      // Mock organisationLocations to return the default location as an attached venue
      const defaultOrgLocation = { ...defaultVenue, association_id: 1, notes: null, default: true };
      mockedApi.organisationLocations.mockResolvedValue({ locations: [defaultOrgLocation] });
      renderCreateForm(["admin"]);

      await userEvent.selectOptions(
        await screen.findByLabelText("Organisation *"),
        "2",
      );

      await waitFor(() =>
        expect(screen.getByLabelText("Verified venue")).toHaveValue("7"),
      );
      expect(screen.getByLabelText("Venue label")).toHaveValue("Coogee Beach");
      expect(screen.getByLabelText("Timezone")).toHaveValue("Australia/Sydney");
    });

    it("adds a default venue outside the first page to the venue picker", async () => {
      mockedApi.organisations.mockResolvedValue(paginated([withDefault]));
      const defaultOrgLocation = { ...defaultVenue, association_id: 1, notes: null, default: true };
      mockedApi.organisationLocations.mockResolvedValue({ locations: [defaultOrgLocation] });
      mockedApi.locations.mockResolvedValue({
        data: [],
        meta: { page: 1, per_page: 25, total: 0, total_pages: 0 },
      });
      renderCreateForm(["admin"]);

      await userEvent.selectOptions(
        await screen.findByLabelText("Organisation *"),
        "2",
      );

      const picker = await screen.findByLabelText("Verified venue");
      await waitFor(() => expect(picker).toHaveValue("7"));
      expect(
        within(picker).getByRole("option", { name: "Coogee Beach" }),
      ).toBeInTheDocument();
    });

    it("never exposes duplicate city, state, or country fields", async () => {
      mockedApi.organisations.mockResolvedValue(paginated([withDefault]));
      const defaultOrgLocation = { ...defaultVenue, association_id: 1, notes: null, default: true };
      mockedApi.organisationLocations.mockResolvedValue({ locations: [defaultOrgLocation] });
      renderCreateForm(["admin"]);
      await screen.findByLabelText("Verified venue");
      expect(screen.queryByLabelText("City")).not.toBeInTheDocument();
      expect(screen.queryByLabelText("State / Region")).not.toBeInTheDocument();
      expect(screen.queryByLabelText("Country")).not.toBeInTheDocument();
    });

    it("never overwrites a venue the organiser chose", async () => {
      mockedApi.organisations.mockResolvedValue(paginated([withDefault]));
      // Mock organisationLocations to include both the default venue and another venue
      // that the organiser might have selected
      const bondiVenue = { ...defaultVenue, id: 9, name: "Bondi Beach", locality: "Sydney" };
      const defaultOrgLocation = { ...defaultVenue, association_id: 1, notes: null, default: true };
      const bondiOrgLocation = { ...bondiVenue, association_id: 2, notes: null, default: false };
      mockedApi.organisationLocations.mockResolvedValue({ locations: [defaultOrgLocation, bondiOrgLocation] });
      mockedApi.locations.mockResolvedValue({
        data: [bondiVenue],
        meta: { page: 1, per_page: 25, total: 1, total_pages: 1 },
      });
      renderCreateForm(["admin"]);

      // First select the organisation to load its venues
      await userEvent.selectOptions(
        await screen.findByLabelText("Organisation *"),
        "2",
      );
      // Wait for venues to load
      await waitFor(() =>
        expect(screen.getByLabelText("Verified venue")).toHaveValue("7"),
      );
      // Now select a different venue (Bondi Beach) from the organisation's venues
      await userEvent.selectOptions(
        await screen.findByLabelText("Verified venue"),
        "9",
      );
      // The venue label should update to the selected venue
      await waitFor(() => expect(screen.getByLabelText("Venue label")).toHaveValue("Bondi Beach"));
      expect(screen.getByLabelText("Verified venue")).toHaveValue("9");
    });

    it("replaces the previous suggestion when the organisation changes", async () => {
      const otherDefault = {
        ...defaultVenue,
        id: 8,
        name: "Bondi Beach",
        locality: "Sydney",
        administrative_area: "NSW",
      };
      const otherOrgLocation = { ...otherDefault, association_id: 3, notes: null, default: true };
      const defaultOrgLocation = { ...defaultVenue, association_id: 1, notes: null, default: true };
      mockedApi.organisations.mockResolvedValue(
        paginated([withDefault, { ...plainMembership, can_edit: true, default_location: otherDefault }]),
      );
      mockedApi.organisationLocations
        .mockResolvedValueOnce({ locations: [defaultOrgLocation] })
        .mockResolvedValueOnce({ locations: [otherOrgLocation] });
      renderCreateForm(["admin"]);

      const select = await screen.findByLabelText("Organisation *");
      await userEvent.selectOptions(select, "2");
      await waitFor(() =>
        expect(screen.getByLabelText("Verified venue")).toHaveValue("7"),
      );

      await userEvent.selectOptions(select, "3");
      await waitFor(() =>
        expect(screen.getByLabelText("Verified venue")).toHaveValue("8"),
      );
    });
  });
});
