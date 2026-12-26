import { describe, expect, it } from "vitest";
import { mapPreviousWeekToCurrent } from "./copyPreviousWeek";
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

// 2026-01-05 is a Monday; 2026-01-07 the Wednesday of the same-style week one
// week later. Slots carry per-week UTC instants; labels are local wall clock.
const monday = (overrides: Partial<PlayingScheduleSlot> = {}) =>
  slot({ ...overrides });
const wednesday = (overrides: Partial<PlayingScheduleSlot> = {}) =>
  slot({ slot_date: "2026-01-07", ...overrides });

describe("mapPreviousWeekToCurrent", () => {
  it("copies the caller's slots onto the same weekday and local time", () => {
    const previous = [monday({ mine: true })];
    const current = [monday(), wednesday()];

    const mapped = mapPreviousWeekToCurrent(previous, current);

    expect(mapped).toHaveLength(1);
    expect(mapped[0].slot_date).toBe("2026-01-05");
  });

  it("ignores slots the caller did not mark last week", () => {
    const previous = [monday({ mine: false, count: 2 })];
    const current = [monday(), wednesday()];

    expect(mapPreviousWeekToCurrent(previous, current)).toHaveLength(0);
  });

  it("matches per weekday — a Monday 07:00 pattern never selects Wednesday", () => {
    const previous = [monday({ mine: true })];
    const current = [monday(), wednesday({ mine: false, count: 4 })];

    const mapped = mapPreviousWeekToCurrent(previous, current);
    expect(mapped).toHaveLength(1);
    expect(mapped[0].slot_date).toBe("2026-01-05");
  });

  it("drops DST-skipped slots that have no counterpart in the target week", () => {
    // 02:30 exists in the previous week's payload but not in the target week
    // (e.g. a spring-forward night) — nothing to select there.
    const previous = [
      monday({ time_label: "02:30", end_label: "03:00", mine: true }),
      monday({ mine: true }),
    ];
    const current = [monday()];

    const mapped = mapPreviousWeekToCurrent(previous, current);
    expect(mapped).toHaveLength(1);
    expect(mapped[0].time_label).toBe("07:00");
  });

  it("returns an empty selection when last week had no availability", () => {
    const previous = [monday({ mine: false })];
    const current = [monday(), wednesday()];

    expect(mapPreviousWeekToCurrent(previous, current)).toHaveLength(0);
  });
});