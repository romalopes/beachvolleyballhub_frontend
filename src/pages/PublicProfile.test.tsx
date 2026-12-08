import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, type ProfileResponse, type PublicProfileData } from "../api";
import PublicProfile from "./PublicProfile";

vi.mock("../auth/AuthContext", () => ({ useAuth: () => ({ user: null }) }));
vi.mock("../api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api")>();
  return { ...actual, api: { ...actual.api,
    publicProfile: vi.fn(), publicPlayerPortfolio: vi.fn(), publicCoachPortfolio: vi.fn(),
    publicProfileDashboard: vi.fn(), publicProfilePhotos: vi.fn(), publicProfileVideos: vi.fn() } };
});
const mocked = vi.mocked(api, true);
const profile: PublicProfileData = {
  account_id: 5, slug: "alex-player", display_name: "Alex Player", bio: "Beach volleyball player",
  player_profiles: [{ id: 8, slug: "alex", display_name: "Alex", is_primary: true }],
  locations: [{ id: 1, role: "base", visibility: "public", location: {
    id: 2, name: "Manly Beach", slug: "manly", location_type: "beach",
    locality: "Manly", administrative_area: "NSW", country_code: "AU" } }],
};
const response: ProfileResponse = { profile, viewer: { is_owner: false, can_edit: false }, tabs: [
  { key: "profile", label: "Profile", available: true }, { key: "player", label: "Player", available: true },
] };

function renderPage() {
  return render(<HelmetProvider><MemoryRouter initialEntries={["/profiles/alex-player"]}>
    <Routes><Route path="/profiles/:slug" element={<PublicProfile />} /></Routes>
  </MemoryRouter></HelmetProvider>);
}

beforeEach(() => { vi.clearAllMocks(); mocked.publicProfile.mockResolvedValue(response); });

describe("PublicProfile", () => {
  it("renders public details and locations without a tabs array crashing", async () => {
    mocked.publicProfile.mockResolvedValue({ ...response, tabs: undefined as never });
    renderPage();
    expect(await screen.findByRole("heading", { name: "Alex Player" })).toBeInTheDocument();
    expect(screen.getByText("Beach volleyball player")).toBeInTheDocument();
    expect(screen.getAllByText("Manly Beach").length).toBeGreaterThan(0);
  });

  it("loads player history on tab selection and labels provenance", async () => {
    mocked.publicPlayerPortfolio.mockResolvedValue({ player: [
      { id: "tournament-1", kind: "tournament", source: "official", title: "Manly Open" },
      { id: 4, kind: "team", source: "self_reported", title: "Weekend Team", visibility: "public" },
    ] });
    renderPage();
    await userEvent.click(await screen.findByRole("tab", { name: "Player" }));
    expect(await screen.findByText("Manly Open")).toBeInTheDocument();
    expect(screen.getByText("Official BVBH record")).toBeInTheDocument();
    expect(screen.getByText("Self-reported — not official")).toBeInTheDocument();
    expect(mocked.publicPlayerPortfolio).toHaveBeenCalledWith("alex-player");
  });

  it("shows a private/missing profile as unavailable", async () => {
    mocked.publicProfile.mockRejectedValue({ response: { status: 404 } });
    renderPage();
    expect(await screen.findByText(/may be private/i)).toBeInTheDocument();
  });
});
