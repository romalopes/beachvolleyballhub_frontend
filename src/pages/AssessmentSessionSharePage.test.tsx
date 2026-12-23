import { render, screen } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, type AssessmentSession } from "../api";
import AssessmentSessionSharePage from "./AssessmentSessionSharePage";

vi.mock("../auth/AuthContext", () => ({ useAuth: () => ({ user: null, loading: false }) }));
vi.mock("../api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api")>();
  return { ...actual, api: { ...actual.api, assessmentSessionByShareToken: vi.fn() } };
});
const mocked = vi.mocked(api, true);

function session(overrides: Partial<AssessmentSession> = {}): AssessmentSession {
  return {
    id: 1,
    public_slug: "spring-test",
    visibility: "unlisted",
    name: "Spring Test",
    status: "published",
    status_label: "Published",
    scheduled_on: "2026-10-01",
    notes: null,
    published_at: null,
    eligible_for_skill_level_calculation: false,
    created_by_id: 1,
    coach_profile_id: 2,
    coach_profile: { id: 2, full_name: "Coach Ana", display_name: "Coach Ana" },
    group_id: null,
    group: null,
    assessment_definition: {
      id: 5,
      name: "Beach Skills",
      assessment_categories: [
        { id: 7, label: "Serving", weight: 30 },
        { id: 8, label: "Defence", weight: 70 },
      ],
    } as AssessmentSession["assessment_definition"],
    ranking: { rows: [] } as never,
    participants: [
      { id: 1, player_profile_id: 11, player_name: "Alex Player", inclusion: "included",
        result: { overall_score: 82 } as never },
      { id: 2, player_profile_id: 12, player_name: "Bia Player", inclusion: "included",
        result: { overall_score: 50 } as never },
      { id: 3, player_profile_id: 13, player_name: "Caio Player", inclusion: "excluded",
        result: { overall_score: 0 } as never },
      { id: 4, player_profile_id: 14, player_name: "Duda Player", inclusion: "included" },
    ],
    ...overrides,
  };
}

function renderPage() {
  return render(
    <HelmetProvider>
      <MemoryRouter initialEntries={["/assessments/share/tok"]}>
        <Routes>
          <Route path="/assessments/share/:shareToken" element={<AssessmentSessionSharePage />} />
        </Routes>
      </MemoryRouter>
    </HelmetProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocked.assessmentSessionByShareToken.mockResolvedValue({ assessment_session: session() });
});
describe("AssessmentSessionSharePage", () => {
  it("renders the shared session and marks each participant inclusion", async () => {
    renderPage();

    expect(await screen.findByRole("heading", { name: "Spring Test" })).toBeInTheDocument();
    expect(screen.getByText("Alex Player")).toBeInTheDocument();
    expect(screen.getByText("Coach Ana")).toBeInTheDocument();

    // Inclusion chips must use the semantic class, not Tailwind utility names.
    expect(document.querySelector(".assessment-share-report__inclusion--included")).not.toBeNull();
    expect(document.querySelector(".assessment-share-report__inclusion--excluded")).not.toBeNull();

    expect(screen.getByText("82%")).toBeInTheDocument();
    expect(screen.getByText("No scores submitted")).toBeInTheDocument();
  });

  it("shows a friendly error when the share link cannot be loaded", async () => {
    mocked.assessmentSessionByShareToken.mockRejectedValue(new Error("API Error: 404"));
    renderPage();

    expect(await screen.findByText("Session Unavailable")).toBeInTheDocument();
    expect(screen.getByText("API Error: 404")).toBeInTheDocument();
  });
});
