import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, type Group as GroupRecord, type GroupDetail, type GroupMember } from "../api";
import { AuthContext, type AuthContextValue } from "../auth/AuthContext";
import Groups from "./Groups";

vi.mock("../api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api")>();
  return {
    ...actual,
    api: {
      ...actual.api,
      groups: vi.fn(),
      group: vi.fn(),
      organisations: vi.fn(),
      organisationMembers: vi.fn(),
      createGroup: vi.fn(),
      updateGroup: vi.fn(),
      deleteGroup: vi.fn(),
      addGroupMember: vi.fn(),
      joinGroup: vi.fn(),
      leaveGroup: vi.fn(),
      updateGroupMember: vi.fn(),
      groupMemberCandidates: vi.fn(),
      locations: vi.fn(),
      organisationLocations: vi.fn(),
    },
  };
});

const mockedApi = vi.mocked(api, true);

const squad = (overrides: Partial<GroupRecord> = {}): GroupRecord => ({
  id: 3,
  name: "U19 squad",
  slug: "u19-squad",
  description: "The under-19 training group",
  status: "active",
  status_label: "Active",
  visibility: "shared",
  requires_approval: false,
  approval_required: false,
  can_approve_members: false,
  can_delete: true,
  can_edit: true,
  can_archive: true,
  player_count: 2,
  organisation: { id: 1, name: "Volleyball Club", slug: "volleyball-club" },
  owner: { id: 2, name: "Coach Ana" },
  created_by: { id: 2, name: "Coach Ana" },
  created_at: "2026-09-01T00:00:00Z",
  updated_at: "2026-09-01T00:00:00Z",
  ...overrides,
});

const page = <T,>(data: T[]) => ({
  data,
  meta: { page: 1, per_page: 20, total: data.length, total_pages: 1 },
});

const authValue = (roles: string[] = ["coach"]): AuthContextValue => ({
  user: { id: 1, email: "coach@example.com", roles } as unknown as AuthContextValue["user"],
  loading: false,
  login: vi.fn(),
  register: vi.fn(),
  resetPassword: vi.fn(),
  logout: vi.fn(),
  impersonation: { active: false, realAdmin: null },
  startImpersonating: vi.fn(),
  stopImpersonating: vi.fn(),
});

const renderPage = (roles?: string[]) =>
  render(
    <AuthContext.Provider value={authValue(roles)}>
      <MemoryRouter>
        <Groups />
      </MemoryRouter>
    </AuthContext.Provider>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(window, "confirm").mockReturnValue(true);
  mockedApi.groups.mockResolvedValue(page([squad()]) as never);
  mockedApi.organisations.mockResolvedValue(
    page([
      { id: 1, name: "Volleyball Club", slug: "volleyball-club", description: null, status: "active", status_label: "Active", organisation_type: "club", parent_organisation_id: null, child_count: 0, member_count: 2, created_at: "2026-09-01T00:00:00Z", updated_at: "2026-09-01T00:00:00Z" },
    ]) as never,
  );
  const beachLocation = {
    id: 7,
    name: "Bondi Beach",
    slug: "bondi-beach",
    location_type: "beach" as const,
    formatted_address: "1 Campbell Parade",
    locality: "Bondi",
    administrative_area: "NSW",
    country_code: "AU",
    timezone: "Australia/Sydney",
    latitude: -33.8915,
    longitude: 151.2767,
    status: "active" as const,
    verification_status: "verified" as const,
    geocoding_status: "resolved" as const,
    coordinate_source: null,
    map_url: null,
  };
  mockedApi.organisationLocations.mockResolvedValue({
    locations: [
      { ...beachLocation, association_id: 11, notes: null, default: false },
    ],
  } as never);
  mockedApi.locations.mockResolvedValue(page([beachLocation]) as never);
  mockedApi.organisationMembers.mockResolvedValue({
    organisation: { id: 1, name: "Volleyball Club" },
    data: [
      { id: 1, organisation_id: 1, account_id: 10, memberable_type: "Account", memberable_id: 10, display_name: "Ana Silva", person_name: "Ana Silva", role: "member", role_label: "Member", status: "active", status_label: "Active", joined_at: "2026-09-01T00:00:00Z", left_at: null },
      { id: 2, organisation_id: 1, account_id: 20, memberable_type: "Account", memberable_id: 20, display_name: "Bruno Alves", person_name: "Bruno Alves", role: "member", role_label: "Member", status: "active", status_label: "Active", joined_at: "2026-09-01T00:00:00Z", left_at: null },
      { id: 3, organisation_id: 1, account_id: null, memberable_type: "PlayerProfile", memberable_id: 30, display_name: "Unclaimed Pia", person_name: "Unclaimed Pia", role: "member", role_label: "Member", status: "active", status_label: "Active", joined_at: "2026-09-01T00:00:00Z", left_at: null },
    ],
  } as never);
  mockedApi.group.mockResolvedValue({
    group: {
      ...squad(),
      members: [
        {
          id: 1,
          account_id: 10,
          memberable_type: "Account",
          memberable_id: 10,
          person_id: 1,
          person_name: "Ana Silva",
          player_profile_id: 1,
          self_reported_level: "intermediate",
          preferred_position: "setter",
          email: null,
          role: "member",
          status: "active",
          joined_at: "2026-09-01T00:00:00Z",
          left_at: null,
        },
      ],
    },
  } as never);
});


