// The weekly hours grid for a Playing Schedule: days across the columns, time
// slots down the rows. This is the feature's primary interface (plan §2.1) —
// not a list of poll options.
//
// Accessibility: cells are real buttons in a `role="grid"`, keyboard operable,
// each with an accessible name that states the day, the local slot time and
// whether the member marked it. Counts and full state are always text, never
// colour alone. The grid renders whatever the API sent — slot labels arrive
// already computed in the schedule's timezone, so no client-side time maths.
import type { PlayingScheduleSlot } from "../../api";
import "./playing-availability.css";

interface WeeklyTimetableGridProps {
  slots: PlayingScheduleSlot[];
  disabled?: boolean;
  onToggle?: (slot: PlayingScheduleSlot) => void;
}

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

export default function WeeklyTimetableGrid({ slots, disabled = false, onToggle }: WeeklyTimetableGridProps) {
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

  return (
    <div
      className="pa-grid-scroll"
      role="region"
      aria-label="Weekly playing availability timetable"
    >
      <div className="pa-grid" role="grid" aria-rowcount={timeLabels.length}>
        <div className="pa-grid-row pa-grid-head" role="row">
          <div className="pa-grid-time" role="columnheader" aria-label="Time" />
          {days.map((day) => (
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
            {days.map((day) => {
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
                  aria-pressed={slot.mine}
                  aria-label={slotAriaLabel(slot)}
                  title={slot.available.map((member) => member.name).join(", ")}
                  disabled={disabled}
                  onClick={() => onToggle?.(slot)}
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
