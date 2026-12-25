import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import WeeklyTimetableGrid from "./WeeklyTimetableGrid";
import { slotKey } from "./slotKey";
import type { PlayingScheduleSlot } from "../../api";

function slot(overrides: Partial<PlayingScheduleSlot> = {}): PlayingScheduleSlot {
  return {
    slot_date: "2026-01-05",
    starts_at: "2026-01-04T20:00:00Z",
    ends_at: "2026-01-04T21:00:00Z",
    time_label: "07:00",
    end_label: "08:00",
    count: 0,
    mine: false,
    available: [],
    ...overrides,
  };
}

describe("WeeklyTimetableGrid", () => {
  const base = [
    slot(),
    slot({
      starts_at: "2026-01-04T21:00:00Z",
      time_label: "08:00",
      end_label: "09:00",
      count: 3,
      available: [{ account_id: 1, name: "Ana" }],
    }),
    slot({ slot_date: "2026-01-06", count: 1, mine: true }),
  ];

  it("renders one column per day, one row per time label, and text counts", () => {
    render(<WeeklyTimetableGrid slots={base} />);

    expect(screen.getByRole("region", { name: /weekly playing availability timetable/i })).toBeInTheDocument();
    expect(screen.getAllByRole("columnheader").filter((c) => c.textContent !== "")).toHaveLength(2);
    expect(screen.getByText("07:00")).toBeInTheDocument();
    expect(screen.getByText("08:00")).toBeInTheDocument();
    // Counts are visible text, never colour alone.
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();
  });

  it("labels cells accessibly and marks the member's own slots", () => {
    render(<WeeklyTimetableGrid slots={base} />);

    // Names are locale-formatted ("Monday 5 January, 07:00 — …"), so the
    // assertions match on the stable state suffix.
    const unmarked = screen.getByRole("gridcell", { name: /— not marked/i });
    expect(unmarked).toHaveAttribute("aria-pressed", "false");

    const selected = screen.getByRole("gridcell", { name: /— you are available/i });
    expect(selected).toHaveAttribute("aria-pressed", "true");

    expect(screen.getByRole("gridcell", { name: /— 3 available/i })).toBeInTheDocument();
  });

  it("toggles a slot through its button", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    render(<WeeklyTimetableGrid slots={base} onToggle={onToggle} />);

    await user.click(screen.getByRole("gridcell", { name: /— not marked/i }));
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onToggle).toHaveBeenCalledWith(base[0]);
    expect(slotKey(base[0])).toBe("2026-01-05|2026-01-04T20:00:00Z");
  });

  it("disables interaction when read-only", () => {
    render(<WeeklyTimetableGrid slots={base} disabled />);
    expect(screen.getByRole("gridcell", { name: /— not marked/i })).toBeDisabled();
  });
});