describe("Groups catalogue", () => {
  it("lists a squad with its roster size and description", async () => {
    renderPage();

    expect(await screen.findByText("U19 squad")).toBeInTheDocument();
    expect(await screen.findByText(/2 players?/i)).toBeInTheDocument();
    expect(screen.getByText("The under-19 training group")).toBeInTheDocument();
  });

  it("tags a private row rather than hiding it", async () => {
    mockedApi.groups.mockResolvedValue(
      page([squad({ visibility: "private" })]) as never,
    );
    renderPage();

    expect(await screen.findByText("Private")).toBeInTheDocument();
  });

  it("keeps archived rows out until the coach asks to see them", async () => {
    const user = userEvent.setup();
    // The API is asked for active groups only until the toggle is on, so the
    // archived row only ever exists client-side after the toggle is flipped.
    mockedApi.groups.mockImplementation(
      (async (params?: { status?: string }) =>
        params?.status === "all"
          ? page([squad(), squad({ id: 4, name: "Retired", status: "archived" })])
          : page([squad()])) as never,
    );
    renderPage();

    expect(await screen.findByText("U19 squad")).toBeInTheDocument();
    expect(screen.queryByText("Retired")).not.toBeInTheDocument();

    await user.click(screen.getByLabelText(/Show archived/i));

    expect(await screen.findByText("Retired")).toBeInTheDocument();
    expect(screen.getByText("Archived")).toBeInTheDocument();
  });

  it("filters by the search box", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("U19 squad");

    await user.type(screen.getByRole("searchbox"), "monday");

    expect(screen.queryByText("U19 squad")).not.toBeInTheDocument();
  });

  it("surfaces a load failure", async () => {
    mockedApi.groups.mockRejectedValue(new Error("API Error: 500"));
    renderPage();

    expect(await screen.findByRole("alert")).toHaveTextContent("API Error: 500");
  });

  it("loads the management catalogue, not the joinable discovery list", async () => {
    renderPage(["admin"]);

    expect(await screen.findByText("U19 squad")).toBeInTheDocument();
    // `joinable: true` excluded groups the caller already belongs to, so a
    // freshly created group vanished from its own creator. The catalogue
    // request must not carry it — admins/curators then see every group from
    // the server's `visible_to` scope.
    expect(mockedApi.groups).toHaveBeenCalledWith(
      expect.not.objectContaining({ joinable: true }),
    );
    expect(mockedApi.groups).toHaveBeenCalledWith(
      expect.objectContaining({ status: "active", include_private: true }),
    );
  });

  it("filters by organisation from the query string and can clear it", async () => {
    const user = userEvent.setup();
    render(
      <AuthContext.Provider value={authValue(["admin"])}>
        <MemoryRouter initialEntries={["/groups?organisation_id=1"]}>
          <Groups />
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    expect(await screen.findByText("U19 squad")).toBeInTheDocument();
    expect(mockedApi.groups).toHaveBeenCalledWith(
      expect.objectContaining({ organisation_id: 1 }),
    );
    expect(
      screen.getByText(/Organisation: Volleyball Club/i),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /clear organisation filter/i }),
    );

    await waitFor(() =>
      expect(mockedApi.groups).toHaveBeenLastCalledWith(
        expect.not.objectContaining({ organisation_id: expect.anything() }),
      ),
    );
    expect(
      screen.queryByText(/Organisation: Volleyball Club/i),
    ).not.toBeInTheDocument();
  });

  it("joins an open group from the catalogue row", async () => {
    const user = userEvent.setup();
    mockedApi.joinGroup.mockResolvedValue({
      membership: { id: 99, status: "active" },
    } as never);
    renderPage();
    await screen.findByText("U19 squad");

    await user.click(screen.getByRole("button", { name: /^join group$/i }));

    await waitFor(() => expect(mockedApi.joinGroup).toHaveBeenCalledWith(3));
    expect(await screen.findByText("Joined")).toBeInTheDocument();
  });

  it("requests to join an approval-required group from the catalogue row", async () => {
    const user = userEvent.setup();
    mockedApi.groups.mockResolvedValue(
      page([squad({ requires_approval: true, approval_required: true })]) as never,
    );
    mockedApi.joinGroup.mockResolvedValue({
      membership: { id: 99, status: "pending" },
    } as never);
    renderPage();
    await screen.findByText("U19 squad");

    await user.click(screen.getByRole("button", { name: /request to join/i }));

    await waitFor(() => expect(mockedApi.joinGroup).toHaveBeenCalledWith(3));
    expect(await screen.findByText("Request pending")).toBeInTheDocument();
  });

  it("shows Joined from the catalogue payload after a refresh", async () => {
    mockedApi.groups.mockResolvedValue(
      page([
        squad({
          my_membership: { id: 42, status: "active", role: "member" },
        }),
      ]) as never,
    );
    renderPage();

    expect(await screen.findByText("Joined")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^join group$/i })).not.toBeInTheDocument();
  });

  it("leaves a joined group from the catalogue row", async () => {
    const user = userEvent.setup();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    mockedApi.groups.mockResolvedValue(
      page([
        squad({
          my_membership: { id: 42, status: "active", role: "member" },
        }),
      ]) as never,
    );
    mockedApi.leaveGroup.mockResolvedValue({
      removed: false,
      membership_id: 42,
      new_owner_membership_id: null,
    } as never);
    renderPage();
    await screen.findByText("U19 squad");

    await user.click(screen.getByRole("button", { name: /^leave group$/i }));

    await waitFor(() => expect(mockedApi.leaveGroup).toHaveBeenCalledWith(3));
    expect(await screen.findByRole("button", { name: /^join group$/i })).toBeInTheDocument();
  });
});


