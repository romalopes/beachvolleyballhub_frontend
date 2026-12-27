import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, type PeopleAccountSummary } from "../../api";
import { AccountCard } from "./AccountCard";

vi.mock("../../api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api")>();
  return {
    ...actual,
    api: {
      ...actual.api,
      createFriendshipRequest: vi.fn(),
      acceptFriendshipRequest: vi.fn(),
      fetchProfileMedia: vi.fn().mockResolvedValue(new Blob()),
    },
  };
});

const mockedApi = vi.mocked(api, true);

const relationship = (overrides: Record<string, unknown> = {}) => ({
  is_friend: false,
  friendship_status: null,
  pending_friendship: null,
  is_following: false,
  is_followed_by: false,
  is_blocked: false,
  has_blocked_viewer: false,
  can_send_friend_request: true,
  friendship_cooldown_until: null,
  ...overrides,
});

const account = (overrides: Record<string, unknown> = {}) =>
  ({
    id: 7,
    slug: "kasia",
    display_name: "Kasia Sobiesiak",
    roles: ["player"],
    location: null,
    relationship_state: relationship(),
    ...overrides,
  }) as unknown as PeopleAccountSummary;

function renderCard(summary: PeopleAccountSummary) {
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <Routes>
        <Route
          path="/"
          element={<AccountCard account={summary} showAction showMutualFriends />}
        />
        <Route
          path="/profiles/:slug"
          element={<div data-testid="profile-probe">PROFILE</div>}
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe("AccountCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("keeps the profile link and the action button as separate targets", async () => {
    renderCard(account());

    const link = await screen.findByRole("link", {
      name: /View Kasia Sobiesiak's profile/i,
    });
    // The button must NOT live inside the anchor: that made "Add Friend"
    // navigate to the profile and hid it from assistive technology.
    expect(link.querySelector("button")).toBeNull();
    expect(screen.getByRole("button", { name: /Add Friend/i })).toBeInTheDocument();
  });

  it("sends the friend request without navigating away", async () => {
    mockedApi.createFriendshipRequest.mockResolvedValue({
      friendship: { id: 42 },
    } as never);
    renderCard(account());

    await userEvent.click(screen.getByRole("button", { name: /Add Friend/i }));

    await waitFor(() =>
      expect(mockedApi.createFriendshipRequest).toHaveBeenCalledWith(7),
    );
    expect(screen.queryByTestId("profile-probe")).toBeNull();
    expect(await screen.findByRole("button", { name: /Requested/i })).toBeDisabled();
  });

  it("opens the public profile when the identity is clicked", async () => {
    renderCard(account());

    await userEvent.click(
      await screen.findByRole("link", { name: /View Kasia Sobiesiak's profile/i }),
    );

    expect(await screen.findByTestId("profile-probe")).toBeInTheDocument();
  });

  it("shows a disabled Requested button for a pending request", async () => {
    renderCard(
      account({
        relationship_state: relationship({
          can_send_friend_request: false,
          friendship_status: "pending",
          pending_friendship: { id: 5, direction: "sent" },
        }),
      }),
    );

    expect(await screen.findByRole("button", { name: /Requested/i })).toBeDisabled();
  });

  it("accepts a received request from the card", async () => {
    mockedApi.acceptFriendshipRequest.mockResolvedValue({
      friendship: { id: 5 },
    } as never);
    renderCard(
      account({
        relationship_state: relationship({
          can_send_friend_request: false,
          friendship_status: "pending",
          pending_friendship: { id: 5, direction: "received" },
        }),
      }),
    );

    await userEvent.click(await screen.findByRole("button", { name: /Accept/i }));

    await waitFor(() =>
      expect(mockedApi.acceptFriendshipRequest).toHaveBeenCalledWith(5),
    );
  });

  it("reports a failed request instead of silently doing nothing", async () => {
    mockedApi.createFriendshipRequest.mockRejectedValue(new Error("Nope"));
    renderCard(account());

    await userEvent.click(screen.getByRole("button", { name: /Add Friend/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Nope");
    expect(screen.getByRole("button", { name: /Add Friend/i })).toBeEnabled();
  });
});
