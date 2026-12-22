import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth/AuthProvider";
import { api, type Player, type TrainingSessionParticipant } from "../api";
import PlayerDetail from "./PlayerDetail";

vi.mock("../api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api")>();
  return {
    ...actual,
    api: {
      me: vi.fn(),
      player: vi.fn(),
      updatePlayer: vi.fn(),
      coaches: vi.fn(),
      playerCoaches: vi.fn(),
      skills: vi.fn().mockResolvedValue([]),
      claimInvitations: vi.fn().mockResolvedValue([]),
      createClaimInvitation: vi.fn(),
      revokeClaimInvitation: vi.fn(),
      organisations: vi.fn(),
      groups: vi.fn(),
      joinOrganisation: vi.fn(),
      joinGroup: vi.fn(),
      leaveOrganisation: vi.fn(),
      leaveGroup: vi.fn(),
      addProfileToOrganisation: vi.fn(),
      addProfileToGroup: vi.fn(),
      removeProfileFromOrganisation: vi.fn(),
      removeProfileFromGroup: vi.fn(),
    },
  };
});

const mockedApi = vi.mocked(api, true);
const coachUser = {
  id: 2,
  name: "Coach",
  email_address: "coach@x.com",
  roles: ["coach"],
};
const playerUser = {
  id: 1,
  name: "Player",
  email_address: "player@x.com",
  roles: ["player"],
  person_id: 5,
};
const adminUser = {
  id: 3,
  name: "Admin",
  email_address: "admin@x.com",
  roles: ["admin"],
  person_id: 6,
};


/** A profile with no Person can receive a claim invitation. */
const unlinkedPlayer = (overrides: Partial<Player> = {}): Player =>
  player({
    person_id: null,
    display_name: "Pedro Santos",
    person: undefined as never,
    ...overrides,
  });

const invitation = (overrides = {}) => ({
  id: 5,
  claimable_type: "PlayerProfile" as const,
  claimable_id: 12,
  player_profile_id: 12,
  person_id: null,
  invitee_email: null,
  emailed_at: null,
  auto_approvable: false,
  status: "active" as const,
  expires_at: "2026-10-20T00:00:00.000Z",
  used_at: null,
  revoked_at: null,
  created_at: "2026-10-13T00:00:00.000Z",
  ...overrides,
});

const participant: TrainingSessionParticipant = {
  id: 5,
  player_profile_id: 12,
  status: "attended",
  notes: null,
};

const player = (overrides: Partial<Player> = {}): Player => ({
  id: 12,
  person_id: 120,
  preferred_position: "setter",
  self_reported_level: "beginner",
  status: "active",
  visibility: "shared",
  created_by: { id: 2, name: "Coach" },
  created_at: "2026-09-01T00:00:00.000Z",
  updated_at: "2026-09-01T00:00:00.000Z",
  full_name: "Pedro Santos",
  account_status: "profile_only",
  training_session_count: 1,
  person: {
    id: 120,
    first_name: "Pedro",
    last_name: "Santos",
    email: "pedro@example.com",
    phone: "+61400000001",
    date_of_birth: "1995-04-12",
    creation_source: "coach_created",
  },
  training_session_participants: [
    {
      ...participant,
      created_at: "2026-09-02T00:00:00.000Z",
      training_session: {
        id: 7,
        title: "Serve Reception Training",
        starts_at: "2026-09-21T09:00:00.000Z",
        ends_at: "2026-09-21T11:00:00.000Z",
        location: "Coogee Beach",
        status: "scheduled",
        visibility: "shared",
      },
    },
  ],
  ...overrides,
});

const renderDetail = () =>
  render(
    <MemoryRouter initialEntries={["/players/12"]}>
      <AuthProvider>
        <Routes>
          <Route path="/players/:id" element={<PlayerDetail />} />
          <Route path="/players/:id/edit" element={<div>Edit player page</div>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  mockedApi.me.mockResolvedValue(coachUser);
  mockedApi.player.mockResolvedValue(player());
  mockedApi.coaches.mockResolvedValue({ data: [], meta: { page: 1, per_page: 100, total: 0, total_pages: 1 } });
  mockedApi.playerCoaches.mockResolvedValue([]);
  mockedApi.claimInvitations.mockResolvedValue([]);
  mockedApi.organisations.mockResolvedValue({ data: [], meta: { page: 1, per_page: 20, total: 0, total_pages: 0 } });
  mockedApi.groups.mockResolvedValue({ data: [], meta: { page: 1, per_page: 20, total: 0, total_pages: 0 } });
});