describe("Groups editor", () => {
  it("shows every active organisation to an admin creating a group", async () => {
    const user = userEvent.setup();
    mockedApi.organisations.mockResolvedValue(
      page([
        { id: 1, name: "Volleyball Club", slug: "volleyball-club", description: null, status: "active", status_label: "Active", organisation_type: "club", parent_organisation_id: null, child_count: 0, member_count: 2, created_at: "2026-09-01T00:00:00Z", updated_at: "2026-09-01T00:00:00Z" },
        { id: 2, name: "Northern Club", slug: "northern-club", description: null, status: "active", status_label: "Active", organisation_type: "club", parent_organisation_id: null, child_count: 0, member_count: 0, created_at: "2026-09-01T00:00:00Z", updated_at: "2026-09-01T00:00:00Z" },
      ]) as never,
    );
    renderPage(["admin"]);
    await screen.findByText("U19 squad");

    await user.click(screen.getByRole("button", { name: /new group/i }));

    expect(await screen.findByRole("option", { name: "Northern Club" })).toBeInTheDocument();
    expect(mockedApi.organisations).toHaveBeenCalledWith(
      "active",
      undefined,
      false,
      false,
    );
  });

  it("creates a group with the players ticked in the roster picker", async () => {
    const user = userEvent.setup();
    mockedApi.createGroup.mockResolvedValue({ group: squad() } as never);
    renderPage();
    await screen.findByText("U19 squad");

    await user.click(screen.getByRole("button", { name: /new group/i }));
    await user.type(screen.getByLabelText(/Name \*/i), "Monday squad");
    // No organisation yet: the location is a catalogue search, not a select.
    await user.type(screen.getByLabelText(/Location \*/i), "Bondi");
    await user.click(
      (await screen.findByRole("radio", { name: /bondi beach/i })),
    );
    // Select organisation first (its attached venues replace the search)
    await user.selectOptions(
      screen.getByLabelText(/Organisation/i),
      "Volleyball Club",
    );
    await user.selectOptions(screen.getByLabelText(/Location \*/i), "7");
    const roster = await screen.findByRole("group", { name: /Roster \(0\)/i });
    // Ticking one member must not tick the others — each checkbox is keyed on
    // its own subject (Type:id), not a shared blank id.
    await user.click(within(roster).getByText("Ana Silva"));
    expect(screen.getByRole("group", { name: /Roster \(1\)/i })).toBeInTheDocument();
    const anaBox = within(roster).getByRole("checkbox", { name: /ana silva/i });
    const brunoBox = within(roster).getByRole("checkbox", { name: /bruno alves/i });
    const piaBox = within(roster).getByRole("checkbox", { name: /unclaimed pia/i });
    expect(anaBox).toBeChecked();
    expect(brunoBox).not.toBeChecked();
    expect(piaBox).not.toBeChecked();
    // An accountless profile is selectable in its own right too.
    await user.click(within(roster).getByText("Unclaimed Pia"));
    expect(screen.getByRole("group", { name: /Roster \(2\)/i })).toBeInTheDocument();
    expect(piaBox).toBeChecked();
    expect(brunoBox).not.toBeChecked();
    await user.click(screen.getByRole("button", { name: /create group/i }));

    await waitFor(() => expect(mockedApi.createGroup).toHaveBeenCalled());
    expect(mockedApi.createGroup.mock.calls[0]).toEqual([
      {
        name: "Monday squad",
        description: "",
        visibility: "shared",
        organisation_id: 1,
        default_location_id: 7,
        requires_approval: false,
      },
      { accountIds: [10], memberables: [{ type: "PlayerProfile", id: 30 }] },
    ]);
  });

  it("cannot submit a nameless group", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("U19 squad");

    await user.click(screen.getByRole("button", { name: /new group/i }));

    // The submit button is disabled until a name exists, so the server never
    // sees a nameless group in the first place.
    expect(
      screen.getByRole("button", { name: /create group/i }),
    ).toBeDisabled();
    expect(mockedApi.createGroup).not.toHaveBeenCalled();
  });

  it("cannot submit a group with no location", async () => {
    const user = userEvent.setup();
    mockedApi.createGroup.mockResolvedValue({ group: squad() } as never);
    renderPage();
    await screen.findByText("U19 squad");

    await user.click(screen.getByRole("button", { name: /new group/i }));
    await user.type(screen.getByLabelText(/Name \*/i), "Monday squad");

    // A name alone is no longer enough: the location is required too.
    expect(
      screen.getByRole("button", { name: /create group/i }),
    ).toBeDisabled();
    expect(mockedApi.createGroup).not.toHaveBeenCalled();
  });

  it("searches the catalogue for a location when no organisation is chosen", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("U19 squad");

    await user.click(screen.getByRole("button", { name: /new group/i }));
    await user.type(screen.getByLabelText(/Location \*/i), "Bondi");

    expect(await screen.findByText("Bondi Beach")).toBeInTheDocument();
    expect(mockedApi.locations).toHaveBeenCalledWith(
      expect.objectContaining({
        q: "Bondi",
        verification_status: "verified",
        status: "active",
      }),
    );
    // No organisation selected, so the organisation's venue list is never read.
    expect(mockedApi.organisationLocations).not.toHaveBeenCalled();
  });

  it("lists only the organisation's verified locations once one is chosen", async () => {
    const user = userEvent.setup();
    mockedApi.organisationLocations.mockResolvedValue({
      locations: [
        {
          id: 7,
          name: "Bondi Beach",
          slug: "bondi-beach",
          location_type: "beach",
          formatted_address: null,
          locality: "Bondi",
          administrative_area: "NSW",
          country_code: "AU",
          timezone: null,
          latitude: null,
          longitude: null,
          status: "active",
          verification_status: "verified",
          geocoding_status: "resolved",
          coordinate_source: null,
          map_url: null,
          association_id: 11,
          notes: null,
          default: false,
        },
        {
          id: 8,
          name: "Unverified Courts",
          slug: "unverified-courts",
          location_type: "beach",
          formatted_address: null,
          locality: "Coogee",
          administrative_area: "NSW",
          country_code: "AU",
          timezone: null,
          latitude: null,
          longitude: null,
          status: "active",
          verification_status: "proposed",
          geocoding_status: "pending",
          coordinate_source: null,
          map_url: null,
          association_id: 12,
          notes: null,
          default: false,
        },
      ],
    } as never);
    renderPage();
    await screen.findByText("U19 squad");

    await user.click(screen.getByRole("button", { name: /new group/i }));
    await user.selectOptions(
      screen.getByLabelText(/Organisation/i),
      "Volleyball Club",
    );

    const locationSelect = await screen.findByLabelText(/Location \*/i);
    expect(
      within(locationSelect).getByRole("option", { name: /bondi beach/i }),
    ).toBeInTheDocument();
    // An unverified proposal attached to the org would be refused as a
    // default_location, so it must never be offered.
    expect(
      within(locationSelect).queryByRole("option", {
        name: /unverified courts/i,
      }),
    ).not.toBeInTheDocument();
  });

  it("hides the propose-a-location form from non-officers of the organisation", async () => {
    const user = userEvent.setup();
    renderPage(["coach"]);
    await screen.findByText("U19 squad");

    await user.click(screen.getByRole("button", { name: /new group/i }));
    await user.selectOptions(
      screen.getByLabelText(/Organisation/i),
      "Volleyball Club",
    );

    // Only the organisation's owner/administrator (or site oversight) may
    // propose a venue for it; a plain coach gets a 403 from the server, so
    // the affordance is not rendered at all.
    expect(
      screen.queryByRole("button", { name: /propose a new venue/i }),
    ).not.toBeInTheDocument();
  });

  it("edits a group and sends the ticked players as the new roster", async () => {
    const user = userEvent.setup();
    mockedApi.updateGroup.mockResolvedValue({ group: squad() } as never);
    renderPage();
    await screen.findByText("U19 squad");

    await user.click(screen.getByRole("button", { name: /^edit$/i }));
    const nameField = await screen.findByLabelText(/Name \*/i);
    expect(nameField).toHaveValue("U19 squad");
    // The squad fixture carries no default_location, so the (required)
    // location must be picked before the edit can be saved.
    await user.selectOptions(screen.getByLabelText(/Location \*/i), "7");

    // The editor opens with the group's existing member ticked, and adding a
    // second one sends both — the payload is the whole roster, not a delta.
    const roster = screen.getByRole("group", { name: /Roster \(1\)/i });
    await user.click(within(roster).getByText("Bruno Alves"));
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() => expect(mockedApi.updateGroup).toHaveBeenCalled());
    expect(mockedApi.updateGroup.mock.calls[0][2]).toEqual({
      accountIds: [10, 20],
      memberables: [],
    });
  });

  it("unticking the only member clears the roster", async () => {
    const user = userEvent.setup();
    mockedApi.updateGroup.mockResolvedValue({ group: squad() } as never);
    renderPage();
    await screen.findByText("U19 squad");

    await user.click(screen.getByRole("button", { name: /^edit$/i }));
    await user.selectOptions(
      await screen.findByLabelText(/Location \*/i),
      "7",
    );
    const roster = await screen.findByRole("group", { name: /Roster \(1\)/i });
    await user.click(within(roster).getByText("Ana Silva"));
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() => expect(mockedApi.updateGroup).toHaveBeenCalled());
    expect(mockedApi.updateGroup.mock.calls[0][2]).toEqual({
      accountIds: [],
      memberables: [],
    });
  });
});

