import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import MonthAgendaCalendar from "./MonthAgendaCalendar";
import type { CalendarEventItem } from "../../utils/calendarEvent";

/** Event rows are router links now, so the calendar needs a router in scope. */
const renderCalendar = (ui: React.ReactElement) =>
  render(<MemoryRouter>{ui}</MemoryRouter>);

function tournamentOn(date: string, title: string): CalendarEventItem {
  return {
    id: `tournament:${date}`,
    type: "tournament",
    title,
    startsAt: `${date}T00:00:00.000Z`,
    endsAt: `${date}T00:00:00.000Z`,
    timeZone: "Australia/Sydney",
    allDay: true,
    locationLabel: "Manly Beach",
    href: `/tournaments/${date}`,
    status: "active",
    badges: undefined,
    source: {} as CalendarEventItem["source"],
  };
}

const decemberCursor = new Date(2026, 11, 1); // December 2026 (local)

describe("MonthAgendaCalendar month navigation", () => {
  it("notifies the parent when navigating to the next month", async () => {
    const user = userEvent.setup();
    const onCursorChange = vi.fn();

    renderCalendar(
      <MonthAgendaCalendar
        cursor={decemberCursor}
        events={[tournamentOn("2026-12-12", "NSW Championships")]}
        onCursorChange={onCursorChange}
      />,
    );

    expect(screen.getByText("December 2026")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Next month" }));

    expect(screen.getByText("January 2027")).toBeInTheDocument();
    expect(onCursorChange).toHaveBeenCalledTimes(1);
    const next = onCursorChange.mock.calls[0][0] as Date;
    expect(next.getFullYear()).toBe(2027);
    expect(next.getMonth()).toBe(0);
  });

  it("shows the new month's events after the parent refetches on navigation", () => {
    const { rerender } = renderCalendar(
      <MonthAgendaCalendar
        cursor={decemberCursor}
        events={[tournamentOn("2026-12-12", "NSW Championships")]}
        onCursorChange={vi.fn()}
      />,
    );

    expect(screen.getByText("NSW Championships")).toBeInTheDocument();

    // Parent reacts to onCursorChange: updates cursor and fetches January events.
    rerender(
      <MemoryRouter>
        <MonthAgendaCalendar
          cursor={new Date(2027, 0, 1)}
          events={[tournamentOn("2027-01-09", "Sandstorm QBVT January")]}
          onCursorChange={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText("January 2027")).toBeInTheDocument();
    expect(screen.getByText("Sandstorm QBVT January")).toBeInTheDocument();
    expect(screen.queryByText("NSW Championships")).not.toBeInTheDocument();
  });
});
