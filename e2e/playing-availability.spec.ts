import { expect, test, type Page, type Route } from "@playwright/test";
import { startApp } from "./helpers";

/**
 * Playing Availability E2E (Phases 8–9 interactions, IDENTITY-293).
 *
 * Unlike the existing specs — which drive the real Rails API and need a seeded
 * backend — this spec **route-mocks every /api/v1 call**, exercising the real
 * SPA in real Chromium against the feature's exact API contract. It covers
 * what jsdom cannot: real mouse drag painting, real viewport media queries
 * (day view), and the request bodies the page actually sends.
 *
 * Run: `npx playwright test e2e/playing-availability.spec.ts`
 * (starts the Vite dev server itself; Rails is not required).
 */

const GROUP_PATH = "/groups/sydney--manly/availability";

const SUMMARY = {
  id: 1,
  title: "Tuesday night crew",
  description: null,
  status: "open",
  status_label: "Open",
  owner_type: "group",
  owner: { id: 5, name: "Manly", slug: "manly" },
  starts_on: "2025-12-29",
  open_until_date: null,
  timezone: "Australia/Sydney",
  slot_minutes: 60,
  window: { starts: "07:00", ends: "09:00" },
  max_participants: null,
  participants_count: 0,
  is_full: false,
  can_edit: false,
  is_participant: false,
  created_by: { account_id: 1, name: "Robin Lopes" },
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

const ME = {
  id: 1,
  name: "Robin Lopes",
  email_address: "robin@example.com",
  roles: ["player"],
};

function slot(slotDate: string, startsAt: string, endsAt: string, label: string, mine = false) {
  return {
    slot_date: slotDate,
    starts_at: startsAt,
    ends_at: endsAt,
    time_label: label,
    end_label: `${label.slice(0, 2)}${String(Number(label.slice(3)) + 1).padStart(2, "0")}`,
    count: mine ? 1 : 0,
    mine,
    available: mine ? [{ account_id: 1, name: "Robin Lopes" }] : [],
  };
}

/** Australia/Sydney is UTC+11 in January: 07:00 local is 20:00Z the day before. */
function addDaysIso(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** The real API snaps any requested date to its week's Monday (monday-of). */
function mondayOf(iso: string): string {
  const weekday = new Date(`${iso}T00:00:00Z`).getUTCDay(); // 0 Sun … 6 Sat
  return addDaysIso(iso, weekday === 0 ? -6 : 1 - weekday);
}

function slotsFor(weekStart: string, minePattern: string[] = []) {
  if (weekStart === "2025-12-29") {
    // The previous week: the caller had marked Monday 07:00 only.
    return [slot("2025-12-29", "2025-12-28T20:00:00Z", "2025-12-28T21:00:00Z", "07:00", true)];
  }
  const monday = weekStart;
  const tuesday = addDaysIso(monday, 1);
  const eve = addDaysIso(monday, -1);
  return [
    slot(monday, `${eve}T20:00:00Z`, `${eve}T21:00:00Z`, "07:00", minePattern.includes("mon-07")),
    slot(monday, `${eve}T21:00:00Z`, `${eve}T22:00:00Z`, "08:00", minePattern.includes("mon-08")),
    slot(tuesday, `${monday}T20:00:00Z`, `${monday}T21:00:00Z`, "07:00", minePattern.includes("tue-07")),
  ];
}

function weekPayload(week: string, minePattern: string[] = [], overrides: Record<string, unknown> = {}) {
  const marked = slotsFor(week, minePattern).filter((candidate) => candidate.mine);
  return {
    ...SUMMARY,
    week: { start: week, end: week },
    slots: slotsFor(week, minePattern),
    participants_count: marked.length,
    is_participant: marked.length > 0,
    // Overrides win: a test simulating a full schedule must keep its counts.
    ...overrides,
  };
}

/** Maps an echoed selection back to this spec's mine-pattern keys. */
function patternOf(body: { slots: Array<{ slot_date: string; starts_at: string }> }): string[] {
  return body.slots.map((chosen) => {
    if (chosen.slot_date === "2026-01-06") return "tue-07";
    return chosen.starts_at.endsWith("21:00:00Z") ? "mon-08" : "mon-07";
  });
}

/**
 * Mocks the /api/v1 surface the feature and app shell touch. Returns a handle
 * exposing the availability PUT bodies the page actually sent.
 */
function mockAvailabilityApi(page: Page, scheduleOverrides: Record<string, unknown> = {}) {
  const putBodies: Array<{ week: string; slots: Array<{ slot_date: string; starts_at: string }> }> = [];
  const weekRequests: Array<string | null> = [];

  async function handle(route: Route) {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();
    const json = (data: unknown) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(data) });

    if (path.endsWith("/test_access")) return json({ authenticated: true });
    if (path === "/api/v1/me") return json(ME);
    if (/\/api\/v1\/groups\/[^/]+\/playing_schedules$/.test(path)) {
      return json({ playing_schedules: [{ ...SUMMARY, ...scheduleOverrides }] });
    }
    if (/\/api\/v1\/playing_schedules\/1$/.test(path) && method === "GET") {
      // Mimic the real API exactly: the requested date is snapped to its
      // week's Monday (so a client that navigates to a non-Monday silently
      // lands back on the same week — the regression this catches).
      const requested = url.searchParams.get("week");
      weekRequests.push(requested);
      const week = requested ? mondayOf(requested) : "2026-01-05";
      return json({
        playing_schedule: weekPayload(week, [], scheduleOverrides),
      });
    }
    if (/\/api\/v1\/playing_schedules\/1\/availability/.test(path) && method === "PUT") {
      const body = JSON.parse(request.postData() ?? "{}") as {
        week: string;
        slots: Array<{ slot_date: string; starts_at: string }>;
      };
      putBodies.push(body);
      // Echo the saved selection back, the way the API re-derives the week.
      return json({
        playing_schedule: weekPayload(body.week, patternOf(body), {
          participants_count: 1,
          is_participant: true,
        }),
      });
    }
    return json([]);
  }

  void page.route("**/api/v1/**", handle);
  return { putBodies, weekRequests };
}