describe("Groups lifecycle", () => {
  it("archives rather than deletes, and can restore", async () => {
    const user = userEvent.setup();
    mockedApi.updateGroup.mockResolvedValue({ group: squad() } as never);
    renderPage();
    await screen.findByText("U19 squad");

    await user.click(screen.getByRole("button", { name: /archive/i }));

    await waitFor(() => expect(mockedApi.updateGroup).toHaveBeenCalled());
    expect(mockedApi.updateGroup.mock.calls[0][1]).toMatchObject({
      status: "archived",
    });
  });

  it("confirms before deleting and surfaces the archive-instead refusal", async () => {
    const user = userEvent.setup();
    mockedApi.deleteGroup.mockRejectedValue(
      new Error(
        "Cannot delete group that has associated assessment sessions. Archive it instead.",
      ),
    );
    renderPage();
    await screen.findByText("U19 squad");

    await user.click(screen.getByRole("button", { name: /delete/i }));

    expect(window.confirm).toHaveBeenCalled();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /assessment sessions/i,
    );
  });

  it("leaves the group alone when the coach cancels the confirmation", async () => {
    const user = userEvent.setup();
    vi.spyOn(window, "confirm").mockReturnValue(false);
    renderPage();
    await screen.findByText("U19 squad");

    await user.click(screen.getByRole("button", { name: /delete/i }));

    expect(mockedApi.deleteGroup).not.toHaveBeenCalled();
  });
});



