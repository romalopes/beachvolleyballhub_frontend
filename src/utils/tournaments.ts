import type {
  PaginatedResponse,
  Tournament,
  TournamentFilters,
  TournamentRelationship,
} from "../api";
import { addDays, formatWeekRange, startOfIsoWeek, toISODate } from "./calendar";

export type TournamentView = "calendar" | "list";
export type TournamentRange = "month" | "week";

const FILTER_KEYS = [
  "search", "scope", "organisation_id", "division_scheme", "location",
  "temporal_status", "publication_state", "starts_at", "ends_at",
] as const;

const RELATIONSHIP_KINDS = ["created", "participating", "following"] as const;

function isRelationshipKind(value: string): value is TournamentRelationship {
  return (RELATIONSHIP_KINDS as readonly string[]).includes(value);
}

/**
 * The caller's strongest tie to a tournament, strongest first: a tournament
 * you created and also play in reports "created" — the other ties are implied
 * by it. Guests have no ties, so they get null.
 */
export function tournamentRelationship(
  tournament: Tournament,
  accountId: number | null | undefined,
): TournamentRelationship | null {
  if (accountId != null && tournament.created_by_account_id === accountId) return "created";
  if (tournament.my_participation) return "participating";
  if (tournament.my_following) return "following";
  return null;
}

export function filtersFromSearchParams(params: URLSearchParams): TournamentFilters {
  const filters: TournamentFilters = {};
  for (const key of FILTER_KEYS) {
    const value = params.get(key);
    if (value) Object.assign(filters, { [key]: value });
  }
  const organisationIds = params.get("organisation_ids")?.split(",").filter(Boolean);
  if (organisationIds?.length) {
    filters.organisation_ids = organisationIds;
    delete filters.organisation_id;
  }
  const letterLevels = params.get("letter_levels")?.split(",").filter(Boolean);
  if (letterLevels?.length) filters.letter_levels = letterLevels;
  const divisionNumbers = params.get("division_numbers")?.split(",").map(Number)
    .filter((value) => Number.isInteger(value) && value > 0);
  if (divisionNumbers?.length) filters.division_numbers = divisionNumbers;
  if (params.get("mine") === "1") filters.mine = true; // legacy bookmarked URLs
  const relationship = params.get("relationship")?.split(",").filter(isRelationshipKind);
  if (relationship?.length) {
    filters.relationship = relationship;
    delete filters.mine;
  }
  // A boolean organiser filter, bookmarked the same way `mine` is — outside
  // FILTER_KEYS, which only carries string values.
  if (params.get("following_organisations") === "1") filters.following_organisations = true;
  return filters;
}

export function tournamentSearchParams(
  filters: TournamentFilters,
  view: TournamentView,
  cursor: Date,
  range: TournamentRange = "month",
): URLSearchParams {
  const params = new URLSearchParams();
  for (const key of FILTER_KEYS) {
    if (key === "organisation_id" && filters.organisation_ids?.length) continue;
    const value = filters[key];
    if (value) params.set(key, String(value));
  }
  if (filters.organisation_ids?.length) params.set("organisation_ids", filters.organisation_ids.join(","));
  if (filters.letter_levels?.length) params.set("letter_levels", filters.letter_levels.join(","));
  if (filters.division_numbers?.length) params.set("division_numbers", filters.division_numbers.join(","));
  if (filters.relationship?.length) {
    params.set("relationship", filters.relationship.join(","));
  } else if (filters.mine) {
    // Only when no relationship filter supersedes it — the server reads mine=1
    // as relationship=participating, so emitting both would be redundant.
    params.set("mine", "1");
  }
  if (filters.following_organisations) params.set("following_organisations", "1");
  if (view === "list") params.set("view", view);
  if (range === "week") {
    params.set("range", range);
    params.set("cursor", toISODate(cursor));
  }
  params.set("month", monthKey(cursor));
  return params;
}

export function monthFromSearchParam(value: string | null, fallback = new Date()): Date {
  if (!value || !/^\d{4}-\d{2}$/.test(value)) return new Date(fallback.getFullYear(), fallback.getMonth(), 1);
  const [year, month] = value.split("-").map(Number);
  if (!year || !month || month < 1 || month > 12) return new Date(fallback.getFullYear(), fallback.getMonth(), 1);
  return new Date(year, month - 1, 1);
}

