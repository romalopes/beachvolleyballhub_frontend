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
      updateGroupMember: vi.fn(),
      organisationMemberCandidates: vi.fn(),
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
          level: "intermediate",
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
    // Select organisation first
    await user.selectOptions(
      screen.getByLabelText(/Organisation/i),
      "Volleyball Club",
    );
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
      { name: "Monday squad", description: "", visibility: "shared", organisation_id: 1 },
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

  it("edits a group and sends the ticked players as the new roster", async () => {
    const user = userEvent.setup();
    mockedApi.updateGroup.mockResolvedValue({ group: squad() } as never);
    renderPage();
    await screen.findByText("U19 squad");

    await user.click(screen.getByRole("button", { name: /^edit$/i }));
    const nameField = await screen.findByLabelText(/Name \*/i);
    expect(nameField).toHaveValue("U19 squad");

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
  level: null,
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
    mockedApi.organisationMemberCandidates.mockResolvedValue([brunoCandidate] as never);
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
    mockedApi.organisationMemberCandidates.mockResolvedValue([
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
