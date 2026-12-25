import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, type Location, type Organisation } from "../api";
import { AuthContext, type AuthContextValue } from "../auth/AuthContext";
import { paginated } from "../test/paginated";
import OrganisationDetail from "./OrganisationDetail";
import Organisations from "./Organisations";

vi.mock("../api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api")>();
  return {
    ...actual,
    api: {
      ...actual.api,
      organisations: vi.fn(),
      organisation: vi.fn(),
      createOrganisation: vi.fn(),
      updateOrganisation: vi.fn(),
      archiveOrganisation: vi.fn(),
      restoreOrganisation: vi.fn(),
      deleteOrganisation: vi.fn(),
      uploadOrganisationLogo: vi.fn(),
      organisationMembers: vi.fn(),
      organisationMemberCandidates: vi.fn(),
      organisationLocations: vi.fn(),
      createOrganisationLocation: vi.fn(),
      destroyOrganisationLocation: vi.fn(),
      locations: vi.fn(),
      createLocation: vi.fn(),
      verifyLocation: vi.fn(),
      getCountries: vi.fn().mockResolvedValue({
        countries: [
          { id: 2, code: "AU", name: "Australia", flag_emoji: "🇦🇺" },
          { id: 1, code: "AR", name: "Argentina", flag_emoji: "🇦🇷" },
          { id: 19, code: "NZ", name: "New Zealand", flag_emoji: "🇳🇿" },
        ],
      }),
      addOrganisationMember: vi.fn(),
      updateOrganisationMember: vi.fn(),
      updateOrganisationMembership: vi.fn(),
      endOrganisationMember: vi.fn(),
      endOrganisationMembership: vi.fn(),
      approveOrganisationMembership: vi.fn(),
      rejectOrganisationMembership: vi.fn(),
      groups: vi.fn(),
      createGroup: vi.fn(),
      tournaments: vi.fn(),
    },
  };
});

const mockedApi = vi.mocked(api, true);

const organisation = (overrides: Partial<Organisation> = {}): Organisation => ({
  id: 1,
  name: "FIVB",
  slug: "fivb",
  description: null,
  website: null,
  acronym: null,
  organisation_type: "international_federation",
  status: "active",
  status_label: "Active",
  parent_organisation_id: null,
  parent_organisation: null,
  child_count: 0,
  depth: 0,
  logo_url: null,
  logo_attached: false,
  can_edit: false,
  can_delete: false,
  can_manage_members: false,
  can_approve_members: false,
  requires_approval: false,
  approval_required: false,
  my_following: false,
  created_by_person: null,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
  member_count: 0,
  group_count: 0,
  locality: null,
  ...overrides,
});

const membership = (overrides = {}) => ({
  id: 10,
  organisation_id: 1,
  person_id: 10,
  person_name: "Alex Owner",
  role: "owner" as const,
  role_label: "Owner",
  status: "active" as const,
  status_label: "Active",
  joined_at: null,
  left_at: null,
  manages: true,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
  ...overrides,
});

const authValue = (overrides: Partial<AuthContextValue> = {}): AuthContextValue => ({
  user: null,
  loading: false,
  login: vi.fn(),
  register: vi.fn(),
  resetPassword: vi.fn(),
  logout: vi.fn(),
  impersonation: { active: false, realAdmin: null },
  startImpersonating: vi.fn(),
  stopImpersonating: vi.fn(),
  ...overrides,
});

const adminUser = { id: 1, email: "admin@example.com", roles: ["admin"] } as unknown as AuthContextValue["user"];

const location = (overrides: Partial<Location> = {}): Location => ({
  id: 5,
  name: "Coogee Beach",
  location_type: "beach",
  formatted_address: null,
  locality: "Sydney",
  administrative_area: "NSW",
  country_code: "AU",
  timezone: "Australia/Sydney",
  latitude: null,
  longitude: null,
  status: "active",
  verification_status: "verified",
  geocoding_status: "not_requested",
  coordinate_source: null,
  map_url: null,
  ...overrides,
});

const renderWithAuth = (
  ui: React.ReactElement,
  auth: AuthContextValue = authValue(),
  route = "/organisations",
  path = "/organisations",
) =>
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[route]}>
        <Routes>
          <Route path={path} element={ui} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );

describe("Organisations tree", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockedApi.organisations.mockResolvedValue(paginated([organisation()]));
    // The organisation detail page lists the venues attached to it. An empty
    // list keeps the assertions below about the roster unambiguous.
    mockedApi.organisationLocations.mockResolvedValue({ locations: [] });
    mockedApi.locations.mockResolvedValue(paginated([]));
  });

  it("renders organisations as links to their detail pages", async () => {
    renderWithAuth(<Organisations />);

    expect(screen.getByRole("heading", { name: "Organisations" })).toBeInTheDocument();
    expect(screen.getByText("Browse the hierarchy")).toBeInTheDocument();
    const link = await screen.findByRole("link", { name: "FIVB" });
    expect(link).toHaveAttribute("href", "/organisations/fivb");
  });

  it("renders and collapses nested organisations", async () => {
    mockedApi.organisations.mockResolvedValue(
      paginated([
        organisation({ id: 1, name: "FIVB", child_count: 1 }),
        organisation({ id: 2, name: "Volleyball Australia", parent_organisation_id: 1 }),
      ]),
    );
    renderWithAuth(<Organisations />);

    expect(await screen.findByRole("link", { name: "Volleyball Australia" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /collapse fivb/i }));
    expect(screen.queryByRole("link", { name: "Volleyball Australia" })).not.toBeInTheDocument();
  });

  it("shows result counter when searching", async () => {
    mockedApi.organisations.mockResolvedValue(
      paginated([
        organisation({ id: 1, name: "Sydney Club A", child_count: 0 }),
        organisation({ id: 2, name: "Sydney Club B", child_count: 0 }),
        organisation({ id: 3, name: "Melbourne Club", child_count: 0 }),
      ]),
    );
    renderWithAuth(<Organisations />);

    const search = screen.getByLabelText("Search organisations");
    await userEvent.type(search, "Sydney");

    await waitFor(() =>
      expect(screen.getByText(/2 result/)).toBeInTheDocument(),
    );
    expect(screen.getByText("2 results")).toBeInTheDocument();
  });

  it("does not make extra API calls on expand, collapse, search, or navigation", async () => {
    mockedApi.organisations.mockResolvedValue(
      paginated([
        organisation({ id: 1, name: "FIVB", child_count: 1 }),
        organisation({ id: 2, name: "Volleyball Australia", parent_organisation_id: 1 }),
      ]),
    );
    renderWithAuth(<Organisations />);
    await screen.findByRole("link", { name: "FIVB" });

    const initialCallCount = mockedApi.organisations.mock.calls.length;

    await userEvent.click(screen.getByRole("button", { name: /collapse fivb/i }));
    await userEvent.click(screen.getByRole("button", { name: /expand fivb/i }));

    const search = screen.getByLabelText("Search organisations");
    await userEvent.type(search, "Volleyball");
    await waitFor(() =>
      expect(screen.getByText(/result/)).toBeInTheDocument(),
    );

    await userEvent.click(screen.getByRole("button", { name: /next result/i }));
    await userEvent.click(screen.getByRole("button", { name: /previous result/i }));

    expect(mockedApi.organisations).toHaveBeenCalledTimes(initialCallCount);
  });

  it("restores user expansion state when search is cleared", async () => {
    mockedApi.organisations.mockResolvedValue(
      paginated([
        organisation({
          id: 1,
          name: "FIVB",
          child_count: 1,
          depth: 0,
        }),
        organisation({
          id: 2,
          name: "Volleyball Australia",
          parent_organisation_id: 1,
          child_count: 1,
          depth: 1,
        }),
        organisation({
          id: 3,
          name: "Sydney Volleyball Association",
          parent_organisation_id: 2,
          child_count: 0,
          depth: 2,
        }),
      ]),
    );
    renderWithAuth(<Organisations />);
    await screen.findByRole("link", { name: "FIVB" });

    await userEvent.click(screen.getByRole("button", { name: /collapse fivb/i }));
    expect(screen.queryByRole("link", { name: "Volleyball Australia" })).not.toBeInTheDocument();

    const search = screen.getByLabelText("Search organisations");
    await userEvent.type(search, "Sydney");
    await waitFor(() =>
      expect(screen.getByRole("link", { name: "Sydney Volleyball Association" })).toBeInTheDocument(),
    );

    await userEvent.click(screen.getByRole("button", { name: /clear search/i }));
    await waitFor(() =>
      expect(screen.queryByRole("link", { name: "Sydney Volleyball Association" })).not
        .toBeInTheDocument(),
    );
    expect(screen.queryByRole("link", { name: "Volleyball Australia" })).not.toBeInTheDocument();
  });

  it("navigates between multiple matches with next/previous and wraps around", async () => {
    mockedApi.organisations.mockResolvedValue(
      paginated([
        organisation({
          id: 1,
          name: "Sydney Club A",
          child_count: 0,
        }),
        organisation({
          id: 2,
          name: "Sydney Club B",
          child_count: 0,
        }),
        organisation({
          id: 3,
          name: "Melbourne Club",
          child_count: 0,
        }),
      ]),
    );
    renderWithAuth(<Organisations />);

    const search = screen.getByLabelText("Search organisations");
    await userEvent.type(search, "Sydney");

    await waitFor(() =>
      expect(screen.getByText(/2 result/)).toBeInTheDocument(),
    );

    await waitFor(() =>
      expect(screen.getByRole("link", { name: "Sydney Club A" })).toHaveAttribute(
        "aria-current",
        "true",
      ),
    );

    await userEvent.click(screen.getByRole("button", { name: /next result/i }));
    await waitFor(() =>
      expect(screen.getByRole("link", { name: "Sydney Club B" })).toHaveAttribute(
        "aria-current",
        "true",
      ),
    );
    expect(screen.getByRole("link", { name: "Sydney Club A" })).not.toHaveAttribute(
      "aria-current",
    );

    await userEvent.click(screen.getByRole("button", { name: /next result/i }));
    await waitFor(() =>
      expect(screen.getByRole("link", { name: "Sydney Club A" })).toHaveAttribute(
        "aria-current",
        "true",
      ),
    );

    await userEvent.click(screen.getByRole("button", { name: /previous result/i }));
    await waitFor(() =>
      expect(screen.getByRole("link", { name: "Sydney Club B" })).toHaveAttribute(
        "aria-current",
        "true",
      ),
    );
  });

  it("search matches by locality", async () => {
    mockedApi.organisations.mockResolvedValue(
      paginated([
        organisation({
          id: 1,
          name: "Sydney Volleyball Association",
          locality: "Sydney",
          child_count: 0,
        }),
        organisation({
          id: 2,
          name: "Melbourne Volleyball Club",
          locality: "Melbourne",
          child_count: 0,
        }),
      ]),
    );
    renderWithAuth(<Organisations />);
    await screen.findByRole("link", { name: "Sydney Volleyball Association" });

    const search = screen.getByLabelText("Search organisations");
    await userEvent.type(search, "Sydney");

    // Wait for debounce; Sydney should be highlighted, Melbourne remains visible (search highlights, doesn't filter)
    const sydneyLink = screen.getByRole("link", { name: "Sydney Volleyball Association" });
    await waitFor(() =>
      expect(sydneyLink.closest("li")).toHaveClass("highlighted"),
    );
    expect(screen.getByRole("link", { name: "Melbourne Volleyball Club" })).toBeInTheDocument();
  });

  it("search matches by acronym", async () => {
    mockedApi.organisations.mockResolvedValue(
      paginated([
        organisation({
          id: 1,
          name: "FIVB",
          acronym: "FIVB",
          child_count: 0,
        }),
        organisation({
          id: 2,
          name: "Volleyball Australia",
          acronym: "VA",
          child_count: 0,
        }),
      ]),
    );
    renderWithAuth(<Organisations />);
    await screen.findByRole("link", { name: "FIVB" });

    const search = screen.getByLabelText("Search organisations");
    await userEvent.type(search, "VA");

    const vaLink = screen.getByRole("link", { name: "Volleyball Australia" });
    await waitFor(() =>
      expect(vaLink.closest("li")).toHaveClass("highlighted"),
    );
  });

  it("search matches by organisation name and auto-expands ancestors", async () => {
    mockedApi.organisations.mockResolvedValue(
      paginated([
        organisation({
          id: 1,
          name: "FIVB",
          child_count: 1,
          depth: 0,
        }),
        organisation({
          id: 2,
          name: "Volleyball Australia",
          parent_organisation_id: 1,
          child_count: 1,
          depth: 1,
        }),
        organisation({
          id: 3,
          name: "Sydney Volleyball Association",
          parent_organisation_id: 2,
          child_count: 0,
          depth: 2,
        }),
      ]),
    );
    renderWithAuth(<Organisations />);
    await screen.findByRole("link", { name: "FIVB" });
    await screen.findByRole("link", { name: "Volleyball Australia" });

    // Collapse Volleyball Australia to hide its child
    await userEvent.click(screen.getByRole("button", { name: /collapse volleyball australia/i }));
    expect(screen.queryByRole("link", { name: "Sydney Volleyball Association" })).not.toBeInTheDocument();

    const search = screen.getByLabelText("Search organisations");
    await userEvent.type(search, "Sydney");

    await waitFor(() =>
      expect(screen.getByRole("link", { name: "Sydney Volleyball Association" })).toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(screen.getByRole("link", { name: "Sydney Volleyball Association" })).toHaveAttribute(
        "aria-current",
        "true",
      ),
    );
  });

  it("passes search and archived filters to the list request", async () => {
    renderWithAuth(<Organisations />);
    await screen.findByRole("link", { name: "FIVB" });

    await userEvent.click(screen.getByRole("button", { name: /all statuses/i }));

    await waitFor(() => expect(mockedApi.organisations).toHaveBeenLastCalledWith(undefined, undefined, true));
  });

  it("lets admins create a new organisation", async () => {
    mockedApi.createOrganisation.mockResolvedValue(organisation({ id: 2, name: "New Club" }));
    renderWithAuth(<Organisations />, authValue({ user: adminUser }));
    await screen.findByRole("link", { name: "FIVB" });

    await userEvent.click(screen.getByRole("button", { name: /new organisation/i }));
    await userEvent.type(screen.getByLabelText(/^name$/i), "New Club");
    await userEvent.click(screen.getByLabelText(/require approval for new members/i));
    await userEvent.click(screen.getByRole("button", { name: /^create$/i }));

    expect(mockedApi.createOrganisation).toHaveBeenCalledWith(expect.objectContaining({
      name: "New Club",
      requires_approval: true,
    }));
    expect(await screen.findByRole("status")).toHaveTextContent("New Club created.");
  });

  it("creates an open organisation when approval is not selected", async () => {
    mockedApi.createOrganisation.mockResolvedValue(organisation({ id: 2, name: "Open Club" }));
    renderWithAuth(<Organisations />, authValue({ user: adminUser }));
    await screen.findByRole("link", { name: "FIVB" });

    await userEvent.click(screen.getByRole("button", { name: /new organisation/i }));
    await userEvent.type(screen.getByLabelText(/^name$/i), "Open Club");
    expect(screen.getByLabelText(/require approval for new members/i)).not.toBeChecked();
    await userEvent.click(screen.getByRole("button", { name: /^create$/i }));

    expect(mockedApi.createOrganisation).toHaveBeenCalledWith(expect.objectContaining({
      name: "Open Club",
      requires_approval: false,
    }));
  });

  it("searches for and selects a default location while creating an organisation", async () => {
    mockedApi.locations.mockResolvedValue(paginated([location()]));
    mockedApi.createOrganisation.mockResolvedValue(organisation({ id: 2, name: "Coogee Club" }));
    renderWithAuth(<Organisations />, authValue({ user: adminUser }));
    await screen.findByRole("link", { name: "FIVB" });

    await userEvent.click(screen.getByRole("button", { name: /new organisation/i }));
    await userEvent.type(screen.getByLabelText(/^name$/i), "Coogee Club");
    await userEvent.type(screen.getByLabelText("Search locations"), "Coogee");
    await userEvent.click(await screen.findByRole("button", { name: "Select" }));
    await userEvent.click(screen.getByRole("button", { name: /^create$/i }));

    expect(mockedApi.locations).toHaveBeenCalledWith(expect.objectContaining({
      q: "Coogee",
      verification_status: "verified",
      status: "active",
    }));
    expect(mockedApi.createOrganisation).toHaveBeenCalledWith(expect.objectContaining({
      name: "Coogee Club",
      default_location_id: 5,
    }));
  });

  it("creates, verifies, and selects a new default location", async () => {
    const proposal = location({ id: 9, name: "Newport Beach", verification_status: "proposed" });
    const verified = location({ id: 9, name: "Newport Beach" });
    mockedApi.createLocation.mockResolvedValue(proposal);
    mockedApi.verifyLocation.mockResolvedValue(verified);
    mockedApi.createOrganisation.mockResolvedValue(organisation({ id: 2, name: "Newport Club" }));
    renderWithAuth(<Organisations />, authValue({ user: adminUser }));
    await screen.findByRole("link", { name: "FIVB" });

    await userEvent.click(screen.getByRole("button", { name: /new organisation/i }));
    await userEvent.type(screen.getByLabelText(/^name$/i), "Newport Club");
    await userEvent.click(screen.getByRole("button", { name: "Propose a new venue" }));
    await userEvent.type(screen.getByLabelText("Name *"), "Newport Beach");
    await userEvent.click(screen.getByRole("button", { name: "Create venue proposal" }));
    expect(await screen.findByText(
      "Newport Beach created and selected as the default location.",
    )).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /^create$/i }));

    expect(mockedApi.verifyLocation).toHaveBeenCalledWith(9);
    expect(mockedApi.createOrganisation).toHaveBeenCalledWith(expect.objectContaining({
      name: "Newport Club",
      default_location_id: 9,
    }));
  });

  it("lets a signed-in user show only the organisations they follow", async () => {
    mockedApi.organisations.mockResolvedValue(
      paginated([
        organisation({ id: 1, name: "Followed Federation", my_following: true, child_count: 1 }),
        organisation({ id: 2, name: "Unfollowed Club", parent_organisation_id: 1 }),
      ]),
    );
    renderWithAuth(<Organisations />, authValue({ user: adminUser }));

    expect(await screen.findByRole("link", { name: "Unfollowed Club" })).toBeInTheDocument();
    expect(screen.getByText("2 organisations across the network.")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("checkbox", { name: "Only organisations I follow" }));

    // A pure client-side slice of the tree the page already holds: the row
    // disappears without a refetch, and its unfollowed parent re-roots alone.
    expect(mockedApi.organisations).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("link", { name: "Unfollowed Club" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Followed Federation" })).toBeInTheDocument();
    expect(screen.getByText("1 organisation across the network.")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("checkbox", { name: "Only organisations I follow" }));

    expect(await screen.findByRole("link", { name: "Unfollowed Club" })).toBeInTheDocument();
  });

  it("tells the user when they follow nothing instead of implying an empty directory", async () => {
    mockedApi.organisations.mockResolvedValue(paginated([organisation()]));
    renderWithAuth(<Organisations />, authValue({ user: adminUser }));
    await screen.findByRole("link", { name: "FIVB" });

    await userEvent.click(screen.getByRole("checkbox", { name: "Only organisations I follow" }));

    expect(screen.getByText("You do not follow any organisations yet.")).toBeInTheDocument();
  });

  it("hides the followed-only checkbox from guests", async () => {
    renderWithAuth(<Organisations />);

    expect(await screen.findByRole("link", { name: "FIVB" })).toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: "Only organisations I follow" })).not.toBeInTheDocument();
  });
});

