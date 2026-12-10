import type { MouseEvent, KeyboardEvent } from "react";
import { toISODate, monthGridDays } from "../../utils/calendar";
import { eventOverlapsSelectedDay, sortEventsWithinDay } from "../../utils/calendarEvent";
import type { CalendarEventItem } from "../../utils/calendarEvent";

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

interface CalendarDayMarker {
  date: Date;
  dateKey: string;
  isOutsideMonth: boolean;
  isToday: boolean;
  isSelected: boolean;
  eventCount: number;
  trainingCount: number;
  tournamentCount: number;
  eventIds: string[];
  gridIndex: number;
}

/** Compact month grid showing date numbers and small type-aware event markers.
 * No full event titles inside cells — only date numbers and restrained markers.
 * Cell rendering: date number + small dots/shapes for training (circle) and
 * tournaments (triangle), with accessible count labels. */
export default function CompactMonthGrid({
  cursor,
  events,
  onDayClick,
  selectedDateKey,
}: {
  cursor: Date;
  events: CalendarEventItem[];
  onDayClick: (key: string) => void;
  selectedDateKey?: string;
}) {
  const days = monthGridDays(cursor);
  const today = new Date();

  // Build per-day marker data
  const dayMarkers = days.map((day, index) => {
    const dateKey = toISODate(day);
    const isOutsideMonth = day.getMonth() !== cursor.getMonth();
    const isToday = !isOutsideMonth && day.getDate() === today.getDate() && day.getMonth() === today.getMonth() && day.getFullYear() === today.getFullYear();

    // Filter events overlapping this day
    const overlapping = events.filter((ev) => eventOverlapsSelectedDay(ev, dateKey));
    const trainingOverlapping = overlapping.filter((ev) => ev.type === "training");
    const tournamentOverlapping = overlapping.filter((ev) => ev.type === "tournament");

    // Sort within day for deterministic order
    const sorted = [...overlapping].sort(sortEventsWithinDay);

    return {
      date: day,
      dateKey,
      isOutsideMonth,
      isToday,
      isSelected: selectedDateKey === dateKey,
      eventCount: overlapping.length,
      trainingCount: trainingOverlapping.length,
      tournamentCount: tournamentOverlapping.length,
      eventIds: sorted.map((ev) => ev.id),
      gridIndex: index,
    } as CalendarDayMarker;
  });

  const handleKeyDown = (e: KeyboardEvent, marker: CalendarDayMarker) => {
    const cols = 7;
    const totalDays = dayMarkers.length;
    let newIndex = marker.gridIndex;

    switch (e.key) {
      case "ArrowRight":
        e.preventDefault();
        newIndex = Math.min(marker.gridIndex + 1, totalDays - 1);
        break;
      case "ArrowLeft":
        e.preventDefault();
        newIndex = Math.max(marker.gridIndex - 1, 0);
        break;
      case "ArrowDown":
        e.preventDefault();
        newIndex = Math.min(marker.gridIndex + cols, totalDays - 1);
        break;
      case "ArrowUp":
        e.preventDefault();
        newIndex = Math.max(marker.gridIndex - cols, 0);
        break;
      case "Home":
        e.preventDefault();
        newIndex = marker.gridIndex - (marker.gridIndex % cols);
        break;
      case "End":
        e.preventDefault();
        newIndex = Math.min(marker.gridIndex + (cols - 1 - (marker.gridIndex % cols)), totalDays - 1);
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        onDayClick(marker.dateKey);
        return;
      case "Escape":
        onDayClick("");
        return;
      default:
        return;
    }

    const newMarker = dayMarkers[newIndex];
    const button = document.querySelector(
      `[data-grid-index="${newIndex}"]`
    ) as HTMLButtonElement;
    button?.focus();
    onDayClick(newMarker.dateKey);
  };

  return (
    <div className="compact-month-grid" aria-label="Monthly calendar grid">
      <div className="compact-month-grid-weekdays" role="row">
        {WEEKDAY_LABELS.map((label) => (
          <span key={label} className="compact-weekday-label" role="columnheader">
            {label}
          </span>
        ))}
      </div>
      <div className="compact-month-grid-days" role="rowgroup">
        {dayMarkers.map((marker) => (
          <button
            key={marker.dateKey}
            type="button"
            data-grid-index={marker.gridIndex}
            role="gridcell"
            className={`compact-day${marker.isOutsideMonth ? " outside-month" : ""}${marker.isSelected ? " selected" : ""}${marker.isToday ? " today" : ""}`}
            aria-pressed={marker.isSelected}
            aria-current={marker.isSelected ? "date" : undefined}
            aria-label={
              marker.isOutsideMonth
                ? `Date ${marker.date.getDate()}, outside month`
                : marker.isToday
                ? `Today, ${marker.date.getDate()}${marker.eventCount > 0 ? ` with ${marker.eventCount} events` : " no events"}. Press to select date.`
                : marker.isSelected
                ? `Selected, ${marker.date.getDate()}${marker.eventCount > 0 ? ` with ${marker.eventCount} events` : " no events"}. Press to clear selection.`
                : `${marker.date.getDate()}${marker.eventCount > 0 ? ` with ${marker.eventCount} events` : " no events"}. Press to select date.`
            }
            onClick={(e: MouseEvent) => {
              e.stopPropagation();
              onDayClick(marker.dateKey);
            }}
            onKeyDown={(e) => handleKeyDown(e, marker)}
          >
            <span className="compact-date-number">{marker.date.getDate()}</span>
            <span
              className="compact-event-markers"
              aria-hidden="true"
            >
              {marker.tournamentCount > 0 && (
                <span
                  className="compact-marker tournament-marker"
                  title={`${marker.tournamentCount} tournament${marker.tournamentCount > 1 ? "s" : ""}`}
                  style={{
                    display: "inline-block",
                    width: "8px",
                    height: "8px",
                    borderRadius: "50%",
                    background: "currentColor",
                    margin: "0 1px",
                  }}
                ></span>
              )}
              {marker.trainingCount > 0 && (
                <span
                  className="compact-marker training-marker"
                  title={`${marker.trainingCount} training session${marker.trainingCount > 1 ? "s" : ""}`}
                  style={{
                    display: "inline-block",
                    width: "6px",
                    height: "6px",
                    borderRadius: "50%",
                    background: "currentColor",
                    margin: "0 1px",
                  }}
                ></span>
              )}
              {marker.eventCount === 0 && (
                <span className="compact-marker empty" aria-hidden="true" />
              )}
              {marker.eventCount > 0 && marker.eventCount < 3 && marker.eventIds.length > 0 && (
                // Show small count if more than 2 events (avoid clutter)
                marker.eventCount > 2 && (
                  <span
                    className="compact-marker-count"
                    title={`${marker.eventCount} events`}
                    style={{
                      display: "inline-block",
                      marginLeft: "4px",
                      fontSize: "9px",
                      color: "currentColor",
                    }}
                  >
                    {marker.eventCount}
                  </span>
                )
              )}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}