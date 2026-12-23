import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import EventAgendaList from "./EventAgendaList";
import type { CalendarEventItem } from "../../utils/calendarEvent";
import { toISODate } from "../../utils/calendar";

/** Event rows are now real router links, so the list needs a router in scope. */
const renderList = (ui: React.ReactElement) =>
  render(<MemoryRouter>{ui}</MemoryRouter>);

function tournamentOn(date: string): CalendarEventItem {
  return {
    id: `tournament:${date}`,
    type: "tournament",
    title: "Maroubra Summer Mixed #4",
    startsAt: `${date}T00:00:00.000Z`,
    endsAt: `${date}T00:00:00.000Z`,
    timeZone: "Australia/Sydney",
    allDay: true,
    locationLabel: "Maroubra Beach",
    href: "/tournaments/maroubra-summer-mixed-4",
    status: "active",
    badges: undefined,
    source: {} as CalendarEventItem["source"],
  };
}

const cursor = new Date(2026, 11, 1); // December 2026 (local)
const events = [tournamentOn("2026-12-12")];

describe("EventAgendaList status messaging", () => {
  it("shows the month summary instead of an empty state when no day is selected", () => {
    renderList(
      <EventAgendaList events={events} cursor={cursor} onViewAll={vi.fn()} />,
    );

    expect(
      screen.getByText("Showing all events for December 2026 · 1 events"),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("No events scheduled for this month."),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Saturday, December 12")).toBeInTheDocument();
  });

  it("keeps the day groups visible for the view-all state", () => {
    renderList(
      <EventAgendaList
        events={events}
        cursor={cursor}
        onViewAll={vi.fn()}
        selectedDateKey="all"
      />,
    );

    expect(
      screen.getByText("Showing all events for December 2026 · 1 events"),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("No events scheduled for this month."),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Saturday, December 12")).toBeInTheDocument();
  });

  it("shows the empty state once when there are no events at all", () => {
    render(
      <EventAgendaList events={[]} cursor={cursor} onViewAll={vi.fn()} />,
    );

    expect(
      screen.getAllByText("No events scheduled for this month."),
    ).toHaveLength(1);
  });

  it("names the selected day (not the month) when that day has no events", () => {
    // Pick a day that has no events and is never "today" on the test machine.
    const day = new Date();
    day.setDate(day.getDate() + 5);
    if (toISODate(day) === "2026-12-12") day.setDate(day.getDate() + 1);
    const selectedKey = toISODate(day);
    const expectedLabel = new Date(
      `${selectedKey}T00:00:00`,
    ).toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
    });

    render(
      <EventAgendaList
        events={events}
        cursor={cursor}
        onViewAll={vi.fn()}
        selectedDateKey={selectedKey}
      />,
    );

    expect(
      screen.getByText(`No events for ${expectedLabel}.`),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("No events scheduled for this month."),
    ).not.toBeInTheDocument();
  });

  it("says 'today' when today has no events", () => {
    render(
      <EventAgendaList
        events={events}
        cursor={cursor}
        onViewAll={vi.fn()}
        selectedDateKey={toISODate(new Date())}
      />,
    );

    expect(screen.getByText("No events for today.")).toBeInTheDocument();
  });
});
