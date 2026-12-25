import { render, screen, waitFor, within, fireEvent, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, type ClaimInvitation, type Group, type Organisation } from "../api";
import { AuthContext, type AuthContextValue } from "../auth/AuthContext";
import IdentityPage from "./Identity";

vi.mock("../api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api")>();
  return {
    ...actual,
    api: {
      ...actual.api,
      playerProfileCandidates: vi.fn(),
      searchProfileCandidates: vi.fn(),
      receivedClaimInvitations: vi.fn(),
      acceptReceivedClaimInvitation: vi.fn(),
      declineReceivedClaimInvitation: vi.fn(),
      claimInvitations: vi.fn(),
      managementPlayerClaims: vi.fn(),
      managementClaimInvitations: vi.fn(),
      managementClaimables: vi.fn(),
      playerClaims: vi.fn(),
      requestPlayerClaim: vi.fn(),
      approvePlayerClaim: vi.fn(),
      rejectPlayerClaim: vi.fn(),
      redeemClaimInvitation: vi.fn(),
      people: vi.fn(),
      personConsolidationPreview: vi.fn(),
      createPlayer: vi.fn(),
      createCoach: vi.fn(),
      organisations: vi.fn(),
      groups: vi.fn(),
      joinOrganisation: vi.fn(),
      joinGroup: vi.fn(),
      leaveOrganisation: vi.fn(),
      leaveGroup: vi.fn(),
      locations: vi.fn(),
      verifyLocation: vi.fn(),
      rejectLocation: vi.fn(),
      accountDetail: vi.fn(),
    },
  };
});

const mockedApi = vi.mocked(api, true);
const user = { id: 7, name: "Alex Player", email_address: "alex@example.com", roles: ["player"], account_id: 9,
  player_profiles: [{ id: 12, display_name: "Alex Player", preferred_position: null, self_reported_level: "advanced", status: "active" as const, visibility: "shared" as const }],
  coach_profiles: [], organisation_memberships: [], group_memberships: [] };
