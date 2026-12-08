import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { DashboardStats } from "../../api";
import { PublicProfileDashboard } from "./PublicProfileDashboard";

const stats: DashboardStats = {
  total: 3, official: 2, self_reported: 1, by_kind: { tournament: 2, team: 1 },
  by_source: { official: 2, self_reported: 1 }, activity_by_year: { 2025: 1, 2026: 2 },
  earliest_year: 2025, latest_year: 2026, upcoming: 0,
  skill_levels: [{ player_profile_id: 1, display_name: "Alex", level: "A", score: 80,
    calculated_at: null, source_name: "Spring Assessment" }],
};

describe("PublicProfileDashboard", () => {
  it("renders reconciled totals, provenance, skill source and activity", () => {
    render(<PublicProfileDashboard dashboard={{ roles: ["player"], player: stats, coach: null,
      totals: stats, public_locations_count: 1 }} />);
    expect(screen.getAllByText("3").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Official").length).toBeGreaterThan(0);
    expect(screen.getByText(/Source: Spring Assessment/)).toBeInTheDocument();
    expect(screen.getByText("2026")).toBeInTheDocument();
    expect(screen.getByText("1 public account location")).toBeInTheDocument();
  });
});