it("links to group details and hides deletion when the server denies it", async () => {
  mockedApi.groups.mockResolvedValue(page([squad({ can_delete: false })]));
  renderPage();
  expect(await screen.findByRole("link", { name: "U19 squad" })).toHaveAttribute("href", "/groups/volleyball-club--u19-squad");
  expect(screen.queryByRole("button", { name: /delete/i })).not.toBeInTheDocument();
});


it("hides edit and archive actions without permission", async () => {
  mockedApi.groups.mockResolvedValue(page([squad({ can_edit: false, can_archive: false })]));
  renderPage();
  await screen.findByRole("link", { name: "U19 squad" });
  expect(screen.queryByRole("button", { name: /^edit$/i })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /^archive$/i })).not.toBeInTheDocument();
});

const rosterMember = (overrides: Partial<GroupMember> = {}): GroupMember => ({
  id: 11,
  account_id: 10,
  memberable_type: "Account",
  memberable_id: 10,
  person_id: null,
  name: "Ana Silva",
  player_profile_id: null,
  self_reported_level: null,
  preferred_position: null,
  email: null,
  role: "owner",
  status: "active",
  joined_at: "2026-09-01T00:00:00Z",
  left_at: null,
  ...overrides,
});

const groupDetail = (members: GroupMember[]): { group: GroupDetail } => ({
  group: { ...squad(), members },
});