export function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export async function fetchAllTournamentPages(
  filters: TournamentFilters,
  signal: AbortSignal | undefined,
  fetchPage: (pageFilters: TournamentFilters, request?: { signal?: AbortSignal }) => Promise<PaginatedResponse<Tournament>>,
): Promise<Tournament[]> {
  const first = await fetchPage({ ...filters, page: 1, per_page: 100 }, { signal });
  const pages = Array.from({ length: Math.max(0, first.meta.total_pages - 1) }, (_, index) => index + 2);
  const remaining = await Promise.all(pages.map((page) => fetchPage({ ...filters, page, per_page: 100 }, { signal })));
  return [first, ...remaining].flatMap((response) => response.data);
}

function zonedDateKey(iso: string, timezone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(iso));
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function addDateKeyDay(key: string, offset: number): string {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + offset)).toISOString().slice(0, 10);
}

/** Calendar day keys in the tournament's declared timezone, inclusive at both ends. */
export function tournamentDayKeys(tournament: Tournament): string[] {
  const start = zonedDateKey(tournament.starts_at, tournament.timezone);
  const end = zonedDateKey(tournament.ends_at, tournament.timezone);
  const keys: string[] = [];
  for (let key = start; key <= end; key = addDateKeyDay(key, 1)) keys.push(key);
  return keys;
}

export function tournamentsByDay(tournaments: Tournament[]): Map<string, Tournament[]> {
  const grouped = new Map<string, Tournament[]>();
  tournaments.forEach((tournament) => tournamentDayKeys(tournament).forEach((key) => {
    const events = grouped.get(key) ?? [];
    events.push(tournament);
    grouped.set(key, events);
  }));
  return grouped;
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

/**
 * A calendar week (Monday-Sunday) of tournaments, mirroring the training
 * list's week groups.
 */
export interface TournamentWeekGroup {
  /** Local YYYY-MM-DD key of the week's Monday. */
  key: string;
  /** Monday of the week, at local midnight. */
  start: Date;
  /** Sunday of the week, at local midnight. */
  end: Date;
  /** Heading shown above the week's cards, e.g. "Week from Sep 7 to Sep 13". */
  label: string;
  /** Tournaments starting in this week, ordered by start time. */
  tournaments: Tournament[];
}

/**
 * The local calendar day of a tournament's start, in its own timezone, at
 * local midnight. Multi-day tournaments therefore land in the week of their
 * first day.
 */
export function tournamentLocalStart(tournament: Tournament): Date {
  const parts = zonedDateKey(tournament.starts_at, tournament.timezone).split("-");
  return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
}

/**
 * Group tournaments into calendar weeks (Monday-Sunday) for the list view.
 * Weeks are returned oldest first, tournaments inside a week are ordered by
 * start time, and weeks without tournaments are omitted.
 */
export function tournamentsByWeek(tournaments: Tournament[]): TournamentWeekGroup[] {
  const sorted = [...tournaments].sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const groups = new Map<string, TournamentWeekGroup>();

  for (const tournament of sorted) {
    const start = startOfIsoWeek(tournamentLocalStart(tournament));
    const key = toISODate(start);
    let group = groups.get(key);
    if (!group) {
      const end = addDays(start, 6);
      group = {
        key,
        start,
        end,
        label: formatWeekRange(start, end),
        tournaments: [],
      };
      groups.set(key, group);
    }
    group.tournaments.push(tournament);
  }

  return [...groups.values()].sort((a, b) => a.key.localeCompare(b.key));
}

import type { TrainingSession } from "../api";

/**
 * Fetch the training sessions for the given filters.
 *
 * `/training_sessions` returns a bare `TrainingSession[]` (it has no page /
 * per_page parameters and no paginated envelope — see `api.trainingSessions`),
 * so this is a single request. It used to page over `response.meta.total_pages`
 * as if the endpoint returned a `PaginatedResponse`; `meta` was undefined on
 * every real response, which threw before the Training and Schedule pages could
 * render. The `fetchPage` argument is kept so callers can pass the API function
 * directly and tests can stub it.
 */
export async function fetchAllTrainingSessions(
  filters: {
    starts_at_from?: string;
    starts_at_to?: string;
    status?: string;
    mine?: boolean;
    training_series_id?: number;
    organisation?: string;
  },
  signal: AbortSignal | undefined,
  fetchPage: (pageFilters: any, request?: { signal?: AbortSignal }) => Promise<any>,
): Promise<TrainingSession[]> {
  const response = await fetchPage(filters, { signal });
  return Array.isArray(response) ? response : (response?.data ?? []);
}
