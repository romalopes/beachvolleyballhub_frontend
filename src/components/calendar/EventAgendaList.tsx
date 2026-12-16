import { useEffect, useRef } from "react";
import {
  sortEventsWithinDay,
  eventToGridDates,
} from "../../utils/calendarEvent";
import type { CalendarEventItem } from "../../utils/calendarEvent";
import { toISODate } from "../../utils/calendar";

interface EventAgendaListProps {
  events: CalendarEventItem[];
  cursor: Date;
  onViewAll: () => void;
  selectedDateKey?: string;
  eventTypeFilter?: "all" | "training" | "tournament";
}

interface DayEventGroup {
  dateKey: string;
  dateDisplay: string;
  events: CalendarEventItem[];
  isSelected: boolean;
}

export default function EventAgendaList({
  events,
  cursor,
  onViewAll,
  selectedDateKey,
  eventTypeFilter = "all",
}: EventAgendaListProps) {
  const selectedGroupRef = useRef<HTMLDivElement>(null);

  let filteredEvents = [...events];
  if (eventTypeFilter === "training") {
    filteredEvents = filteredEvents.filter((ev) => ev.type === "training");
  } else if (eventTypeFilter === "tournament") {
    filteredEvents = filteredEvents.filter((ev) => ev.type === "tournament");
  }

  const dayGroups = new Map<string, CalendarEventItem[]>();
  for (const ev of filteredEvents) {
    // Use eventToGridDates to get all dates the event spans (multi-day tournaments)
    const gridDates = eventToGridDates(ev);
    for (const dateKey of gridDates) {
      const existing = dayGroups.get(dateKey) ?? [];
      existing.push(ev);
      dayGroups.set(dateKey, existing);
    }
  }

  const sortedDates = Array.from(dayGroups.keys()).sort();

  const groups: DayEventGroup[] = [];
  for (const dateKey of sortedDates) {
    const evts = dayGroups.get(dateKey)!;
    groups.push({
      dateKey,
      dateDisplay: new Date(dateKey).toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
      }),
      events: evts.sort(sortEventsWithinDay),
      isSelected: selectedDateKey === dateKey,
    });
  }

  const displayGroups =
    selectedDateKey && selectedDateKey !== "all"
      ? groups.filter((g) => g.dateKey === selectedDateKey)
      : groups;

  // Scroll to selected group when selectedDateKey changes
  useEffect(() => {
    if (selectedDateKey && selectedGroupRef.current) {
      selectedGroupRef.current.scrollIntoView({
        behavior: "smooth",
        block: "start",
        inline: "nearest",
      });
    }
  }, [selectedDateKey]);

  return (
    <div className="event-agenda-list" aria-label="Event agenda">
      <div className="agenda-header">
        <span className="agenda-eyebrow">Schedule</span>
        <h3 className="agenda-title">Events</h3>
        {selectedDateKey ? (
          <button
            type="button"
            className="agenda-view-all-btn"
            onClick={onViewAll}
            aria-label="View all events for the month"
          >
            View all events
          </button>
        ) : (
          <button
            type="button"
            className="agenda-view-all-btn"
            onClick={onViewAll}
            aria-label="View all events"
          >
            View all events
          </button>
        )}
      </div>

      {selectedDateKey && selectedDateKey !== "all" ? (
        displayGroups.length > 0 ? null : (
          <p className="agenda-empty-state">
            No events for{" "}
            {selectedDateKey === toISODate(new Date())
              ? "today"
              : new Date(`${selectedDateKey}T00:00:00`).toLocaleDateString(
                  "en-US",
                  { weekday: "long", month: "long", day: "numeric" },
                )}
            .
          </p>
        )
      ) : events.length > 0 ? (
        <p className="agenda-empty-state">
          Showing all events for{" "}
          {cursor.toLocaleDateString("en-US", {
            month: "long",
            year: "numeric",
          })}{" "}
          · {events.length} events
        </p>
      ) : (
        <p className="agenda-empty-state">
          No events scheduled for this month.
        </p>
      )}

      {displayGroups.length === 0 ? null : (
        <div className="agenda-day-groups">
          {groups.map((group) => (
            <div
              key={group.dateKey}
              ref={group.isSelected ? selectedGroupRef : undefined}
              id={`agenda-day-${group.dateKey}`}
              className={`agenda-day-group${group.isSelected ? " selected" : ""}`}
              aria-selected={group.isSelected}
            >
              <div className="agenda-day-header">
                <span className="agenda-day-name">{group.dateDisplay}</span>
                <span className="agenda-day-event-count">
                  {group.events.length} event
                  {group.events.length !== 1 ? "s" : ""}
                </span>
              </div>
              <div className="agenda-event-rows">
                {group.events.map((ev, evIndex) => {
                  const isTraining = ev.type === "training";

                  return (
                    <div
                      key={evIndex}
                      className="agenda-event-row"
                      onClick={() => (window.location.href = ev.href)}
                      role="button"
                      tabIndex={0}
                      aria-label={
                        ev.title +
                        " " +
                        ev.type +
                        ", " +
                        ev.startsAt +
                        ", " +
                        (ev.locationLabel || "no location") +
                        ". Activate to open details."
                      }
                    >
                      <span className="agenda-event-type-icon">
                        {isTraining ? (
                          <span
                            className="icon training-icon"
                            aria-hidden="true"
                          >
                            ●
                          </span>
                        ) : (
                          <span
                            className="icon tournament-icon"
                            aria-hidden="true"
                          >
                            ▲
                          </span>
                        )}
                      </span>
                      <span className="agenda-event-details">
                        <strong className="agenda-event-title">
                          {ev.title}
                        </strong>
                        <span className="agenda-event-time">
                          {ev.startsAt === ev.endsAt
                            ? "All day"
                            : " " +
                              new Date(ev.startsAt).toLocaleTimeString(
                                "en-US",
                                {
                                  hour: "numeric",
                                  minute: "2-digit",
                                },
                              ) +
                              " – " +
                              new Date(ev.endsAt).toLocaleTimeString("en-US", {
                                hour: "numeric",
                                minute: "2-digit",
                              })}
                        </span>
                        {ev.locationLabel && (
                          <span className="agenda-event-location">
                            {ev.locationLabel}
                          </span>
                        )}
                      </span>
                      <span
                        className={`agenda-event-badge ${
                          isTraining
                            ? (ev.source as any).training_series_id
                              ? "agenda-event-badge--recurring"
                              : "agenda-event-badge--scheduled"
                            : (ev.source as any).publication_state ===
                                "cancelled"
                              ? "agenda-event-badge--cancelled"
                              : "agenda-event-badge--active"
                        }`}
                      >
                        {isTraining
                          ? (ev.source as any).training_series_id
                            ? "Recurring"
                            : "Scheduled"
                          : (ev.source as any).publication_state === "cancelled"
                            ? "Cancelled"
                            : "Active"}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