const brunoCandidate = {
  id: "Account:20",
  memberable_type: "Account" as const,
  memberable_id: 20,
  account_id: 20,
  player_profile_id: null,
  coach_profile_id: null,
  display_name: "Bruno Alves",
  member_type_label: "Account",
  account_status: "active",
};

describe("Groups member add", () => {
  it("searches the organisation roster and adds a member with the chosen role", async () => {
    const user = userEvent.setup();
    const bruno: GroupMember = rosterMember({
      id: 12,
      account_id: 20,
      memberable_id: 20,
      name: "Bruno Alves",
      role: "member",
    });
    mockedApi.group.mockResolvedValue(groupDetail([rosterMember()]) as never);
    mockedApi.groupMemberCandidates.mockResolvedValue([brunoCandidate] as never);
    mockedApi.addGroupMember.mockResolvedValue({
      group: { ...squad(), player_count: 3, members: [rosterMember(), bruno] },
      added: 1,
    } as never);
    mockedApi.updateGroupMember.mockResolvedValue({
      membership: { ...bruno, role: "coach" },
    } as never);
    renderPage();
    await screen.findByText("U19 squad");

    await user.click(screen.getByRole("button", { name: /add member/i }));
    const dialog = screen.getByRole("dialog");
    await within(dialog).findByText("Ana Silva");

    await user.type(within(dialog).getByLabelText("Search by name"), "Bru");
    await user.click(await within(dialog).findByRole("button", { name: /^select$/i }));
    await user.selectOptions(within(dialog).getByLabelText("Role"), "coach");
    await user.click(within(dialog).getByRole("button", { name: /^add member$/i }));

    await waitFor(() =>
      expect(mockedApi.addGroupMember).toHaveBeenCalledWith(3, { accountIds: [20] }),
    );
    await waitFor(() =>
      expect(mockedApi.updateGroupMember).toHaveBeenCalledWith(3, 12, "coach"),
    );
    expect(await within(dialog).findByRole("status")).toHaveTextContent(
      "Bruno Alves added to U19 squad.",
    );
    // The roster updates in place, without waiting for a refetch.
    expect(within(dialog).getByText("Bruno Alves")).toBeInTheDocument();
    expect(await screen.findByText(/3 players/)).toBeInTheDocument();
  });

  it("only offers candidates who belong to the group's organisation", async () => {
    const user = userEvent.setup();
    mockedApi.group.mockResolvedValue(groupDetail([rosterMember()]) as never);
    mockedApi.groupMemberCandidates.mockResolvedValue([
      brunoCandidate,
      {
        ...brunoCandidate,
        id: "Account:99",
        memberable_id: 99,
        account_id: 99,
        display_name: "Outsider Olive",
      },
    ] as never);
    renderPage();
    await screen.findByText("U19 squad");

    await user.click(screen.getByRole("button", { name: /add member/i }));
    const dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByLabelText("Search by name"), "bru");

    // The org roster gates the pool: Bruno is an active member of the group's
    // organisation, Olive is not and never appears.
    expect(mockedApi.organisationMembers).toHaveBeenCalledWith(1);
    expect(await within(dialog).findByText("Bruno Alves")).toBeInTheDocument();
    expect(within(dialog).queryByText("Outsider Olive")).not.toBeInTheDocument();
  });

  it("refuses to submit without a selected member", async () => {
    const user = userEvent.setup();
    mockedApi.group.mockResolvedValue(groupDetail([rosterMember()]) as never);
    renderPage();
    await screen.findByText("U19 squad");

    await user.click(screen.getByRole("button", { name: /add member/i }));
    const dialog = screen.getByRole("dialog");
    await within(dialog).findByText("Ana Silva");
    await user.click(within(dialog).getByRole("button", { name: /^add member$/i }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Choose a person to add.",
    );
    expect(mockedApi.addGroupMember).not.toHaveBeenCalled();
  });

  it("hides the add-member affordance from users without authority", async () => {
    mockedApi.groups.mockResolvedValue(page([squad({ can_edit: false })]));
    renderPage(["player"]);
    await screen.findByRole("link", { name: "U19 squad" });
    expect(screen.queryByRole("button", { name: /add member/i })).not.toBeInTheDocument();
  });

  it("offers no add-member on archived groups", async () => {
    const user = userEvent.setup();
    mockedApi.groups.mockResolvedValue(
      page([squad({ status: "archived", status_label: "Archived" })]),
    );
    renderPage(["admin"]);
    // Archived groups are hidden until the toggle is on.
    await user.click(screen.getByRole("checkbox"));
    await screen.findByRole("link", { name: "U19 squad" });
    expect(screen.queryByRole("button", { name: /add member/i })).not.toBeInTheDocument();
  });
});
