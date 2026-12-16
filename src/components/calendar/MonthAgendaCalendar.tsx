import { useState, useEffect, useMemo } from "react";
import CompactMonthGrid from "./CompactMonthGrid";
import EventAgendaList from "./EventAgendaList";
import { toISODate, monthGridDays, addMonths } from "../../utils/calendar";
import {
  eventOverlapsSelectedDay,
  groupAgendaByDisplayDate,
  sortEventsWithinDay,
} from "../../utils/calendarEvent";
import type { CalendarEventItem } from "../../utils/calendarEvent";

interface MonthAgendaCalendarProps {
  cursor?: Date;
  events: CalendarEventItem[];
  onDaySelect?: (dateKey: string) => void;
  onViewAll?: () => void;
  /** Fired when the user navigates months via the calendar's own toolbar. */
  onCursorChange?: (date: Date) => void;
  onRangeChange?: (range: "month" | "week") => void;
  showMyTournaments?: boolean;
  showMyTraining?: boolean;
  localEventRadius?: "all" | "25km";
  onLocalEventRadiusChange?: (value: "all" | "25km") => void;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  range?: "month" | "week";
  selectedDateKey?: string;
  eventTypeFilter?: "all" | "training" | "tournament";
  showAllEvents?: boolean;
  className?: string;
}

