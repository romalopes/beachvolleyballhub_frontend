import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  api,
  type Player,
  type SkillLevelSources,
} from "../api";
import CalculateSkillLevelPage from "./CalculateSkillLevelPage";

vi.mock("../api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api")>();
  return {
    ...actual,
    api: {
      ...actual.api,
      player: vi.fn(),
      skillLevelSources: vi.fn(),
      calculateSkillLevel: vi.fn(),
    },
  };
});

const mockedApi = vi.mocked(api, true);

const player = {
  id: 12,
  display_name: "John Smith",
  full_name: "John Smith",
  official_skill_level: null,
  official_skill_level_calculated_at: null,
} as Player;

const sources: SkillLevelSources = {
  assessment_sessions: [
    {
      id: 5,
      name: "Autumn screening",
      scheduled_on: "2026-09-20",
      public_slug: "autumn-screening",
      coach_name: "Coach Ana",
      coach_account_name: null,
      score: 82,
      preview_level: "Level B",
    },
  ],
  ranking_consolidations: [
    {
      id: 9,
      name: "Club ranking",
      status: "published",
      status_label: "Published",
      published_at: "2026-09-27T09:46:00Z",
      session_count: 2,
      player_count: 2,
      score: 74,
      preview_level: "Level A",
    },
  ],
};

const renderPage = (entry = "/players/12/calculate-skill-level") =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route
          path="/players/:id/calculate-skill-level"
          element={<CalculateSkillLevelPage />}
        />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  mockedApi.player.mockResolvedValue(player);
  mockedApi.skillLevelSources.mockResolvedValue(sources);
  mockedApi.calculateSkillLevel.mockResolvedValue({
    official_skill_level: "Level B",
    official_skill_level_score: 82,
    official_skill_level_calculated_at: "2026-10-02T10:00:00Z",
  } as Player);
});

describe("CalculateSkillLevelPage sources (IDENTITY-270 Phase 5)", () => {
  it("shows the server score and preview level for the selected source", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.selectOptions(
      await screen.findByRole("combobox", { name: "Published source" }),
      "AssessmentSession:5",
    );

    const preview = await screen.findByTestId("source-preview");
    expect(preview).toHaveTextContent("Server score for this player: 82");
    expect(preview).toHaveTextContent("level it would record: Level B");
  });

  it("preselects the source named by a ?source= deep link", async () => {
    renderPage("/players/12/calculate-skill-level?source=AssessmentSession:5");

    const preview = await screen.findByTestId("source-preview");
    expect(preview).toHaveTextContent("Server score for this player: 82");
    expect(
      screen.getByRole("combobox", { name: "Published source" }),
    ).toHaveValue("AssessmentSession:5");
  });

  it("calculates through the server, which owns the score", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.selectOptions(
      await screen.findByRole("combobox", { name: "Published source" }),
      "RankingConsolidation:9",
    );
    await user.click(screen.getByRole("button", { name: /calculate skill level/i }));

    await waitFor(() =>
      expect(mockedApi.calculateSkillLevel).toHaveBeenCalledWith(
        12,
        "RankingConsolidation",
        9,
      ),
    );
    expect(
      await screen.findByText("Official skill level: Level B"),
    ).toBeInTheDocument();
  });
});