describe("Organisation detail", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedApi.organisation.mockResolvedValue(organisation({ can_edit: true, can_delete: true, can_manage_members: true }));
    mockedApi.organisations.mockResolvedValue(paginated([organisation({ can_edit: true, can_delete: true, can_manage_members: true })]));
    mockedApi.organisationMembers.mockResolvedValue({ organisation: { id: 1, name: "FIVB", slug: "fivb" }, data: [membership()] });
    mockedApi.organisationLocations.mockResolvedValue({ locations: [] });
    mockedApi.locations.mockResolvedValue(paginated([]));
    mockedApi.groups.mockResolvedValue(paginated([]));
  });

  it("loads details and roster", async () => {
    renderWithAuth(<OrganisationDetail />, authValue(), "/organisations/fivb", "/organisations/:id");

    expect(await screen.findByRole("heading", { name: "FIVB" })).toBeInTheDocument();
    expect(await screen.findByText("Alex Owner")).toBeInTheDocument();
    expect(mockedApi.organisation).toHaveBeenCalledWith("fivb");
    expect(screen.getByText("fivb")).toBeInTheDocument();
  });

  it("loads the organisation's groups from the management catalogue, not the joinable list", async () => {
    // The groups fetch is gated on a signed-in user, so the test must log in.
    renderWithAuth(
      <OrganisationDetail />,
      authValue({
        user: { id: 7, email: "coach@example.com", roles: ["coach"] } as unknown as AuthContextValue["user"],
      }),
      "/organisations/fivb",
      "/organisations/:id",
    );

    await screen.findByRole("heading", { name: "FIVB" });
    await waitFor(() =>
      expect(mockedApi.groups).toHaveBeenCalledWith(
        expect.objectContaining({ organisation_id: 1, status: "active" }),
      ),
    );
    expect(mockedApi.groups).toHaveBeenCalledWith(
      expect.not.objectContaining({ joinable: expect.anything() }),
    );
  });

  it("renders the default location in the reusable Google Maps frame", async () => {
    vi.stubEnv("VITE_GOOGLE_MAPS_EMBED_API_KEY", "maps-key");
    mockedApi.organisation.mockResolvedValue(organisation({
      default_location: location({
        latitude: -33.919,
        longitude: 151.257,
        map_url: "https://www.google.com/maps/search/?api=1&query=-33.919,151.257",
      }),
    }));

    renderWithAuth(<OrganisationDetail />, authValue(), "/organisations/fivb", "/organisations/:id");

    const frame = await screen.findByTitle("Map of Coogee Beach");
    expect(frame).toHaveAttribute(
      "src",
      expect.stringContaining("https://www.google.com/maps/embed/v1/place"),
    );
    expect(frame).toHaveAttribute("src", expect.stringContaining("key=maps-key"));
    expect(frame).toHaveAttribute("src", expect.stringContaining("q=-33.919%2C151.257"));
    expect(screen.getByRole("link", { name: /open in google maps/i })).toHaveAttribute(
      "href",
      "https://www.google.com/maps/search/?api=1&query=-33.919,151.257",
    );
    vi.unstubAllEnvs();
  });

  it("creates a group for the current organisation from the detail card", async () => {
    const user = userEvent.setup();
    const organisation16 = organisation({ id: 16, name: "Northern Club" });
    mockedApi.organisation.mockResolvedValue(organisation16);
    mockedApi.organisations.mockResolvedValue(paginated([organisation16]));
    // Mock organisation locations - return one verified location for the dropdown
    mockedApi.organisationLocations.mockResolvedValue({
      locations: [
        {
          id: 5,
          name: "Coogee Beach",
          location_type: "beach",
          formatted_address: null,
          locality: "Sydney",
          administrative_area: "NSW",
          country_code: "AU",
          timezone: "Australia/Sydney",
          latitude: null,
          longitude: null,
          status: "active",
          verification_status: "verified",
          geocoding_status: "not_requested",
          coordinate_source: null,
          map_url: null,
          association_id: 10,
          notes: null,
          default: true,
        },
      ],
    });
    // Mock organisation members - return active membership for the test user (account_id: 7)
    mockedApi.organisationMembers.mockResolvedValue({
      organisation: { id: 16, name: "Northern Club" },
      data: [
        {
          id: 100,
          organisation_id: 16,
          person_id: 7,
          person_name: "Test Coach",
          role: "coach",
          role_label: "Coach",
          status: "active",
          status_label: "Active",
          account_id: 7,
          joined_at: "2026-01-01T00:00:00Z",
          left_at: null,
          manages: true,
          created_at: "2026-01-01T00:00:00Z",
          updated_at: "2026-01-01T00:00:00Z",
        },
      ],
    });
    mockedApi.createGroup.mockResolvedValue({
      group: {
        id: 31,
        name: "Monday squad",
        slug: "monday-squad",
        description: "Development roster",
        status: "active",
        status_label: "Active",
        visibility: "private",
        requires_approval: true,
        approval_required: true,
        can_approve_members: true,
        player_count: 0,
        organisation: { id: 16, name: "Northern Club" },
        owner: null,
        created_by: null,
        created_at: "2026-10-22T00:00:00Z",
        updated_at: "2026-10-22T00:00:00Z",
        members: [],
      },
    });

    renderWithAuth(
      <OrganisationDetail />,
      authValue({ user: { id: 7, account_id: 7, email: "coach@example.com", roles: ["coach"] } as unknown as AuthContextValue["user"] }),
      "/organisations/16",
      "/organisations/:id",
    );

    expect(await screen.findByRole("heading", { name: "Create a group" })).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^name$/i), "Monday squad");
    await user.type(screen.getByLabelText(/^description$/i), "Development roster");
    await user.selectOptions(screen.getByLabelText(/^visibility$/i), "private");
    await user.selectOptions(screen.getByLabelText(/^location \*$/i), "5");
    await user.click(screen.getByLabelText(/require approval for new members/i));
    await user.click(screen.getByRole("button", { name: /create group/i }));

    expect(mockedApi.createGroup).toHaveBeenCalledWith({
      name: "Monday squad",
      description: "Development roster",
      visibility: "private",
      organisation_id: 16,
      requires_approval: true,
      default_location_id: 5,
    });
    expect(await screen.findByRole("link", { name: "Monday squad" })).toHaveAttribute("href", "/groups/--monday-squad");
    expect(screen.getByRole("status")).toHaveTextContent("Monday squad created.");
  });

  it("does not show the group creation card to users without a group creator role", async () => {
    renderWithAuth(<OrganisationDetail />, authValue(), "/organisations/1", "/organisations/:id");
    await screen.findByRole("heading", { name: "FIVB" });
    expect(screen.queryByRole("heading", { name: "Create a group" })).not.toBeInTheDocument();
  });

  it("edits organisation details", async () => {
    mockedApi.updateOrganisation.mockResolvedValue(organisation({ name: "FIVB Renamed", slug: "fivb-world", can_edit: true }));
    renderWithAuth(<OrganisationDetail />, authValue(), "/organisations/fivb", "/organisations/:id");
    await screen.findByRole("heading", { name: "FIVB" });

    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    const name = screen.getByLabelText(/^name$/i);
    await userEvent.clear(name);
    await userEvent.type(name, "FIVB Renamed");
    const slug = screen.getByLabelText(/^slug$/i);
    await userEvent.clear(slug);
    await userEvent.type(slug, "fivb-world");
    await userEvent.click(screen.getByRole("button", { name: /save changes/i }));

    expect(mockedApi.updateOrganisation).toHaveBeenCalledWith(1, expect.objectContaining({
      name: "FIVB Renamed",
      slug: "fivb-world",
    }));
    expect(await screen.findByRole("status")).toHaveTextContent("FIVB Renamed updated.");
  });

  it("updates a roster member role", async () => {
    mockedApi.updateOrganisationMembership.mockResolvedValue(membership({ role: "coach", role_label: "Coach" }));
    renderWithAuth(<OrganisationDetail />, authValue(), "/organisations/1", "/organisations/:id");
    await screen.findByText("Alex Owner");

    await userEvent.selectOptions(screen.getByLabelText("Role for Alex Owner"), "coach");

    expect(mockedApi.updateOrganisationMembership).toHaveBeenCalledWith(1, 10, { role: "coach" });
    expect(await screen.findByRole("status")).toHaveTextContent("Alex Owner is now Coach.");
  });

  it("adds a searched polymorphic candidate to the roster", async () => {
    mockedApi.organisationMemberCandidates.mockResolvedValue([{ id: "PlayerProfile:77", memberable_type: "PlayerProfile", memberable_id: 77, account_id: null, player_profile_id: 77, coach_profile_id: null, display_name: "Rosa New", member_type_label: "Player profile", account_status: "profile_only" }]);
    mockedApi.addOrganisationMember.mockResolvedValue(membership({ id: 77, memberable_type: "PlayerProfile", memberable_id: 77, person_name: "Rosa New", display_name: "Rosa New", role: "member", role_label: "Member" }));
    renderWithAuth(<OrganisationDetail />, authValue(), "/organisations/1", "/organisations/:id");
    await screen.findByText("Alex Owner");

    await userEvent.click(screen.getByRole("button", { name: /add someone/i }));
    await userEvent.type(screen.getByPlaceholderText("Search by name"), "Ro");
    const row = await screen.findByText("Rosa New");
    await userEvent.click(within(row.closest("li") as HTMLElement).getByRole("button", { name: "Select" }));
    await userEvent.click(screen.getByRole("button", { name: /^add$/i }));

    expect(mockedApi.organisationMemberCandidates).toHaveBeenCalledWith(1, "Ro");
    expect(mockedApi.addOrganisationMember).toHaveBeenCalledWith(1, { memberable_type: "PlayerProfile", memberable_id: 77 }, { role: "member" });
    expect(await screen.findByRole("status")).toHaveTextContent("Rosa New added to the roster.");
  });
});

