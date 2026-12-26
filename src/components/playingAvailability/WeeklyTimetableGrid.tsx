// The weekly hours grid for a Playing Schedule: days across the columns, time
// slots down the rows. This is the feature's primary interface (plan §2.1) —
// not a list of poll options.
//
// Accessibility: cells are real buttons in a `role="grid"`, keyboard operable,
// each with an accessible name that states the day, the local slot time and
// whether the member marked it. Counts and full state are always text, never
// colour alone. The grid renders whatever the API sent — slot labels arrive
// already computed in the schedule's timezone, so no client-side time maths.
//
// Selection (Phase 8):
// - Mouse dragging paints a range. Pressing on a cell starts a drag whose mode
//   is what pressing that cell would do (add an unmarked cell, remove a marked
//   one); moving over other cells applies that mode until release. The toggle
//   callback is only invoked for cells whose current state differs from the
//   drag target, so `onToggle` keeps its toggle contract and a stroke can
//   never undo itself mid-drag.
// - Touch is deliberately untouched: compatibility mouse events only fire on
//   tap, so taps toggle as before and vertical scrolling keeps working.
// - Keyboard toggling moved from the implicit button click to an explicit
//   Enter/Space keydown handler — the mouse path toggles on mousedown, so a
//   click handler would double-toggle.
// - `variant="day"` renders one day at a time with a tablist of days, for
//   narrow screens where seven columns cannot fit.
import {
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";
import type { PlayingScheduleSlot } from "../../api";
import { slotKey } from "./slotKey";
import "./playing-availability.css";

interface WeeklyTimetableGridProps {
  slots: PlayingScheduleSlot[];
  disabled?: boolean;
  onToggle?: (slot: PlayingScheduleSlot) => void;
  /** "week" renders all days; "day" renders one day with a day tablist. */
  variant?: "week" | "day";
}

/** What a drag does to the cells it passes over. */
type DragMode = "add" | "remove";

function heatClass(count: number): string {
  if (count <= 0) return "";
  if (count <= 2) return " pa-cell--low";
  if (count <= 5) return " pa-cell--medium";
  return " pa-cell--high";
}

function dayLabel(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00`);
  return date.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
}

function slotAriaLabel(slot: PlayingScheduleSlot): string {
  const date = new Date(`${slot.slot_date}T00:00:00`);
  const day = date.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  const state = slot.mine
    ? "you are available"
    : slot.count > 0
      ? `${slot.count} available`
      : "not marked";
  return `${day}, ${slot.time_label} — ${state}`;
}

export default function WeeklyTimetableGrid({
  slots,
  disabled = false,
  onToggle,
  variant = "week",
}: WeeklyTimetableGridProps) {
  const days: { date: string; label: string }[] = [];
  for (const slot of slots) {
    if (!days.some((day) => day.date === slot.slot_date)) {
      days.push({ date: slot.slot_date, label: dayLabel(slot.slot_date) });
    }
  }

  const rows = new Map<string, PlayingScheduleSlot[]>();
  for (const slot of slots) {
    const list = rows.get(slot.time_label) ?? [];
    list.push(slot);
    rows.set(slot.time_label, list);
  }
  const timeLabels = [...rows.keys()].sort();

  // Day view: the selected day falls back to the first day when unset or when
  // the week changed underneath it — derived, so no state-syncing effect.
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const visibleDay =
    selectedDay && days.some((day) => day.date === selectedDay)
      ? selectedDay
      : days[0]?.date ?? null;

  // Drag state lives in a ref: mouseover must read it synchronously without
  // waiting for a re-render, and clearing it must not render.
  const dragMode = useRef<DragMode | null>(null);

  /** Resolves the slot under a mouse event via the cell's data attribute. */
  function cellFromEvent(event: ReactMouseEvent<HTMLElement>): PlayingScheduleSlot | null {
    const target = event.target as Element | null;
    const key = target?.closest?.("[data-slot-key]")?.getAttribute("data-slot-key") ?? null;
    if (!key) return null;
    return slots.find((slot) => slotKey(slot) === key) ?? null;
  }

  /** Applies the drag mode, but only where it actually changes state. */
  function applyDuringDrag(slot: PlayingScheduleSlot) {
    if (!dragMode.current || !onToggle) return;
    const target = dragMode.current === "add";
    if (slot.mine !== target) onToggle(slot);
  }

  function handleMouseDown(event: ReactMouseEvent<HTMLElement>) {
    dragMode.current = null;
    if (disabled || event.button !== 0 || !onToggle) return;
    const slot = cellFromEvent(event);
    if (!slot) return;
    // The anchor cell defines the stroke: paint towards what pressing it does.
    dragMode.current = slot.mine ? "remove" : "add";
    applyDuringDrag(slot);
  }

  function handleMouseOver(event: ReactMouseEvent<HTMLElement>) {
    if (!dragMode.current) return;
    const slot = cellFromEvent(event);
    if (slot) applyDuringDrag(slot);
  }

  function endDrag() {
    dragMode.current = null;
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLElement>, slot: PlayingScheduleSlot) {
    if (disabled || !onToggle) return;
    if (event.key !== "Enter" && event.key !== " ") return;
    // The click Enter/Space would synthesise must not fire — the keydown is
    // the toggle, otherwise one keypress would toggle twice.
    event.preventDefault();
    onToggle(slot);
  }

  return (
    <div
      className="pa-grid-scroll"
      role="region"
      aria-label="Weekly playing availability timetable"
    >
      {variant === "day" && days.length > 0 && (
        <div className="pa-day-tabs" role="tablist" aria-label="Day of the week">
          {days.map((day) => (
            <button
              key={day.date}
              type="button"
              role="tab"
              className="pa-day-tab"
              aria-selected={day.date === visibleDay}
              onClick={() => setSelectedDay(day.date)}
            >
              {day.label}
            </button>
          ))}
        </div>
      )}
      <div
        className={`pa-grid${variant === "day" ? " pa-grid--day" : ""}`}
        role="grid"
        aria-rowcount={timeLabels.length}
        onMouseDown={handleMouseDown}
        onMouseOver={handleMouseOver}
        onMouseUp={endDrag}
        onMouseLeave={endDrag}
      >
        <div className="pa-grid-row pa-grid-head" role="row">
          <div className="pa-grid-time" role="columnheader" aria-label="Time" />
          {days
            .filter((day) => variant === "week" || day.date === visibleDay)
            .map((day) => (
              <div key={day.date} className="pa-grid-day" role="columnheader">
                {day.label}
              </div>
            ))}
        </div>
        {timeLabels.map((time) => (
          <div key={time} className="pa-grid-row" role="row">
            <div className="pa-grid-time" role="rowheader">
              {time}
            </div>
            {days
              .filter((day) => variant === "week" || day.date === visibleDay)
              .map((day) => {
                const slot = rows.get(time)?.find((candidate) => candidate.slot_date === day.date);
                if (!slot) {
                  return <div key={day.date} className="pa-cell pa-cell--empty" role="gridcell" />;
                }
                const classes = [
                  "pa-cell",
                  slot.mine ? "pa-cell--mine" : "",
                  heatClass(slot.count),
                ]
                  .filter(Boolean)
                  .join(" ");
                return (
                  <button
                    key={day.date}
                    type="button"
                    role="gridcell"
                    className={classes}
                    data-slot-key={slotKey(slot)}
                    aria-pressed={slot.mine}
                    aria-label={slotAriaLabel(slot)}
                    title={slot.available.map((member) => member.name).join(", ")}
                    disabled={disabled}
                    onKeyDown={(event) => handleKeyDown(event, slot)}
                  >
                    <span className="pa-cell-count">{slot.count > 0 ? slot.count : ""}</span>
                    {slot.mine && <span className="pa-cell-mine-mark" aria-hidden="true">✓</span>}
                  </button>
                );
              })}
          </div>
        ))}
      </div>
    </div>
  );
}