export default function MonthAgendaCalendar({
  cursor: initialCursor,
  events: initialEvents,
  onDaySelect,
  onViewAll,
  onCursorChange,
  onRangeChange: _onRangeChange,
  showMyTournaments = false,
  showMyTraining = false,
  localEventRadius: _localEventRadius = "all",
  onLocalEventRadiusChange: _onLocalEventRadiusChange,
  range: _range = "month",
  eventTypeFilter: _eventTypeFilter = "all",
  className = "",
}: MonthAgendaCalendarProps) {
  const [cursor, setCursor] = useState(initialCursor || new Date());
  const [selectedDateKey, setSelectedDateKey] = useState<string | undefined>(
    undefined,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [agendaError, setAgendaError] = useState<string | null>(null);
  const [events, setEvents] = useState<CalendarEventItem[]>(
    initialEvents || [],
  );

  // Keep the internal cursor in sync when the parent supplies a new cursor
  // prop (e.g. URL-driven navigation). Compared by time value so a parent
  // re-render with an equivalent date never triggers a state update loop.
  useEffect(() => {
    if (initialCursor && initialCursor.getTime() !== cursor.getTime()) {
      setCursor(initialCursor);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCursor]);

  // Filter events by eventTypeFilter if provided
  const filteredEvents = useMemo(() => {
    const baseEvents = initialEvents.length > 0 ? initialEvents : events;
    if (!_eventTypeFilter || _eventTypeFilter === "all") {
      return baseEvents;
    }
    return baseEvents.filter((ev) => ev.type === _eventTypeFilter);
  }, [initialEvents, events, _eventTypeFilter]);

  // Compute the days for the month grid
  const days = useMemo(() => monthGridDays(cursor), [cursor]);
  const today = new Date();

  // Load events effect (if not provided via props)
  useEffect(() => {
    setIsLoading(true);
    setAgendaError(null);

    const loadEvents = async () => {
      try {
        // If we have initial events from props, use those; otherwise fetch
        let loadedEvents: CalendarEventItem[] = [];

        if (initialEvents && initialEvents.length > 0) {
          loadedEvents = initialEvents;
        } else {
          // Fetch tournaments and training sessions for the displayed month
          const year = cursor.getFullYear();
          const month = cursor.getMonth() + 1;
          const startDate = `${year}-${month.toString().padStart(2, "0")}-01`;
          const endDate = `${year}-${(month + 1)
            .toString()
            .padStart(2, "0")}-01`; // exclusive end

          // Fetch tournaments for this month
          const tournamentFilters: any = {
            publication_state: "active",
            starts_at: startDate,
            ends_at: endDate,
          };
          if (!showMyTournaments) {
            tournamentFilters.mine = "1"; // default: all tournaments
          }

          // Training sessions for same month
          const trainingFilters: any = {
            starts_at_from: startDate,
            starts_at_to: endDate,
            status: "scheduled",
          };
          if (!showMyTraining) {
            trainingFilters.mine = "1";
          }

          // In a full implementation, we'd fetch both and adapt them
          // For now, use a placeholder approach
          loadedEvents = [];
        }

        setEvents(loadedEvents);
        setIsLoading(false);
      } catch (err) {
        setAgendaError(
          err instanceof Error ? err.message : "Unable to load events.",
        );
        setIsLoading(false);
      }
    };

    loadEvents();
  }, [cursor, initialEvents, showMyTournaments, showMyTraining]);

  // Compute month grid markers
  useMemo(() => {
    return days.map((day) => {
      const dateKey = toISODate(day);
      const isOutsideMonth = day.getMonth() !== cursor.getMonth();
      const isToday = !isOutsideMonth && day.getDate() === today.getDate();

      const overlapping = (filteredEvents || []).filter((ev) =>
        eventOverlapsSelectedDay(ev, dateKey),
      );
      const trainingOverlapping = overlapping.filter(
        (ev) => ev.type === "training",
      );
      const tournamentOverlapping = overlapping.filter(
        (ev) => ev.type === "tournament",
      );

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
      } as {
        date: Date;
        dateKey: string;
        isOutsideMonth: boolean;
        isToday: boolean;
        isSelected: boolean;
        eventCount: number;
        trainingCount: number;
        tournamentCount: number;
        eventIds: string[];
      };
    });
  }, [cursor, filteredEvents, selectedDateKey]);

  // Compute agenda groups
  useMemo(() => {
    if (!filteredEvents || filteredEvents.length === 0) return [];
    return groupAgendaByDisplayDate(filteredEvents, cursor);
  }, [filteredEvents, cursor]);

  // Handle day click
  const handleDayClick = (dateKey: string) => {
    setSelectedDateKey(dateKey);
    onDaySelect?.(dateKey);
  };

  // Handle view all
  const handleViewAll = () => {
    setSelectedDateKey("all");
    onViewAll?.();
  };

  // Navigation handlers
  const prevMonth = () => {
    const next = addMonths(cursor, -1);
    setCursor(next);
    setSelectedDateKey(undefined);
    onCursorChange?.(next);
  };
  const nextMonth = () => {
    const next = addMonths(cursor, 1);
    setCursor(next);
    setSelectedDateKey(undefined);
    onCursorChange?.(next);
  };
  const todayBtn = () => {
    const next = new Date();
    setCursor(next);
    setSelectedDateKey(undefined);
    onCursorChange?.(next);
  };

  return (
    <div className={`month-agenda-calendar ${className}`} aria-label="Month agenda calendar">
      <div className="month-agenda-toolbar">
        <button
          type="button"
          className="nav-btn"
          onClick={prevMonth}
          aria-label="Previous month"
        >
          ←
        </button>
        <span className="month-title">
          {cursor.toLocaleDateString("en-US", {
            month: "long",
            year: "numeric",
          })}
        </span>
        <button
          type="button"
          className="nav-btn"
          onClick={nextMonth}
          aria-label="Next month"
        >
          →
        </button>
        <button
          type="button"
          className="nav-btn today-btn"
          onClick={todayBtn}
          aria-label="Go to today"
        >
          Today
        </button>
      </div>

      <div className="month-agenda-body">
        <aside className="month-agenda-calendar-pane" aria-label="Calendar">
          <CompactMonthGrid
            cursor={cursor}
            events={filteredEvents || []}
            onDayClick={handleDayClick}
            selectedDateKey={selectedDateKey}
          />
        </aside>

        <main className="month-agenda-agenda-pane" aria-label="Events">
          {isLoading ? (
            <p className="loading-state">Loading upcoming events…</p>
          ) : agendaError ? (
            <p className="error-state" role="alert">
              Upcoming events are temporarily unavailable. {agendaError}
            </p>
          ) : selectedDateKey === "all" ? (
            <EventAgendaList
              events={filteredEvents || []}
              cursor={cursor}
              onViewAll={handleViewAll}
              selectedDateKey="all"
              eventTypeFilter={_eventTypeFilter}
            />
          ) : selectedDateKey ? (
            <EventAgendaList
              events={filteredEvents || []}
              cursor={cursor}
              onViewAll={handleViewAll}
              selectedDateKey={selectedDateKey}
              eventTypeFilter={_eventTypeFilter}
            />
          ) : filteredEvents.length === 0 ? (
            <p className="agenda-empty-state">
              No events scheduled for{" "}
              {cursor.toLocaleDateString("en-US", {
                month: "long",
                year: "numeric",
              })}
              .
            </p>
          ) : (
            // Mirror the Home agenda: with no specific day selected, show the
            // full list of events for the displayed range instead of a bare
            // empty-state message.
            <EventAgendaList
              events={filteredEvents || []}
              cursor={cursor}
              onViewAll={handleViewAll}
              selectedDateKey={undefined}
              eventTypeFilter={_eventTypeFilter}
            />
          )}
        </main>
      </div>
    </div>
  );
}