describe("Pending organisation requests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedApi.organisation.mockResolvedValue(organisation({ can_approve_members: true }));
    mockedApi.organisations.mockResolvedValue(paginated([organisation()]));
    mockedApi.organisationLocations.mockResolvedValue({ locations: [] });
    mockedApi.organisationMembers.mockResolvedValue({ organisation: { id: 1, name: "FIVB" }, data: [membership({ id: 42, person_id: 10, status: "pending", status_label: "Pending" })] });
    mockedApi.groups.mockResolvedValue(paginated([]));
    mockedApi.tournaments.mockResolvedValue(paginated([]));
  });

  it("approves by membership ID and moves the request into active members", async () => {
    mockedApi.approveOrganisationMembership.mockResolvedValue({ membership: membership({ id: 42 }) });
    renderWithAuth(<OrganisationDetail />, authValue(), "/organisations/1", "/organisations/:id");
    expect(await screen.findByText("Pending requests (1)")).toBeInTheDocument();
    expect(screen.getByText("Active members (0)")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Approve" }));
    expect(mockedApi.approveOrganisationMembership).toHaveBeenCalledWith(1, 42);
    expect(await screen.findByText("Active members (1)")).toBeInTheDocument();
    expect(screen.queryByText("Pending requests (1)")).not.toBeInTheDocument();
  });

  it("rejects a pending request and removes it", async () => {
    mockedApi.rejectOrganisationMembership.mockResolvedValue({ removed: true, membership_id: 42 });
    renderWithAuth(<OrganisationDetail />, authValue(), "/organisations/1", "/organisations/:id");
    await userEvent.click(await screen.findByRole("button", { name: "Reject" }));
    expect(mockedApi.rejectOrganisationMembership).toHaveBeenCalledWith(1, 42);
    await waitFor(() => expect(screen.queryByText("Pending requests (1)")).not.toBeInTheDocument());
  });

  it("keeps the request visible when approval fails", async () => {
    mockedApi.approveOrganisationMembership.mockRejectedValue(new Error("Approval denied"));
    renderWithAuth(<OrganisationDetail />, authValue(), "/organisations/1", "/organisations/:id");
    await userEvent.click(await screen.findByRole("button", { name: "Approve" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Approval denied");
    expect(screen.getByText("Pending requests (1)")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Approve" })).toBeEnabled();
  });

  it("does not offer decisions without approval permission", async () => {
    mockedApi.organisation.mockResolvedValue(organisation({ can_manage_members: true, can_approve_members: false }));
    renderWithAuth(<OrganisationDetail />, authValue(), "/organisations/1", "/organisations/:id");
    await screen.findByText("Pending requests (1)");
    expect(screen.queryByRole("button", { name: "Approve" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reject" })).not.toBeInTheDocument();
  });
});

describe("Organisation directory sections (issue #288)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockedApi.organisationLocations.mockResolvedValue({ locations: [] });
    mockedApi.locations.mockResolvedValue(paginated([]));
  });

  it("groups independent organisations under a virtual country node", async () => {
    mockedApi.organisations.mockResolvedValue(
      paginated([
        organisation({ id: 1, name: "FIVB", classification: "official" }),
        organisation({ id: 2, name: "Beach Volleyball in Bondi", classification: "independent", country_code: "AU" }),
        organisation({ id: 3, name: "Beach Volleyball in Clovelly", classification: "independent", country_code: "AU" }),
      ]),
    );
    renderWithAuth(<Organisations />);

    expect(await screen.findByText("Australia")).toBeInTheDocument();
    expect(screen.getByText(/2 organisations/)).toBeInTheDocument();
    // The official root renders in the hierarchy itself, not under a country.
    expect(screen.getByRole("link", { name: "FIVB" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Beach Volleyball in Bondi" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Beach Volleyball in Clovelly" })).toBeInTheDocument();
  });

  it("keeps independent organisations without a country visible under Unspecified", async () => {
    mockedApi.organisations.mockResolvedValue(
      paginated([
        organisation({
          id: 2,
          name: "Beach Volleyball in Nowhere",
          classification: "independent",
          country_code: null,
        }),
      ]),
    );
    renderWithAuth(<Organisations />);

    expect(await screen.findByText("Unspecified country")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Beach Volleyball in Nowhere" })).toBeInTheDocument();
  });

  it("renders unclassified organisations under Other instead of hiding them", async () => {
    mockedApi.organisations.mockResolvedValue(
      paginated([organisation({ id: 3, name: "Mystery Club" })]),
    );
    renderWithAuth(<Organisations />);

    expect(await screen.findByText("Other organisations")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Mystery Club" })).toBeInTheDocument();
  });

  it("collapses and reopens a country group", async () => {
    mockedApi.organisations.mockResolvedValue(
      paginated([
        organisation({ id: 2, name: "Beach Volleyball in Bondi", classification: "independent", country_code: "AU" }),
      ]),
    );
    renderWithAuth(<Organisations />);
    expect(await screen.findByRole("link", { name: "Beach Volleyball in Bondi" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /collapse australia/i }));
    expect(screen.queryByRole("link", { name: "Beach Volleyball in Bondi" })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /expand australia/i }));
    expect(screen.getByRole("link", { name: "Beach Volleyball in Bondi" })).toBeInTheDocument();
  });
});

describe("Organisation directory list view and actions (issue #288)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockedApi.organisationLocations.mockResolvedValue({ locations: [] });
    mockedApi.locations.mockResolvedValue(paginated([]));
  });

  it("switches to the list view without refetching and sorts by name", async () => {
    mockedApi.organisations.mockResolvedValue(
      paginated([
        organisation({ id: 1, name: "Zulu Club", classification: "official" }),
        organisation({ id: 2, name: "Alpha Club", classification: "official" }),
      ]),
    );
    renderWithAuth(<Organisations />);
    await screen.findByRole("link", { name: "Zulu Club" });

    const initialCallCount = mockedApi.organisations.mock.calls.length;
    await userEvent.click(screen.getByRole("button", { name: "List" }));

    const table = screen.getByRole("table");
    const rows = within(table).getAllByRole("row");
    // Header row plus both organisations, alphabetical before any sort click.
    expect(rows).toHaveLength(3);
    expect(within(rows[1]).getByRole("link", { name: "Alpha Club" })).toBeInTheDocument();

    // Clicking the Organisation header flips the sort to descending.
    await userEvent.click(screen.getByRole("button", { name: "Organisation" }));
    expect(within(table).getAllByRole("row")[1]).toHaveTextContent("Zulu Club");

    // Switching views and sorting never hit the API again.
    expect(mockedApi.organisations).toHaveBeenCalledTimes(initialCallCount);
  });

  it("archives an organisation from the row actions menu", async () => {
    mockedApi.organisations.mockResolvedValue(
      paginated([organisation({ id: 1, name: "FIVB", can_edit: true, classification: "official" })]),
    );
    mockedApi.archiveOrganisation.mockResolvedValue(organisation());
    renderWithAuth(<Organisations />);
    await screen.findByRole("link", { name: "FIVB" });

    await userEvent.click(screen.getByRole("button", { name: "Actions for FIVB" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Archive" }));

    await waitFor(() => expect(mockedApi.archiveOrganisation).toHaveBeenCalledWith(1));
    expect(await screen.findByText("FIVB archived.")).toBeInTheDocument();
  });

  it("does not offer archive without edit permission", async () => {
    mockedApi.organisations.mockResolvedValue(
      paginated([organisation({ id: 1, name: "FIVB", can_edit: false, classification: "official" })]),
    );
    renderWithAuth(<Organisations />);
    await screen.findByRole("link", { name: "FIVB" });

    await userEvent.click(screen.getByRole("button", { name: "Actions for FIVB" }));
    expect(screen.queryByRole("menuitem", { name: "Archive" })).not.toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "View" })).toBeInTheDocument();
  });

  it("deletes only after confirmation", async () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);
    mockedApi.organisations.mockResolvedValue(
      paginated([organisation({ id: 1, name: "Empty Club", can_delete: true, classification: "official" })]),
    );
    renderWithAuth(<Organisations />);
    await screen.findByRole("link", { name: "Empty Club" });

    await userEvent.click(screen.getByRole("button", { name: "Actions for Empty Club" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Delete" }));

    expect(confirmSpy).toHaveBeenCalled();
    expect(mockedApi.deleteOrganisation).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
  });

  it("shows a distinct message when a search has no results", async () => {
    mockedApi.organisations.mockResolvedValue(paginated([organisation()]));
    renderWithAuth(<Organisations />);
    await screen.findByRole("link", { name: "FIVB" });

    await userEvent.type(screen.getByLabelText("Search organisations"), "zzzz");
    expect(await screen.findByText("No organisations match your search.")).toBeInTheDocument();
    expect(screen.queryByText("No organisations yet")).not.toBeInTheDocument();
  });

  it("moves the keyboard cursor through the tree with arrow keys", async () => {
    mockedApi.organisations.mockResolvedValue(
      paginated([
        organisation({ id: 1, name: "FIVB", classification: "official" }),
        organisation({
          id: 2,
          name: "Volleyball Australia",
          parent_organisation_id: 1,
          classification: "official",
        }),
      ]),
    );
    renderWithAuth(<Organisations />);
    await screen.findByRole("link", { name: "Volleyball Australia" });

    const tree = screen.getByRole("tree");
    fireEvent.keyDown(tree, { key: "ArrowDown" });
    await waitFor(() => expect(tree).toHaveAttribute("aria-activedescendant", "org-row-2"));
  });
});
describe("Organisation detail navigation (issue #288 regression)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockedApi.organisations.mockResolvedValue(paginated([]));
    mockedApi.organisationLocations.mockResolvedValue({ locations: [] });
    mockedApi.groups.mockResolvedValue(paginated([]));
    mockedApi.tournaments.mockResolvedValue(paginated([]));
  });

  it("keeps the parent organisation page instead of bouncing back to the child", async () => {
    // The reported bug: navigating child → parent flickered forever because the
    // slug-reconciliation effect compared the NEW route param against the STALE
    // organisation still in state and redirected back, which re-triggered the
    // effect, which redirected again — alternating between the two slugs.
    const parent = organisation({
      id: 2,
      name: "Volleyball NSW",
      slug: "volleyball-nsw",
      parent_organisation_id: null,
      parent_organisation: null,
    });
    const child = organisation({
      id: 1,
      name: "Blacktown City Beach Volleyball",
      slug: "blacktown-city-beach-volleyball",
      parent_organisation_id: 2,
      parent_organisation: { id: 2, name: "Volleyball NSW", slug: "volleyball-nsw" },
    });
    mockedApi.organisation.mockImplementation(async (identifier) =>
      identifier === "volleyball-nsw" ? parent : child,
    );

    renderWithAuth(
      <OrganisationDetail />,
      authValue(),
      "/organisations/blacktown-city-beach-volleyball",
      "/organisations/:id",
    );

    // The child renders first, with its parent link in the Details list.
    expect(
      await screen.findByRole("heading", { name: "Blacktown City Beach Volleyball" }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("link", { name: "Volleyball NSW" }));

    // The parent loads and stays on screen.
    expect(
      await screen.findByRole("heading", { name: "Volleyball NSW" }),
    ).toBeInTheDocument();
    expect(mockedApi.organisation).toHaveBeenCalledWith("volleyball-nsw");

    // Let any stray effect settle: the flicker re-fetched the child repeatedly,
    // so a regression shows up as the child heading returning (or the parent's
    // request count spiralling). One beat is enough; mocked fetches resolve
    // immediately, so a loop would run away inside it.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(
      screen.queryByRole("heading", { name: "Blacktown City Beach Volleyball" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Volleyball NSW" }),
    ).toBeInTheDocument();
  });
});