const userWithoutProfiles = { ...user, player_profiles: [] };
const coachWithoutProfiles = { ...user, roles: ["coach"], player_profiles: [] };
const authValue = { user, loading: false, login: vi.fn(), register: vi.fn(), resetPassword: vi.fn(), logout: vi.fn(), impersonation: { active: false, realAdmin: null }, startImpersonating: vi.fn(), stopImpersonating: vi.fn() } as unknown as AuthContextValue;
const renderPage = (entry = "/identity", currentUser: AuthContextValue["user"] = user) => render(<AuthContext.Provider value={{ ...authValue, user: currentUser } as unknown as AuthContextValue}><MemoryRouter initialEntries={[entry]}><IdentityPage /></MemoryRouter></AuthContext.Provider>);
const organisation = (overrides: Partial<Organisation> = {}): Organisation => ({
  id: 14,
  name: "Confederação Brasileira de Vôlei de Areia",
  slug: "cbva",
  description: null,
  website: null,
  acronym: "CBVA",
  organisation_type: "club",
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
const group = (overrides: Partial<Group> = {}): Group => ({
  id: 21,
  name: "Advanced Players",
  slug: "advanced-players",
  description: null,
  status: "active",
  status_label: "Active",
  visibility: "shared",
  requires_approval: false,
  approval_required: false,
  can_approve_members: false,
  player_count: 8,
  organisation: { id: 14, name: "Sydney Beach Volleyball Club" },
  owner: null,
  created_by: null,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
  ...overrides,
});
function RouteState() {
  const location = useLocation();
  return <output data-testid="route-state">{JSON.stringify(location.state)}</output>;
}

beforeEach(() => {
  vi.clearAllMocks();
  mockedApi.playerProfileCandidates.mockResolvedValue([]);
  mockedApi.searchProfileCandidates.mockResolvedValue({ data: [], meta: { page: 1, per_page: 20, total: 0, total_pages: 0 } });
  mockedApi.receivedClaimInvitations.mockResolvedValue([]);
  mockedApi.claimInvitations.mockResolvedValue([]);
  mockedApi.managementPlayerClaims.mockResolvedValue({ data: [], meta: { page: 1, per_page: 20, total: 0, total_pages: 0 } });
  mockedApi.managementClaimInvitations.mockResolvedValue({ data: [], meta: { page: 1, per_page: 20, total: 0, total_pages: 0 } });
  mockedApi.managementClaimables.mockResolvedValue({ data: [], meta: { page: 1, per_page: 20, total: 0, total_pages: 0 } });
  mockedApi.playerClaims.mockResolvedValue([]);
  mockedApi.organisations.mockResolvedValue({ data: [], meta: { page: 1, per_page: 20, total: 0, total_pages: 0 } });
  mockedApi.groups.mockResolvedValue({ data: [], meta: { page: 1, per_page: 20, total: 0, total_pages: 0 } });
  mockedApi.locations.mockResolvedValue({ data: [], meta: { page: 1, per_page: 100, total: 0, total_pages: 0 } });
  // The Account context card loads the account by id and links to it.
  mockedApi.accountDetail.mockResolvedValue({
    id: 9,
    first_name: "Alex",
    last_name: "Player",
    full_name: "Alex Player",
    email: "alex@example.com",
    phone: null,
    date_of_birth: null,
    address: {},
  } as never);
});

describe("Identity", () => {
  it("shows every creator-owned location and both statuses", async () => {
    mockedApi.locations.mockResolvedValue({
      data: [{
        id: 44, name: "Archived Proposal", slug: "archived-proposal", location_type: "beach",
        formatted_address: null, locality: "Sydney", administrative_area: null, country_code: "AU",
        timezone: null, latitude: null, longitude: null, status: "archived",
        verification_status: "rejected", geocoding_status: "not_requested", coordinate_source: null,
        map_url: null,
      }],
      meta: { page: 1, per_page: 100, total: 1, total_pages: 1 },
    });

    renderPage();

    const section = (await screen.findByRole("heading", { name: "Locations you created" })).closest("section")!;
    expect(within(section).getByText("Archived Proposal")).toBeInTheDocument();
    expect(within(section).getByText("rejected")).toBeInTheDocument();
    expect(within(section).getByText("archived")).toBeInTheDocument();
    expect(within(section).queryByRole("link", { name: /Archived Proposal/ })).not.toBeInTheDocument();
  });

  it("allows curators but not coaches to moderate pending locations", async () => {
    const pending = {
      id: 45, name: "Pending Beach", slug: "pending-beach", location_type: "beach" as const,
      formatted_address: null, locality: null, administrative_area: null, country_code: null,
      timezone: null, latitude: null, longitude: null, status: "active" as const,
      verification_status: "proposed" as const, geocoding_status: "not_requested" as const,
      coordinate_source: null, map_url: null,
    };
    mockedApi.locations.mockImplementation(async (params) => ({
      data: params?.verification_status === "proposed" ? [pending] : [],
      meta: { page: 1, per_page: 100, total: 1, total_pages: 1 },
    }));
    mockedApi.verifyLocation.mockResolvedValue({ ...pending, verification_status: "verified" });

    const curator = { ...user, roles: ["curator"] };
    const { unmount } = renderPage("/identity", curator);
    await userEvent.click(await screen.findByRole("button", { name: "Verify Pending Beach" }));
    await waitFor(() => expect(screen.queryByText("Pending Beach")).not.toBeInTheDocument());
    // The verify endpoint also accepts an optional "is this a place to play?"
    // flag; with the checkbox untouched it is passed as undefined.
    expect(mockedApi.verifyLocation).toHaveBeenCalledWith(45, undefined);
    unmount();

    renderPage("/identity", { ...user, roles: ["coach"] });
    expect(await screen.findByRole("heading", { name: "Locations you created" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Locations pending verification" })).not.toBeInTheDocument();
  });
  it("keeps account and profile context distinct and explains empty suggestions", async () => {
    renderPage();
    expect(await screen.findByRole("heading", { name: "Account" })).toBeInTheDocument();
    // The account card links to the account detail by the account's name;
    // scope it to the Account section because the profile list links the same
    // name.
    const accountSection = screen
      .getByRole("heading", { name: "Account" })
      .closest("section") as HTMLElement;
    expect(within(accountSection).getByRole("link", { name: "Alex Player" })).toHaveAttribute("href", "/accounts/9");
    expect(screen.getByText("Player profiles")).toBeInTheDocument();
    expect(await screen.findByText(/no eligible profiles found/i)).toBeInTheDocument();
    expect(screen.getByText("You have no claim requests.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Profile management" })).not.toBeInTheDocument();
  });

  it("lists merged player profiles and links to the surviving profile", async () => {
    const mergedUser = {
      ...user,
      player_profiles: [
        {
          id: 12,
          display_name: "Alex Player",
          preferred_position: null,
          self_reported_level: "advanced",
          status: "archived" as const,
          visibility: "shared" as const,
          merged_into_profile_id: 21,
          merged_at: "2026-11-30T05:00:00.000Z",
        },
        {
          id: 21,
          display_name: "Alex Canonical",
          preferred_position: null,
          self_reported_level: "advanced",
          status: "active" as const,
          visibility: "shared" as const,
        },
      ],
    };

    renderPage("/identity", mergedUser);

    const section = (await screen.findByRole("heading", { name: "Merged profiles" })).closest("section")!;
    expect(within(section).getByRole("link", { name: "Alex Player" })).toHaveAttribute("href", "/players/12");
    const survivor = within(section).getByRole("link", { name: "profile #21" });
    expect(survivor).toHaveAttribute("href", "/players/21");
    expect(within(section).getByText(/merged into/i)).toBeInTheDocument();
  });

  it("says so when no profile has been merged", async () => {
    renderPage();

    const section = (await screen.findByRole("heading", { name: "Merged profiles" })).closest("section")!;
    expect(within(section).getByText("No player profiles have been merged.")).toBeInTheDocument();
  });

  it("uses the shared membership sections with self-service join controls", async () => {
    renderPage();

    expect(await screen.findByRole("button", { name: "Join Organisation" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Join Group" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Join Organisation" }));
    expect(await screen.findByRole("dialog", { name: "Join Organisation" })).toBeInTheDocument();
  });

  it("lets a player search and join an organisation even when groups are unavailable", async () => {
    const userAction = userEvent.setup();
    mockedApi.organisations.mockResolvedValue({
      data: [organisation()],
      meta: { page: 1, per_page: 20, total: 1, total_pages: 1 },
    });
    mockedApi.groups.mockRejectedValue(new Error("Forbidden"));
    mockedApi.joinOrganisation.mockResolvedValue({ membership: {} } as never);
    renderPage();

    await userAction.click(await screen.findByRole("button", { name: "Join Organisation" }));
    const dialog = await screen.findByRole("dialog", { name: "Join Organisation" });
    const search = await within(dialog).findByRole("combobox", { name: /Organisation/i });

    expect(mockedApi.organisations).toHaveBeenCalledWith("active", undefined, false, false);
    expect(mockedApi.groups).not.toHaveBeenCalled();
    expect(within(dialog).queryByRole("listbox")).not.toBeInTheDocument();

    await userAction.type(search, "cbva");
    const option = await within(dialog).findByRole("option", {
      name: /Confederação Brasileira de Vôlei de Areia/i,
    });
    await userAction.click(option);

    const submit = within(dialog).getByRole("button", { name: "Request Membership" });
    expect(submit).toBeEnabled();
    await userAction.click(submit);

    await waitFor(() => expect(mockedApi.joinOrganisation).toHaveBeenCalledWith(14));
  });

  it("lets a player join a group from one of their organisations", async () => {
    const userAction = userEvent.setup();
    mockedApi.groups.mockResolvedValue({
      data: [group()],
      meta: { page: 1, per_page: 20, total: 1, total_pages: 1 },
    });
    mockedApi.joinGroup.mockResolvedValue({ membership: {} } as never);
    renderPage();

    await userAction.click(await screen.findByRole("button", { name: "Join Group" }));
    const dialog = await screen.findByRole("dialog", { name: "Join Group" });

    expect(mockedApi.groups).toHaveBeenCalledWith({ status: "active", joinable: true });
    const search = within(dialog).getByRole("textbox", { name: "Search group" });
    await userAction.type(search, "advanced");
    const option = await within(dialog).findByRole("option", {
      name: "Advanced Players (8) — Sydney Beach Volleyball Club",
    });
    await userAction.click(option);

    const submit = within(dialog).getByRole("button", { name: "Request Membership" });
    expect(submit).toBeEnabled();
    await userAction.click(submit);

    await waitFor(() => expect(mockedApi.joinGroup).toHaveBeenCalledWith(21));
  });

  it("keeps organisation suggestions collapsed until the search field is used", async () => {
    const userAction = userEvent.setup();
    mockedApi.organisations.mockResolvedValue({
      data: [organisation()],
      meta: { page: 1, per_page: 20, total: 1, total_pages: 1 },
    });
    renderPage("/identity", { ...user, roles: ["coach"] });

    await userAction.click(await screen.findByRole("button", { name: "Join Organisation" }));
    const dialog = await screen.findByRole("dialog", { name: "Join Organisation" });
    const search = await within(dialog).findByRole("combobox", { name: /Organisation/i });

    expect(within(dialog).queryByRole("listbox")).not.toBeInTheDocument();
    await userAction.click(search);
    expect(await within(dialog).findByRole("option", { name: /CBVA/i })).toBeInTheDocument();
  });

  it("shows an organisation load error instead of reporting an empty catalogue", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    mockedApi.organisations.mockRejectedValue(new Error("API Error: 500"));
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: "Join Organisation" }));
    const dialog = await screen.findByRole("dialog", { name: "Join Organisation" });

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Could not load organisations. Please try again.",
    );
    expect(within(dialog).queryByText("No organisations available")).not.toBeInTheDocument();
  });

  it("shows the management dashboard to a coach account", async () => {
    renderPage("/identity", { ...user, roles: ["coach"] });
    expect(await screen.findByRole("heading", { name: "Profile management" })).toBeInTheDocument();
    expect(await screen.findByRole("tab", { name: "Claims" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Invitations" })).toBeInTheDocument();
  });

  it("explains that an account without a linked profile needs a profile invitation", async () => {
    const unlinkedAccount = { ...user, account_id: null };
    renderPage("/identity", unlinkedAccount);

    expect(await screen.findByRole("heading", { name: "Claim profiles" })).toBeInTheDocument();
    expect(await screen.findByRole("note")).toHaveTextContent(/ask a coach or administrator to create an invite link/i);
    expect(screen.queryByRole("tab", { name: "Players" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Coaches" })).not.toBeInTheDocument();
  });

  it("presents matches as suggestions and lets a user request selected claims", async () => {
    mockedApi.searchProfileCandidates.mockResolvedValue({ data: [{ id: 31, player_profile_id: 31, claimable_type: "PlayerProfile", claimable_id: 31, display_name: "Alex Player", match_type: "exact_name", result_type: "candidate" }], meta: { page: 1, per_page: 20, total: 1, total_pages: 1 } });
    mockedApi.requestPlayerClaim.mockResolvedValue({ id: 3, player_profile_id: 31, person_id: 4, status: "pending", created_at: "2026-01-01", reviewed_at: null });
    renderPage();
    const checkbox = await screen.findByRole("checkbox");
    expect(screen.getByText(/Suggested match/)).toBeInTheDocument();
    await userEvent.click(checkbox);
    await userEvent.click(screen.getByRole("button", { name: "Review selected claims (1)" }));
    expect(screen.getByText(/must approve each request/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Submit claim request" }));
    await waitFor(() => expect(mockedApi.requestPlayerClaim).toHaveBeenCalledWith(31));
    expect(await screen.findByText(/still need review/)).toBeInTheDocument();
  });

  it("searches eligible profiles and paginates the results", async () => {
    mockedApi.searchProfileCandidates.mockResolvedValue({ data: [], meta: { page: 1, per_page: 20, total: 41, total_pages: 3 } });
    renderPage();
    const search = await screen.findByLabelText("Search profiles by name");
    await userEvent.type(search, "Taylor");
    await userEvent.click(screen.getAllByRole("button", { name: "Search" })[0]);
    await waitFor(() => expect(mockedApi.searchProfileCandidates).toHaveBeenLastCalledWith(expect.objectContaining({ q: "Taylor", type: "PlayerProfile", page: 1 })));
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(mockedApi.searchProfileCandidates).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })));
  });

  it("lets the verified recipient accept or decline invitations and keeps their outcomes in history", async () => {
    const received = { ...invitation, invitee_email: "alex@example.com", status: "active" as const };
    mockedApi.receivedClaimInvitations.mockResolvedValue([received]);
    mockedApi.acceptReceivedClaimInvitation.mockResolvedValue({ outcome: "linked", invitation: { ...received, status: "used" }, person: { id: 4 } } as never);
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Accept" }));
    await waitFor(() => expect(mockedApi.acceptReceivedClaimInvitation).toHaveBeenCalledWith(received.id));
    expect(await screen.findByText(/profile is now linked/i)).toBeInTheDocument();
  });

  it("shows player profile names in claims, received invitations, and history", async () => {
    mockedApi.playerClaims.mockResolvedValue([
      {
        id: 6,
        player_profile_id: 58,
        claimable_type: "PlayerProfile",
        claimable_id: 58,
        claimant_account_id: 9,
        status: "approved",
        created_at: "2026-10-07T08:56:23.921Z",
        reviewed_at: "2026-10-07T08:57:56.326Z",
        claimable_name: "Player 1",
      },
    ]);
    mockedApi.receivedClaimInvitations.mockResolvedValue([
      {
        ...invitation,
        id: 9,
        claimable_id: 41,
        player_profile_id: 41,
        status: "active",
        claimable_name: "P1",
      },
    ]);

    renderPage();

    const claimLinks = await screen.findAllByRole("link", { name: "Player 1 #58" });
    expect(claimLinks).toHaveLength(2);
    expect(claimLinks[0]).toHaveAttribute("href", "/players/58");
    expect(screen.getByRole("link", { name: "P1 #41" })).toHaveAttribute("href", "/players/41");
  });

  it("lets a verified recipient decline an invitation", async () => {
    mockedApi.receivedClaimInvitations.mockResolvedValue([{ ...invitation, invitee_email: "alex@example.com", status: "active" }]);
    mockedApi.declineReceivedClaimInvitation.mockResolvedValue({ ...invitation, status: "declined" });
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Decline" }));
    await waitFor(() => expect(mockedApi.declineReceivedClaimInvitation).toHaveBeenCalledWith(invitation.id));
    expect(await screen.findByText("Invitation declined.")).toBeInTheDocument();
  });

  it("requires a verification method before a reviewer can approve a claim", async () => {
    const admin = { ...user, roles: ["admin"] };
    mockedApi.managementPlayerClaims.mockResolvedValue({ data: [{ id: 18, player_profile_id: 31, claimable_type: "PlayerProfile", claimable_id: 31, claimant_account_id: 20, person_id: 10, status: "pending", created_at: "2026-01-01", reviewed_at: null, can_review: true }], meta: { page: 1, per_page: 20, total: 1, total_pages: 1 } });
    mockedApi.approvePlayerClaim.mockResolvedValue({ id: 18, player_profile_id: 31, person_id: 10, status: "approved", created_at: "2026-01-01", reviewed_at: "2026-01-02" });
    renderPage("/identity", admin);

    const approve = await screen.findByRole("button", { name: "Approve" });
    expect(approve).toBeDisabled();
    await userEvent.selectOptions(screen.getByLabelText("Verification method for claim 18"), "government_id");
    expect(approve).toBeEnabled();
    await userEvent.click(approve);
    await waitFor(() => expect(mockedApi.approvePlayerClaim).toHaveBeenCalledWith(18, "government_id"));
  });

  const invitation: ClaimInvitation = {
    id: 3,
    claimable_type: "PlayerProfile",
    claimable_id: 21,
    player_profile_id: 21,
    person_id: null,
    invitee_email: null,
    emailed_at: null,
    auto_approvable: false,
    status: "used",
    expires_at: "2026-01-08",
    used_at: "2026-01-01",
    revoked_at: null,
    created_at: "2026-01-01",
  };
  it("redeems a signed-in invitation and clears its token from the URL", async () => {
    mockedApi.redeemClaimInvitation.mockResolvedValue({
      outcome: "linked",
      invitation,
      person: { id: 4, first_name: "Alex", last_name: "Player", full_name: "Alex Player", email: null, phone: null, date_of_birth: null, creation_source: "signup", account_status: "connected", player_profile_id: 21, coach_profile_id: null },
    });
    renderPage("/identity#claim_token=one-time-secret");
    expect(await screen.findByLabelText("Invitation token")).toHaveValue("one-time-secret");
    await userEvent.click(screen.getByRole("button", { name: "Redeem invitation" }));
    await waitFor(() => expect(mockedApi.redeemClaimInvitation).toHaveBeenCalledWith("one-time-secret"));
    expect(await screen.findByText(/now linked to your account/i)).toBeInTheDocument();
  });

  it("confirms immediately when the club emailed the invitation", async () => {
    mockedApi.redeemClaimInvitation.mockResolvedValue({
      outcome: "linked",
      invitation: { ...invitation, emailed_at: "2026-01-01", auto_approvable: true },
      person: { id: 4, first_name: "Alex", last_name: "Player", full_name: "Alex Player", email: "alex@example.com", phone: null, date_of_birth: null, creation_source: "signup", account_status: "connected", player_profile_id: 21, coach_profile_id: null },
    });
    renderPage("/identity#claim_token=emailed-secret");
    await screen.findByLabelText("Invitation token");
    await userEvent.click(screen.getByRole("button", { name: "Redeem invitation" }));
    expect(await screen.findByText(/now linked to your account/i)).toBeInTheDocument();
  });

  it("preserves an invitation link through the sign-in route", async () => {
    renderPage("/identity#claim_token=keep-me", null as never);
    expect(await screen.findByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
    expect(screen.getByText(/sign in or create an account to redeem this invitation/i)).toBeInTheDocument();
  });

  it("passes an invitation link through the sign-in action for new registrants", async () => {
    render(<AuthContext.Provider value={{ ...authValue, user: null } as unknown as AuthContextValue}>
      <MemoryRouter initialEntries={["/identity#claim_token=preserve-this"]}>
        <Routes>
          <Route path="/identity" element={<IdentityPage />} />
          <Route path="/login" element={<RouteState />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>);
    await userEvent.click(await screen.findByRole("link", { name: "Sign in" }));
    expect(screen.getByTestId("route-state")).toHaveTextContent("/identity#claim_token=preserve-this");
  });

  it("continues to accept a legacy query-token invitation", async () => {
    mockedApi.redeemClaimInvitation.mockResolvedValue({
      outcome: "linked",
      invitation,
      person: { id: 4, first_name: "Alex", last_name: "Player", full_name: "Alex Player", email: null, phone: null, date_of_birth: null, creation_source: "signup", account_status: "connected", player_profile_id: 21, coach_profile_id: null },
    });
    renderPage("/identity?claim_token=legacy-token");
    expect(await screen.findByLabelText("Invitation token")).toHaveValue("legacy-token");
  });

  it("shows load errors and no longer exposes Person consolidation", async () => {
    mockedApi.playerClaims.mockRejectedValueOnce(new Error("Claims unavailable"));
    const admin = { ...user, roles: ["admin"] };
    const { unmount } = renderPage("/identity", admin);
    expect(await screen.findByRole("alert")).toHaveTextContent("Claims unavailable");
    unmount();

    mockedApi.playerClaims.mockResolvedValue([]);
    renderPage("/identity", admin);
    expect(await screen.findByText("Identity")).toBeInTheDocument();
    expect(screen.queryByText("Person consolidation")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Find people")).not.toBeInTheDocument();
  });

  describe("Create Player Profile", () => {
    beforeEach(() => {
      mockedApi.createPlayer.mockReset();
      mockedApi.playerClaims.mockResolvedValue([]);
    });

    it("shows create player button when no profiles exist", async () => {
      renderPage("/identity", userWithoutProfiles);
      expect(await screen.findByText("No player profiles are linked to this account.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Create Player Profile" })).toBeInTheDocument();
    });

    it("opens modal when create player button is clicked", async () => {
      renderPage("/identity", userWithoutProfiles);
      await screen.findByRole("button", { name: "Create Player Profile" });
      await userEvent.click(screen.getByRole("button", { name: "Create Player Profile" }));
      expect(await screen.findByRole("dialog", { name: "Create Player Profile" })).toBeInTheDocument();
      expect(screen.getByLabelText("Display name *")).toBeInTheDocument();
      // Signed in: the email is taken from the account, so the field is hidden.
      expect(screen.queryByLabelText("Email")).not.toBeInTheDocument();
      expect(screen.getByLabelText("Preferred position")).toBeInTheDocument();
      expect(screen.getByLabelText("Preferred function")).toBeInTheDocument();
      expect(screen.getByLabelText("Self-reported level")).toBeInTheDocument();
    });

    it("closes modal when cancel is clicked", async () => {
      renderPage("/identity", userWithoutProfiles);
      await screen.findByRole("button", { name: "Create Player Profile" });
      await userEvent.click(screen.getByRole("button", { name: "Create Player Profile" }));
      await screen.findByRole("dialog", { name: "Create Player Profile" });
      await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
      expect(screen.queryByRole("dialog", { name: "Create Player Profile" })).not.toBeInTheDocument();
    });

    it("closes modal when overlay is clicked", async () => {
      renderPage("/identity", userWithoutProfiles);
      await screen.findByRole("button", { name: "Create Player Profile" });
      await userEvent.click(screen.getByRole("button", { name: "Create Player Profile" }));
      await screen.findByRole("dialog", { name: "Create Player Profile" });
      // Click the modal overlay (outside the modal content)
      const overlay = document.querySelector(".modal-overlay");
      if (overlay) await userEvent.click(overlay);
      expect(screen.queryByRole("dialog", { name: "Create Player Profile" })).not.toBeInTheDocument();
    });

    it("shows validation error when display name is empty", async () => {
      renderPage("/identity", userWithoutProfiles);
      await screen.findByRole("button", { name: "Create Player Profile" });
      await userEvent.click(screen.getByRole("button", { name: "Create Player Profile" }));
      const dialog = await screen.findByRole("dialog", { name: "Create Player Profile" });
      const form = dialog.querySelector("form");
      // Click the submit button in the modal
      await userEvent.click(within(dialog).getByRole("button", { name: "Create Player Profile" }));
      // Also fire submit event on form to ensure handler is called
      if (form) {
        await act(async () => {
          fireEvent.submit(form);
        });
      }
      // Check what's in the dialog
      await waitFor(() => {});
      // Wait for the validation error to appear in the modal - use getByText since role="alert" name matching might not work
      expect(await screen.findByText("Display name is required")).toBeInTheDocument();
    });

    it("creates player profile successfully and shows notice", async () => {
      const newProfile = { id: 99, person_id: null, display_name: "New Player", email: null, preferred_position: "setter", self_reported_level: "beginner", status: "active" as const, visibility: "shared" as const, created_by: null, created_at: "2026-10-08T00:00:00.000Z", updated_at: "2026-10-08T00:00:00.000Z", person: null, possible_duplicates: [] };
      mockedApi.createPlayer.mockResolvedValue(newProfile);
      mockedApi.playerClaims.mockResolvedValue([]);
      mockedApi.receivedClaimInvitations.mockResolvedValue([]);

      renderPage("/identity", userWithoutProfiles);
      await screen.findByRole("button", { name: "Create Player Profile" });
      await userEvent.click(screen.getByRole("button", { name: "Create Player Profile" }));
      const dialog = await screen.findByRole("dialog", { name: "Create Player Profile" });

      await userEvent.type(screen.getByLabelText("Display name *"), "New Player");
      await userEvent.selectOptions(screen.getByLabelText("Preferred position"), "left");
      await userEvent.selectOptions(screen.getByLabelText("Self-reported level"), "B");
      // Click the submit button in the modal (type="submit")
      await userEvent.click(within(dialog).getByRole("button", { name: "Create Player Profile" }));

      await waitFor(() => expect(mockedApi.createPlayer).toHaveBeenCalledWith({
        player_profile: {
          display_name: "New Player",
          email: "alex@example.com",
          preferred_position: "left",
          preferred_function: null,
          self_reported_level: "B",
          link_to_account: true,
        },
      }));

      // Wait for the modal to close
      expect(await screen.queryByRole("dialog", { name: "Create Player Profile" })).not.toBeInTheDocument();
      
      // Wait for loading to complete after reload
      await screen.findByRole("heading", { name: "Identity" });
      
      // Check for the notice
      expect(await screen.findByText("Player profile created successfully!")).toBeInTheDocument();
    });

    it("shows error when API call fails", async () => {
      mockedApi.createPlayer.mockRejectedValue(new Error("API error"));

      renderPage("/identity", userWithoutProfiles);
      await screen.findByRole("button", { name: "Create Player Profile" });
      await userEvent.click(screen.getByRole("button", { name: "Create Player Profile" }));
      const dialog = await screen.findByRole("dialog", { name: "Create Player Profile" });

      await userEvent.type(screen.getByLabelText("Display name *"), "New Player");
      // Click the submit button in the modal
      await userEvent.click(within(dialog).getByRole("button", { name: "Create Player Profile" }));

      expect(await screen.findByText("API error")).toBeInTheDocument();
      expect(screen.getByRole("dialog", { name: "Create Player Profile" })).toBeInTheDocument();
    });

    it("hides the create player button from a coach-only user", async () => {
      renderPage("/identity", coachWithoutProfiles);
      expect(screen.queryByRole("button", { name: "Create Player Profile" })).not.toBeInTheDocument();
    });
  });

  describe("Create Coach Profile", () => {
    beforeEach(() => {
      mockedApi.createCoach.mockReset();
      mockedApi.playerClaims.mockResolvedValue([]);
      mockedApi.receivedClaimInvitations.mockResolvedValue([]);
    });

    it("opens modal when create coach button is clicked", async () => {
      renderPage("/identity", coachWithoutProfiles);
      await screen.findByRole("button", { name: "Create Coach Profile" });
      await userEvent.click(screen.getByRole("button", { name: "Create Coach Profile" }));
      expect(await screen.findByRole("dialog", { name: "Create Coach Profile" })).toBeInTheDocument();
      expect(screen.getByLabelText("Display name *")).toBeInTheDocument();
      // Signed in: the email is taken from the account, so the field is hidden.
      expect(screen.queryByLabelText("Email")).not.toBeInTheDocument();
      expect(screen.getByLabelText("Coaching level")).toBeInTheDocument();
      expect(screen.getByLabelText("Qualifications")).toBeInTheDocument();
    });

    it("creates coach profile successfully using the account email", async () => {
      mockedApi.createCoach.mockResolvedValue({
        id: 100,
        display_name: "New Coach",
        email: "alex@example.com",
        coaching_level: null,
        qualifications: null,
        status: "active",
        visibility: "shared",
        created_at: "2026-10-08T00:00:00.000Z",
        updated_at: "2026-10-08T00:00:00.000Z",
      } as never);

      renderPage("/identity", coachWithoutProfiles);
      await screen.findByRole("button", { name: "Create Coach Profile" });
      await userEvent.click(screen.getByRole("button", { name: "Create Coach Profile" }));
      const dialog = await screen.findByRole("dialog", { name: "Create Coach Profile" });

      await userEvent.type(screen.getByLabelText("Display name *"), "New Coach");
      // Click the submit button in the modal (type="submit")
      await userEvent.click(within(dialog).getByRole("button", { name: "Create Coach Profile" }));

      await waitFor(() => expect(mockedApi.createCoach).toHaveBeenCalledWith({
        coach_profile: {
          display_name: "New Coach",
          email: "alex@example.com",
          coaching_level: null,
          qualifications: null,
          link_to_account: true,
        },
      }));

      // Wait for the modal to close
      expect(await screen.queryByRole("dialog", { name: "Create Coach Profile" })).not.toBeInTheDocument();

      // Wait for loading to complete after reload
      await screen.findByRole("heading", { name: "Identity" });

      // Check for the notice
      expect(await screen.findByText("Coach profile created successfully!")).toBeInTheDocument();
    });

    it("hides the create coach button from a player-only user", async () => {
      renderPage("/identity", userWithoutProfiles);
      expect(screen.queryByRole("button", { name: "Create Coach Profile" })).not.toBeInTheDocument();
    });
  });
});