afterEach(() => vi.clearAllMocks());

describe("PlayerDetail", () => {
  it("shows self-service membership controls only on the signed-in account's profile", async () => {
    mockedApi.me.mockResolvedValue({ ...playerUser, account_id: 9 });
    mockedApi.player.mockResolvedValue(player({
      account_status: "connected",
      account: { id: 9, full_name: "Player" },
    }));
    renderDetail();

    expect(await screen.findByRole("button", { name: "Join Organisation" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Join Group" })).toBeInTheDocument();
  });

  it("links a merged profile to its surviving profile", async () => {
    mockedApi.player.mockResolvedValue(
      player({
        status: "archived",
        merged_into_profile_id: 99,
        merged_at: "2026-11-30T05:00:00.000Z",
      }),
    );
    renderDetail();

    expect(await screen.findByRole("heading", { name: "Merged profile" })).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /player profile #99/i }),
    ).toHaveAttribute("href", "/players/99");
  });

  it("omits the merged card for a standalone profile", async () => {
    renderDetail();

    await screen.findByRole("heading", { name: "Pedro Santos" });
    expect(
      screen.queryByRole("heading", { name: "Merged profile" }),
    ).not.toBeInTheDocument();
  });

  it("does not show self-service membership controls for another account's profile", async () => {
    mockedApi.me.mockResolvedValue({ ...playerUser, account_id: 9 });
    mockedApi.player.mockResolvedValue(player({
      account_status: "connected",
      account: { id: 10, full_name: "Other player" },
      created_by: { id: 99, name: "Other creator" },
    }));
    renderDetail();

    await screen.findByRole("heading", { name: "Pedro Santos" });
    expect(screen.queryByRole("button", { name: "Join Organisation" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Join Group" })).not.toBeInTheDocument();
  });

  it("shows membership controls to the coach who created an unlinked player profile", async () => {
    mockedApi.me.mockResolvedValue(coachUser);
    mockedApi.player.mockResolvedValue(player({ account_status: "profile_only" }));
    renderDetail();

    expect(await screen.findByRole("button", { name: "Join Organisation" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Join Group" })).toBeInTheDocument();
  });

  describe("claim invitations", () => {
    it("offers the owner a claim invitation for an unlinked profile and reveals the link", async () => {
      mockedApi.me.mockResolvedValue({ ...coachUser });
      mockedApi.player.mockResolvedValue(unlinkedPlayer());
      mockedApi.createClaimInvitation.mockResolvedValue({
        invitation: invitation(),
        token: "one-time-secret",
        email_delivered: false,
      });
      renderDetail();

      await userEvent.click(
        await screen.findByRole("button", { name: "Create new invite link" }),
      );

      // The panel passes the subject kind and the optional address.
      expect(mockedApi.createClaimInvitation).toHaveBeenCalledWith(
        "PlayerProfile",
        12,
        undefined,
      );
      const field = await screen.findByLabelText("Claim invitation link");
      expect(field).toHaveValue(
        `${window.location.origin}/identity#claim_token=one-time-secret`,
      );
    });

    it("offers a profile invitation without exposing Person data", async () => {
      renderDetail();
      await screen.findByRole("heading", { name: "Pedro Santos" });

      expect(screen.getByRole("heading", { name: "Player Details" })).toBeInTheDocument();
      // Person data lives in Player Details now; it must never reach the
      // invitation panel (the page passes inviteeEmail={null}).
      const invitation = document.querySelector(".identity-invitation");
      expect(invitation).toBeInTheDocument();
      expect(invitation).not.toHaveTextContent("pedro@example.com");
      expect(
        await screen.findByRole("button", { name: "Create new invite link" }),
      ).toBeInTheDocument();
    });

    it("tells a coach who did not record the profile why they cannot invite", async () => {
      mockedApi.me.mockResolvedValue({ ...coachUser });
      mockedApi.player.mockResolvedValue(
        unlinkedPlayer({ created_by: { id: 99, name: "Other Coach" } }),
      );
      renderDetail();
      await screen.findByRole("heading", { name: "Pedro Santos" });

      expect(
        await screen.findByText(/only an administrator or the coach who recorded/i),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Create new invite link" }),
      ).not.toBeInTheDocument();
    });

    it("lets a profile owner invite even without a linked Person", async () => {
      mockedApi.me.mockResolvedValue({ ...coachUser });
      mockedApi.player.mockResolvedValue(unlinkedPlayer());
      renderDetail();
      await screen.findByRole("heading", { name: "Pedro Santos" });

      expect(
        await screen.findByRole("button", { name: "Create new invite link" }),
      ).toBeInTheDocument();
    });

    it("lets an admin invite even though they did not record the profile", async () => {
      mockedApi.me.mockResolvedValue(adminUser);
      mockedApi.player.mockResolvedValue(
        unlinkedPlayer({ created_by: { id: 2, name: "Coach" } }),
      );
      renderDetail();

      expect(
        await screen.findByRole("button", { name: "Create new invite link" }),
      ).toBeInTheDocument();
    });

    it("restores invitation state on reload instead of losing it with the token", async () => {
      mockedApi.me.mockResolvedValue({ ...coachUser });
      mockedApi.player.mockResolvedValue(unlinkedPlayer());
      mockedApi.claimInvitations.mockResolvedValue([invitation()]);
      renderDetail();
      await screen.findByRole("heading", { name: "Pedro Santos" });

      // This is the regression that made the feature unusable: the raw token is
      // shown once, so the list is the only durable answer to "is one live?".
      expect(await screen.findByText(/expires/i)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Revoke" })).toBeInTheDocument();
    });

    it("revokes an active invitation through the API", async () => {
      mockedApi.me.mockResolvedValue({ ...coachUser });
      mockedApi.player.mockResolvedValue(unlinkedPlayer());
      mockedApi.claimInvitations.mockResolvedValue([invitation()]);
      mockedApi.revokeClaimInvitation.mockResolvedValue(
        invitation({ status: "revoked" }),
      );
      renderDetail();
      await screen.findByRole("heading", { name: "Pedro Santos" });

      await userEvent.click(await screen.findByRole("button", { name: "Revoke" }));

      expect(mockedApi.revokeClaimInvitation).toHaveBeenCalledWith(5);
    });

    it("surfaces a failed invitation instead of failing silently", async () => {
      mockedApi.me.mockResolvedValue({ ...coachUser });
      mockedApi.player.mockResolvedValue(unlinkedPlayer());
      mockedApi.createClaimInvitation.mockRejectedValue(
        new Error("Profile cannot be claimed"),
      );
      renderDetail();

      await userEvent.click(
        await screen.findByRole("button", { name: "Create new invite link" }),
      );

      expect(
        await screen.findByRole("alert"),
      ).toHaveTextContent(/profile cannot be claimed/i);
    });
  });
  it("shows player details, account-link status and training history", async () => {
    renderDetail();

    expect(await screen.findByRole("heading", { name: "Pedro Santos" })).toBeInTheDocument();
    expect(screen.getByText("Profile only")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Player Details" })).toBeInTheDocument();
    // Basic information is shown in the Player Details section (the
    // invitation panel itself still receives no email address).
    expect(screen.getByText("+61400000001")).toBeInTheDocument();
    expect(screen.getByText("pedro@example.com")).toBeInTheDocument();
    expect(screen.getByText("Serve Reception Training")).toBeInTheDocument();
    expect(screen.getByText("Attended")).toBeInTheDocument();
  });

  it("renders linked account memberships through the shared membership sections", async () => {
    mockedApi.player.mockResolvedValue(player({
      created_by: { id: 99, name: "Other creator" },
      organisation_memberships: [{
        id: 1,
        account_id: 9,
        organisation_id: 4,
        person_id: 0,
        person_name: null,
        role: "member",
        role_label: "Member",
        status: "active",
        status_label: "Active",
        joined_at: "2026-09-01T00:00:00.000Z",
        left_at: null,
        manages: false,
        created_at: "2026-09-01T00:00:00.000Z",
        updated_at: "2026-09-01T00:00:00.000Z",
        organisation: { id: 4, name: "Sydney Beach Volleyball Club" },
      }],
      group_memberships: [{
        id: 2,
        account_id: 9,
        group_id: 8,
        role: "member",
        status: "active",
        joined_at: "2026-09-01T00:00:00.000Z",
        left_at: null,
        group: {
          id: 8,
          name: "U19 squad",
          slug: "u19-squad",
          status: "active",
          organisation: { id: 4, name: "Sydney Beach Volleyball Club", slug: "sydney-beach-volleyball-club" },
        },
      }],
    }));
    renderDetail();

    expect((await screen.findAllByRole("link", { name: "Sydney Beach Volleyball Club" }))[0]).toHaveAttribute("href", "/organisations/4");
    expect(screen.getByRole("link", { name: "U19 squad" })).toHaveAttribute("href", "/groups/sydney-beach-volleyball-club--u19-squad");
  });

  it("renders unclaimed-profile memberships without self-service controls", async () => {
    mockedApi.player.mockResolvedValue(player({
      account: null,
      created_by: { id: 99, name: "Other creator" },
      organisation_memberships: [{
        id: 1,
        account_id: null,
        memberable_type: "PlayerProfile",
        memberable_id: 12,
        organisation_id: 4,
        person_id: 0,
        person_name: "Pedro Santos",
        role: "member",
        role_label: "Member",
        status: "active",
        status_label: "Active",
        joined_at: "2026-09-01T00:00:00.000Z",
        left_at: null,
        manages: false,
        created_at: "2026-09-01T00:00:00.000Z",
        updated_at: "2026-09-01T00:00:00.000Z",
        organisation: { id: 4, name: "Sydney Beach Volleyball Club" },
      }],
      group_memberships: [{
        id: 2,
        account_id: null,
        memberable_type: "PlayerProfile",
        memberable_id: 12,
        group_id: 8,
        role: "member",
        status: "active",
        joined_at: "2026-09-01T00:00:00.000Z",
        left_at: null,
        group: { id: 8, name: "U19 squad", slug: "u19-squad", status: "active", organisation: null },
      }],
    }));
    renderDetail();

    expect((await screen.findAllByRole("link", { name: "Sydney Beach Volleyball Club" }))[0]).toHaveAttribute("href", "/organisations/4");
    // The group fixture carries no organisation, so the slug link has no org prefix.
    expect(screen.getByRole("link", { name: "U19 squad" })).toHaveAttribute("href", "/groups/--u19-squad");
    expect(screen.queryByRole("button", { name: "Join Organisation" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Join Group" })).not.toBeInTheDocument();
  });

  it("offers Edit to a coach", async () => {
    renderDetail();

    expect(await screen.findByRole("button", { name: "Edit" })).toBeInTheDocument();
  });

  it("hides Edit from a player", async () => {
    mockedApi.me.mockResolvedValue(playerUser);
    renderDetail();
    await screen.findByRole("heading", { name: "Pedro Santos" });

    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
  });

  it("reports a missing player", async () => {
    mockedApi.player.mockRejectedValue(new Error("API Error: 404"));
    renderDetail();

    expect(await screen.findByText("Player not found")).toBeInTheDocument();
  });

  it("archives a player after confirming and keeps the history visible", async () => {
    mockedApi.updatePlayer.mockResolvedValue({
      ...player({ status: "archived" }),
      possible_duplicates: [],
    });
    renderDetail();
    await screen.findByRole("heading", { name: "Pedro Santos" });

    await userEvent.click(screen.getByRole("button", { name: "Archive" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent(/training history is kept/);

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Archive" }),
    );

    expect(mockedApi.updatePlayer).toHaveBeenCalledWith(12, {
      player_profile: { status: "archived" },
    });
    expect(await screen.findByText("Archived")).toBeInTheDocument();
    // Archiving never removes history.
    expect(screen.getByText("Serve Reception Training")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Restore" })).toBeInTheDocument();
  });

  it("restores an archived player", async () => {
    mockedApi.player.mockResolvedValue(player({ status: "archived" }));
    mockedApi.updatePlayer.mockResolvedValue({
      ...player({ status: "active" }),
      possible_duplicates: [],
    });
    renderDetail();
    await screen.findByText("Archived");

    await userEvent.click(screen.getByRole("button", { name: "Restore" }));

    expect(mockedApi.updatePlayer).toHaveBeenCalledWith(12, {
      player_profile: { status: "active" },
    });
    expect(
      await screen.findByRole("button", { name: "Archive" }),
    ).toBeInTheDocument();
  });

  it("marks a private player with a Private tag", async () => {
    mockedApi.player.mockResolvedValue(player({ visibility: "private" }));
    renderDetail();

    await screen.findByRole("heading", { name: "Pedro Santos" });
    expect(screen.getByText("Private")).toBeInTheDocument();
  });

  it("shows no Private tag for a shared player", async () => {
    renderDetail();

    await screen.findByRole("heading", { name: "Pedro Santos" });
    expect(screen.queryByText("Private")).not.toBeInTheDocument();
  });

  it("shows the player's assessment rubric, coach, session, date and scores", async () => {
    mockedApi.player.mockResolvedValue(player({
      assessment_count: 1,
      assessments: [{
        id: 1, player_profile_id: 12, coach_profile_id: 7, discipline_id: null, custom_discipline: null,
        training_session_id: null, score: 70, reported_value: 4, scale: "one_to_five",
        notes: null, status: "active", created_at: "2026-09-02T00:00:00.000Z",
        updated_at: "2026-09-02T00:00:00.000Z", discipline_label: "Test", ten_scale: 7,
        five_scale: 4, score_label: "70/100", status_label: "Published",
        created_by: { id: 2, name: "Coach Ana" },
        discipline: null,
        assessment_definition_id: 7,
        assessment_definition: {
          id: 7, name: "Test", description: null, status: "active", created_by_id: 2,
          created_at: "2026-09-01T00:00:00.000Z", updated_at: "2026-09-01T00:00:00.000Z",
          total_weight: 100, remaining_weight: 0, weights_balanced: true, referenced: true,
          assessment_categories: [],
        },
        coach_name: "Coach from Kasia",
        coach_account_name: "Kasia Sobiesiak",
        assessment_session_id: 33,
        assessment_session_name: "Test 3",
        assessment_session_scheduled_on: "2026-10-24",
      }],
    }));
    renderDetail();

    expect(await screen.findByRole("heading", { name: "Assessments" })).toBeInTheDocument();
    expect(screen.getByText("Test")).toBeInTheDocument();
    expect(screen.getByText("Kasia Sobiesiak (Coach from Kasia)")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Test 3" })).toHaveAttribute("href", "/assessment-sessions/33");
    expect(screen.getByText("Assessment date:").nextElementSibling).toHaveAttribute("datetime", "2026-10-24");
    expect(screen.getByText("70/100 · 7/10 · 4/5")).toBeInTheDocument();
  });

  it("has no assessment-creation controls on the player page", async () => {
    mockedApi.player.mockResolvedValue(player({
      assessment_count: 1,
      assessments: [{
        id: 1, player_profile_id: 12, coach_profile_id: 7, discipline_id: 5, custom_discipline: null,
        training_session_id: null, score: 70, reported_value: 4, scale: "one_to_five",
        notes: null, status: "active", created_at: "2026-09-01T00:00:00.000Z",
        updated_at: "2026-09-01T00:00:00.000Z", discipline_label: "Attack", ten_scale: 7,
        five_scale: 4, score_label: "70/100", status_label: "Published",
        created_by: { id: 2, name: "Coach Ana" },
        discipline: { id: 5, name: "Attack", slug: "attack" },
      }],
    }));
    renderDetail();

    const heading = await screen.findByRole("heading", { name: "Assessments" });
    const section = heading.closest("section") as HTMLElement;

    // The read-only history is present…
    expect(within(section).getByText("Attack")).toBeInTheDocument();

    // …but every legacy creation/edit control is gone (assessment plan §8).
    expect(screen.queryByRole("button", { name: "Publish" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save draft" })).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Scale" })).not.toBeInTheDocument();
    expect(within(section).queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
  });

});
