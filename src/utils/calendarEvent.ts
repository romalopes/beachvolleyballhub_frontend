import type { TrainingSession, Tournament } from "../api";
import { toISODate } from "./calendar";

export type CalendarEventType = "training" | "tournament";

export interface CalendarEventItem {
  id: string;
  type: CalendarEventType;
  title: string;
  startsAt: string;
  endsAt: string;
  timeZone?: string | null;
  allDay?: boolean;
  locationLabel?: string | null;
  href: string;
  status?: string | null;
  badges?: string[];
  source: TrainingSession | Tournament;
}

export function adaptTrainingSession(session: TrainingSession): CalendarEventItem {
  const location = session.canonical_location?.name ?? session.location;
  const locationDetail = session.location_detail ?? undefined;

  let locationLabel: string | null = null;
  if (location) {
    locationLabel = location;
    if (locationDetail) locationLabel += " · " + locationDetail;
  }

  return {
    id: "training:" + session.id,
    type: "training",
    title: session.title,
    startsAt: session.starts_at,
    endsAt: session.ends_at,
    timeZone: undefined,
    allDay: false,
    locationLabel,
    href: "/training/" + session.id,
    status: session.status,
    badges: undefined,
    source: session,
  };
}

export function adaptTournament(tournament: Tournament): CalendarEventItem {
  const timeZone = tournament.timezone;
  const location = tournament.location?.name ?? tournament.location_name ?? undefined;
  const locationDetail = tournament.location_detail ?? undefined;

  let locationLabel: string | null = null;
  if (location) {
    locationLabel = location;
    if (locationDetail) locationLabel += " · " + locationDetail;
  }

  return {
    id: "tournament:" + tournament.id,
    type: "tournament",
    title: tournament.name,
    startsAt: tournament.starts_at,
    endsAt: tournament.ends_at,
    timeZone,
    allDay: tournament.all_day,
    locationLabel,
    href: "/tournaments/" + tournament.slug,
    status: tournament.publication_state,
    badges: undefined,
    source: tournament,
  };
}

export function eventToCalendarDate(event: CalendarEventItem): string {
  if (event.type === "tournament" && event.timeZone) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: event.timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date(event.startsAt));
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    return values.year + "-" + values.month + "-" + values.day;
  }
  return toISODate(new Date(event.startsAt));
}
/** Determine all month-grid dates occupied by an event.
 * - Training: single start date.
 * - Multi-day tournament: every local date from start through end (inclusive).
 * - Single-day tournament: just that day. */
export function eventToGridDates(event: CalendarEventItem): string[] {
  if (event.type === "training") {
    return [eventToCalendarDate(event)];
  }
  // Tournament: replicate tournamentDayKeys logic returning ISO date strings
  const startKey = eventToCalendarDate(event);
  const [startYear, startMonth, startDay] = startKey.split("-").map(Number);

  const keys: string[] = [];
  let current = new Date(Date.UTC(startYear, startMonth - 1, startDay));
  const endYear = new Date(Date.UTC(
    Number(event.endsAt.slice(0, 4)),
    Number(event.endsAt.slice(5, 7)) - 1,
    Number(event.endsAt.slice(8, 10))
  ));

  while (current <= endYear) {
    const keyStr = current.getFullYear() + "-" + String(current.getMonth() + 1).padStart(2, "0") + "-" + String(current.getDate()).padStart(2, "0");
    keys.push(keyStr);
    current = new Date(current);
    current.setUTCDate(current.getUTCDate() + 1);
  }
  return keys;
}

/** Determine whether an event overlaps the displayed month. */
export function eventOverlapsMonth(event: CalendarEventItem, cursor: Date): boolean {
  const gridDates = eventToGridDates(event);
  const monthStart = cursor.getMonth() + 1; // Intl months 1-12
  const monthYear = cursor.getFullYear();
  return gridDates.some((key) => {
    const [y, m] = key.split("-").map(Number);
    return y === monthYear && m === monthStart;
  });
}

/** Determine whether an event overlaps a selected day. */
export function eventOverlapsSelectedDay(event: CalendarEventItem, selectedKey: string): boolean {
  const gridDates = eventToGridDates(event);
  return gridDates.includes(selectedKey);
}

/** Group month agenda rows by a single display date.
 * Multi-day tournaments appear once (under start date if in displayed month,
 * otherwise under the month's first date with "Ongoing" badge).
 * Training + single-day tournaments appear on their start date. */
export function groupAgendaByDisplayDate(
  events: CalendarEventItem[],
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _cursor: Date // reserved for future month-boundary logic
): Map<string, CalendarEventItem[]> {
  const grouped = new Map<string, CalendarEventItem[]>();

  for (const event of events) {
    if (event.type === "training") {
      const dk = eventToCalendarDate(event);
      const existing = grouped.get(dk) ?? [];
      existing.push(event);
      grouped.set(dk, existing);
    } else if (event.type === "tournament") {
      const gridDates = eventToGridDates(event);
      // Multi-day tournament (more than one grid date)
      if (gridDates.length > 1) {
        const startDate = gridDates[0];
        const existing = grouped.get(startDate) ?? [];
        const ongoingEvent = {
          ...event,
          badges: [...(event.badges ?? []), "Ongoing"],
        };
        existing.push(ongoingEvent);
        grouped.set(startDate, existing);
      } else {
        // Single-day tournament
        const dk = gridDates[0];
        const existing = grouped.get(dk) ?? [];
        existing.push(event);
        grouped.set(dk, existing);
      }
    }
  }
  return grouped;
}

/** Sort events within a day deterministically. */
export function sortEventsWithinDay(
  left: CalendarEventItem,
  right: CalendarEventItem
): number {
  const startCompare = left.startsAt.localeCompare(right.startsAt);
  if (startCompare !== 0) return startCompare;
  const typeOrder: Record<CalendarEventType, number> = { training: 1, tournament: 2 };
  const typeCompare = (typeOrder[left.type] ?? 0) - (typeOrder[right.type] ?? 0);
  if (typeCompare !== 0) return typeCompare;
  return left.id.localeCompare(right.id);
}