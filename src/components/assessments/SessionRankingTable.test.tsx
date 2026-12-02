import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type {
  AssessmentSessionDiscipline,
  AssessmentSessionRankingRow,
} from "../../api";
import SessionRankingTable from "./SessionRankingTable";

const disciplines: AssessmentSessionDiscipline[] = [
  { id: 1, label: "Attack", weight: 40, position: 0 },
  { id: 2, label: "Block", weight: 30, position: 1 },
];

const row = (
  overrides: Partial<AssessmentSessionRankingRow> = {},
): AssessmentSessionRankingRow => ({
  player_profile_id: 1,
  player_name: "Ana Silva",
  assessment_id: 900,
  overall_score: 80,
  rank: 1,
  missing_discipline_ids: [],
  status: "complete",
  ...overrides,
});

const renderTable = (payload: {
  ranking?: AssessmentSessionRankingRow[];
  incomplete?: AssessmentSessionRankingRow[];
  excluded?: AssessmentSessionRankingRow[];
}) =>
  render(
    <SessionRankingTable
      disciplines={disciplines}
      rankingPayload={{
        ranking: payload.ranking ?? [],
        incomplete: payload.incomplete ?? [],
        excluded: payload.excluded ?? [],
      }}
    />,
  );

describe("SessionRankingTable", () => {
  it("ranks players by overall score", () => {
    renderTable({
      ranking: [
        row({ player_profile_id: 1, player_name: "Ana Silva", overall_score: 88, rank: 1 }),
        row({ player_profile_id: 2, player_name: "Bruno Alves", overall_score: 72, rank: 2 }),
      ],
    });

    expect(screen.getByText("Official Ranking (2)")).toBeInTheDocument();
    expect(screen.getByText("Ana Silva")).toBeInTheDocument();
    expect(screen.getByText("Bruno Alves")).toBeInTheDocument();
    expect(screen.getByText("88")).toBeInTheDocument();
    expect(screen.getByText("#1")).toBeInTheDocument();
    expect(screen.getByText("#2")).toBeInTheDocument();
  });

  it("shows tied ranks as sent by the server (competition ranking)", () => {
    // The server owns the rank; the table must not recompute or renumber it.
    renderTable({
      ranking: [
        row({ player_profile_id: 1, player_name: "Ana Silva", overall_score: 81, rank: 1 }),
        row({ player_profile_id: 2, player_name: "Bruno Alves", overall_score: 81, rank: 1 }),
        row({ player_profile_id: 3, player_name: "Carla Dias", overall_score: 60, rank: 3 }),
      ],
    });

    expect(screen.getAllByText("#1")).toHaveLength(2);
    expect(screen.getByText("#3")).toBeInTheDocument();
    // No rank 2 exists under competition ranking, and the table must not invent one.
    expect(screen.queryByText("#2")).not.toBeInTheDocument();
  });

  it("names the missing disciplines for an incomplete player", () => {
    renderTable({
      incomplete: [
        row({
          player_profile_id: 4,
          player_name: "Dina Reis",
          overall_score: null,
          rank: null,
          status: "incomplete",
          missing_discipline_ids: [1, 2],
        }),
      ],
    });

    expect(
      screen.getByText("Incomplete / Missing Disciplines (1)"),
    ).toBeInTheDocument();
    expect(screen.getByText(/Missing: Attack, Block/)).toBeInTheDocument();
  });

  it("falls back to a generic label for an unknown discipline id", () => {
    renderTable({
      incomplete: [
        row({
          player_name: "Dina Reis",
          status: "incomplete",
          missing_discipline_ids: [99],
        }),
      ],
    });

    expect(screen.getByText(/Missing: Discipline #99/)).toBeInTheDocument();
  });

  it("keeps excluded players out of the ranking and shows the reason", () => {
    renderTable({
      ranking: [row({ player_name: "Ana Silva" })],
      excluded: [
        row({
          player_profile_id: 5,
          player_name: "Evan Souza",
          status: "excluded",
          overall_score: null,
          rank: null,
          missing_reason: "Injured knee, not observed.",
        }),
      ],
    });

    expect(screen.getByText("Excluded Players (1)")).toBeInTheDocument();
    expect(screen.getByText(/Injured knee, not observed\./)).toBeInTheDocument();
    // A deliberate absentee must not appear as a ranked result: the ranking
    // table holds the one genuinely-scored player and nobody else.
    const table = document.querySelector(".session-ranking-table");
    expect(table).toHaveTextContent("Ana Silva");
    expect(table).not.toHaveTextContent("Evan Souza");
  });

  it("never invents a zero for an unscored player", () => {
    renderTable({
      incomplete: [
        row({
          player_name: "Dina Reis",
          overall_score: null,
          rank: null,
          status: "incomplete",
          missing_discipline_ids: [1],
        }),
      ],
    });

    expect(screen.getByText("Dina Reis")).toBeInTheDocument();
    expect(screen.queryByText("0")).not.toBeInTheDocument();
  });

  it("explains an empty session", () => {
    renderTable({});
    expect(screen.getByText("No players on the session roster yet.")).toBeInTheDocument();
  });

  it("explains when the roster exists but nothing is scored yet", () => {
    renderTable({
      ranking: [],
      incomplete: [row({ player_name: "Ana Silva", status: "incomplete" })],
    });
    expect(
      screen.getByText(/No complete ratings recorded yet/i),
    ).toBeInTheDocument();
  });
});

describe("SessionRankingTable row actions (IDENTITY-270 Phase 6)", () => {
  const renderTableWithAction = (
    rows: AssessmentSessionRankingRow[],
    rowAction?: (row: AssessmentSessionRankingRow) => React.ReactNode,
  ) =>
    render(
      <SessionRankingTable
        disciplines={disciplines}
        rankingPayload={{ ranking: rows, incomplete: [], excluded: [] }}
        rowAction={rowAction}
      />,
    );

  it("renders the supplied per-row action once, beside each ranked player", () => {
    renderTableWithAction(
      [
        row({ player_profile_id: 1, player_name: "Ana Silva" }),
        row({ player_profile_id: 2, player_name: "Bruno Alves" }),
      ],
      (r) => <a href={`/players/${r.player_profile_id}`}>Calculate level</a>,
    );

    const links = screen.getAllByRole("link", { name: "Calculate level" });
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveAttribute("href", "/players/1");
    expect(links[1]).toHaveAttribute("href", "/players/2");
  });

  it("shows no action column when no row action is supplied", () => {
    renderTableWithAction([row({ player_name: "Ana Silva" })]);

    expect(screen.queryByRole("link", { name: "Calculate level" })).not.toBeInTheDocument();
    expect(document.querySelector(".col-actions, .cell-actions")).toBeNull();
  });
});

describe("SessionRankingTable account-linked names", () => {
  it("shows the account name with the profile name in parentheses for linked profiles", () => {
    renderTable({
      ranking: [
        row({ player_profile_id: 1, player_name: "Coogee 2", account_name: "Roma Lopes" }),
      ],
      incomplete: [
        row({
          player_profile_id: 2,
          player_name: "Coogge 1",
          account_name: "Roma Lopes",
          overall_score: null,
          rank: null,
          missing_discipline_ids: [1],
          status: "incomplete",
        }),
      ],
      excluded: [
        row({ player_profile_id: 3, player_name: "Coogee 3", account_name: null, status: "excluded" }),
      ],
    });

    expect(screen.getByText("Roma Lopes (Coogee 2)")).toBeInTheDocument();
    expect(screen.getByText("Roma Lopes (Coogge 1)")).toBeInTheDocument();
    expect(screen.getByText("Coogee 3")).toBeInTheDocument();
  });

  it("shows only the profile name when it matches the account name", () => {
    renderTable({ ranking: [row({ player_name: "Ana Silva", account_name: "Ana Silva" })] });

    expect(screen.getByText("Ana Silva")).toBeInTheDocument();
  });
});
