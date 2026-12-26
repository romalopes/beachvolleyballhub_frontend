import { useState } from "react";
import { render, screen, fireEvent } from "@testing-library/react";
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

describe("WeeklyTimetableGrid drag selection (Phase 8)", () => {
  const unmarkedA = slot();
  const unmarkedB = slot({
    starts_at: "2026-01-04T21:00:00Z",
    time_label: "08:00",
    end_label: "09:00",
  });
  const markedTuesday = slot({ slot_date: "2026-01-06", mine: true, count: 1 });

  /**
   * The real page re-renders `mine` after every toggle; a bare vi.fn() cannot
   * reproduce that, and the differs-check that stops a stroke from undoing
   * itself only makes sense against re-rendered props. This harness mirrors
   * the page: selection state seeded from the payload's `mine` flags, grid
   * receives re-painted slots after each toggle.
   */
  function StatefulGrid({ slots }: { slots: PlayingScheduleSlot[] }) {
    const [mineKeys, setMineKeys] = useState<Set<string>>(
      () => new Set(slots.filter((slot) => slot.mine).map(slotKey)),
    );
    const toggle = (slot: PlayingScheduleSlot) =>
      setMineKeys((current) => {
        const next = new Set(current);
        const key = slotKey(slot);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      });
    const painted = slots.map((slot) => ({ ...slot, mine: mineKeys.has(slotKey(slot)) }));
    return <WeeklyTimetableGrid slots={painted} onToggle={toggle} />;
  }

  it("paints a range: the anchor defines 'add', following cells are added too", () => {
    render(<StatefulGrid slots={[unmarkedA, unmarkedB]} />);
    const cells = () => screen.getAllByRole("gridcell");

    fireEvent.mouseDown(cells()[0]);
    fireEvent.mouseOver(cells()[1]);
    fireEvent.mouseUp(cells()[0]);

    expect(cells()[0]).toHaveAttribute("aria-pressed", "true");
    expect(cells()[1]).toHaveAttribute("aria-pressed", "true");
  });

  it("paints removal when the stroke starts on a marked cell", () => {
    render(<StatefulGrid slots={[markedTuesday, unmarkedA]} />);
    const cells = () => screen.getAllByRole("gridcell");
    expect(cells()[0]).toHaveAttribute("aria-pressed", "true");

    fireEvent.mouseDown(cells()[0]); // mode = remove
    fireEvent.mouseOver(cells()[1]); // unmarked cell is already at target → untouched
    fireEvent.mouseOver(cells()[0]); // marked cell differs → removed
    fireEvent.mouseUp(cells()[0]);

    expect(cells()[0]).toHaveAttribute("aria-pressed", "false");
    expect(cells()[1]).toHaveAttribute("aria-pressed", "false");
  });

  it("sliding back over the anchor never undoes the stroke", () => {
    render(<StatefulGrid slots={[unmarkedA, unmarkedB]} />);
    const cells = () => screen.getAllByRole("gridcell");

    fireEvent.mouseDown(cells()[0]);
    fireEvent.mouseOver(cells()[1]);
    fireEvent.mouseOver(cells()[0]); // already added → no toggle
    fireEvent.mouseOver(cells()[1]); // already added → no toggle
    fireEvent.mouseUp(cells()[1]);

    expect(cells()[0]).toHaveAttribute("aria-pressed", "true");
    expect(cells()[1]).toHaveAttribute("aria-pressed", "true");
  });

  it("toggles with plain click and with Enter/Space, exactly once each", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    render(<WeeklyTimetableGrid slots={[unmarkedA]} onToggle={onToggle} />);

    const cell = screen.getByRole("gridcell", { name: /— not marked/i });
    await user.click(cell);
    expect(onToggle).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(cell, { key: "Enter" });
    expect(onToggle).toHaveBeenCalledTimes(2);

    fireEvent.keyDown(cell, { key: " " });
    expect(onToggle).toHaveBeenCalledTimes(3);

    // Other keys do nothing.
    fireEvent.keyDown(cell, { key: "a" });
    expect(onToggle).toHaveBeenCalledTimes(3);
  });

  it("ignores drag and keyboard when read-only", () => {
    const onToggle = vi.fn();
    render(<WeeklyTimetableGrid slots={[unmarkedA]} disabled onToggle={onToggle} />);

    const cell = screen.getByRole("gridcell", { name: /— not marked/i });
    fireEvent.mouseDown(cell);
    fireEvent.mouseUp(cell);
    fireEvent.keyDown(cell, { key: "Enter" });

    expect(onToggle).not.toHaveBeenCalled();
  });
});

describe("WeeklyTimetableGrid day view (Phase 8)", () => {
  // Two days: Monday (two slots) and Tuesday (one marked slot).
  const mondayEarly = slot();
  const mondayLate = slot({
    starts_at: "2026-01-04T21:00:00Z",
    time_label: "08:00",
    end_label: "09:00",
    count: 3,
    available: [{ account_id: 1, name: "Ana" }],
  });
  const tuesdayMarked = slot({ slot_date: "2026-01-06", mine: true, count: 1 });

  it("renders one day at a time with a day tablist, switching on click", () => {
    render(<WeeklyTimetableGrid slots={[mondayEarly, mondayLate, tuesdayMarked]} variant="day" />);

    const tablist = screen.getByRole("tablist", { name: /day of the week/i });
    expect(tablist).toBeInTheDocument();

    const tabs = screen.getAllByRole("tab");
    expect(tabs).toHaveLength(2);
    expect(tabs[0]).toHaveAttribute("aria-selected", "true");
    expect(tabs[1]).toHaveAttribute("aria-selected", "false");

    // Only Monday's cells exist before switching.
    expect(screen.getAllByRole("gridcell")).toHaveLength(2);

    fireEvent.click(tabs[1]);
    expect(tabs[1]).toHaveAttribute("aria-selected", "true");
    expect(tabs[0]).toHaveAttribute("aria-selected", "false");

    // Tuesday's single slot replaces Monday's two: the marked Tuesday cell is
    // present, Monday's 08:00 slot (3 available) is gone. The empty Tuesday
    // 08:00 placeholder still renders as a nameless gridcell.
    expect(screen.queryByText("3")).not.toBeInTheDocument();
    expect(screen.getByRole("gridcell", { name: /— you are available/i })).toBeInTheDocument();
    // The day tabs survive the switch.
    expect(screen.getAllByRole("tab")).toHaveLength(2);
  });

  it("keeps the full week view when no variant is given (default)", () => {
    render(<WeeklyTimetableGrid slots={[mondayEarly, tuesdayMarked]} />);
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
  });
});