/**
 * Freezes "today" at noon UTC on the fixture week's Monday, so the page's
 * mondayOf() resolves to 2026-01-05 regardless of the runner's timezone or the
 * real date. Only the no-arg `new Date()` and `Date.now()` are fixed —
 * constructing with arguments (ISO parsing, per-weekday pattern matching)
 * stays real, which is what broke under `page.clock.setFixedTime`: freezing
 * every Date made the page's in-flight fetches never settle.
 */
async function openAvailability(page: Page, mobile = false) {
  await page.addInitScript(() => {
    const FIXED = new Date("2026-01-05T12:00:00Z").getTime();
    const RealDate = Date;
    const FakeDate = function FakeDate(this: unknown, ...args: unknown[]) {
      if (args.length === 0) return new RealDate(FIXED);
      return new (RealDate as unknown as new (...a: unknown[]) => Date)(...args);
    } as unknown as DateConstructor;
    FakeDate.prototype = RealDate.prototype;
    FakeDate.now = () => FIXED;
    FakeDate.parse = RealDate.parse;
    FakeDate.UTC = RealDate.UTC;
    window.Date = FakeDate;
  });
  if (mobile) await page.setViewportSize({ width: 390, height: 844 });
  await startApp(page, { path: GROUP_PATH });
}

test.describe("Playing availability (mocked API)", () => {
  test("renders the schedule list and the weekly grid", async ({ page }) => {
    mockAvailabilityApi(page);
    await openAvailability(page);

    await expect(page.getByRole("heading", { name: "Playing availability" })).toBeVisible();
    await expect(page.getByText("Tuesday night crew")).toBeVisible();

    // Two distinct days in the payload, one column each (plus the Time header).
    await expect(page.getByRole("columnheader").filter({ hasText: /Jan/ })).toHaveCount(2);
    await expect(page.getByRole("gridcell", { name: /— not marked/i }).first()).toBeVisible();
    await expect(page.locator(".pa-participants")).toContainText("0 participants");
    // The fixture week is the week the clock was frozen on.
    await expect(page.locator(".pa-week-label")).toContainText("Jan 5");
  });

  test("navigates weeks and always requests the target week's Monday", async ({ page }) => {
    const api = mockAvailabilityApi(page);
    await openAvailability(page);

    // Next: the target must be a Monday, or the API snaps the request back and
    // the page shows the same week again (the "Next week does nothing" defect).
    await page.getByRole("button", { name: "Next week →" }).click();
    await expect(page.locator(".pa-week-label")).toContainText("Jan 12");
    expect(api.weekRequests.at(-1)).toBe("2026-01-12");

    await page.getByRole("button", { name: /Previous week/ }).click();
    await expect(page.locator(".pa-week-label")).toContainText("Jan 5");
    expect(api.weekRequests.at(-1)).toBe("2026-01-05");

    await page.getByRole("button", { name: "This week", exact: true }).click();
    await expect(page.locator(".pa-week-label")).toContainText("Jan 5");
    expect(api.weekRequests.at(-1)).toBe("2026-01-05");
  });

  test("drag-paints a range and saves the exact slots through PUT", async ({ page }) => {
    const api = mockAvailabilityApi(page);
    await openAvailability(page);

    // Start the stroke on the unmarked Tuesday cell and paint onto Monday 08:00.
    const tuesday = page.getByRole("gridcell", { name: /Tuesday/ });
    await tuesday.hover();
    await page.mouse.down();
    const mondayEight = page.getByRole("gridcell", { name: /Monday.*08:00/ });
    await mondayEight.hover();
    await page.mouse.up();

    await expect(tuesday).toHaveAttribute("aria-pressed", "true");
    await expect(mondayEight).toHaveAttribute("aria-pressed", "true");

    await page.getByRole("button", { name: "Save availability" }).click();
    await expect(page.getByText("Availability saved.")).toBeVisible();

    // The PUT carried the exact selected slots for the displayed week.
    expect(api.putBodies).toHaveLength(1);
    expect(api.putBodies[0].week).toBe("2026-01-05");
    const dates = api.putBodies[0].slots.map((entry) => entry.slot_date).sort();
    expect(dates).toEqual(["2026-01-05", "2026-01-06"]);

    // The grid re-rendered from the echo: counts and ownership are server data.
    await expect(page.locator(".pa-participants")).toContainText("1 participants");
  });

  test("shows the full-schedule banner and disables the grid for non-participants", async ({ page }) => {
    mockAvailabilityApi(page, {
      max_participants: 1,
      participants_count: 1,
      is_full: true,
      is_participant: false,
    });
    await openAvailability(page);

    const banner = page.getByText(/Schedule is full \(1 \/ 1 participants\)/);
    await expect(banner).toBeVisible();
    await expect(banner).toContainText("when someone withdraws");

    // Read-only for a non-participant: the API's decision, mirrored by the UI.
    await expect(page.getByRole("gridcell").first()).toBeDisabled();
    await expect(page.getByRole("button", { name: "Save availability" })).toHaveCount(0);
  });

  test("switches to the per-day timetable on a narrow viewport", async ({ page }) => {
    mockAvailabilityApi(page);
    await openAvailability(page, true);

    await expect(page.getByRole("tablist", { name: /day of the week/i })).toBeVisible();
    const tabs = page.getByRole("tab");
    await expect(tabs).toHaveCount(2);

    // Only Monday's cells initially; switching shows Tuesday's single cell.
    await expect(page.getByRole("gridcell", { name: /Tuesday/ })).toHaveCount(0);
    await tabs.nth(1).click();
    await expect(page.getByRole("gridcell", { name: /Tuesday/ })).toHaveCount(1);
  });

  test("copies last week's pattern into the current week", async ({ page }) => {
    const api = mockAvailabilityApi(page);
    await openAvailability(page);

    await page.getByRole("button", { name: "Copy last week" }).click();
    await expect(page.getByText(/Copied last week's availability/)).toBeVisible();

    // Monday 07:00 was last week's only marking — it is now pre-selected.
    const mondaySeven = page.getByRole("gridcell", { name: /Monday.*07:00/ });
    await expect(mondaySeven).toHaveAttribute("aria-pressed", "true");
    const mondayEight = page.getByRole("gridcell", { name: /Monday.*08:00/ });
    await expect(mondayEight).toHaveAttribute("aria-pressed", "false");

    await page.getByRole("button", { name: "Save availability" }).click();
    await expect(page.getByText("Availability saved.")).toBeVisible();
    expect(api.putBodies[0].slots).toHaveLength(1);
    expect(api.putBodies[0].slots[0].slot_date).toBe("2026-01-05");
  });
});