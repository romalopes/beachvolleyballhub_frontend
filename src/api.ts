// API base URL:
//   - In development via Vite proxy:  falls back to "/api/v1"
//   - On Vercel / deployed:           set VITE_API_BASE_URL (e.g. "https://api.example.com/api/v1")
// Base URL of the JSON API. Exported so the health-check runner can issue
// raw requests (it needs status codes + payloads, not throwing helpers).
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "/api/v1";

// ---------- Private test-access gate ----------
// While the Rails API has TEST_ACCESS_PASSWORD configured, every request must
// carry a signed test-access token in the X-Test-Access-Token header. The
// token is exchanged for the password at /test_access (server-side check) and
// stored in sessionStorage — never the password itself, never localStorage.
export const TEST_ACCESS_TOKEN_KEY = "bvb_test_access_token";

export function getTestAccessToken(): string | null {
  try {
    return sessionStorage.getItem(TEST_ACCESS_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setTestAccessToken(token: string | null): void {
  try {
    if (token) sessionStorage.setItem(TEST_ACCESS_TOKEN_KEY, token);
    else sessionStorage.removeItem(TEST_ACCESS_TOKEN_KEY);
  } catch {
    // Storage may be unavailable (private mode); access just won't persist
    // across refreshes.
  }
}

export function clearTestAccessToken(): void {
  setTestAccessToken(null);
}

import { DirectUpload } from "@rails/activestorage";
import type { DrillDefinition } from "./components/drill/definition";

// ---------- API error types ----------
/**
 * Thrown when the API responds 4xx/5xx with a `{ errors: string[] }` body
 * (Rails' standard validation-error shape). Carries the raw messages so callers
 * can map them into structured issues instead of only showing a joined string.
 */
export class ApiValidationError extends Error {
  readonly errors: string[];

  constructor(errors: string[]) {
    super(errors.join(". "));
    this.name = "ApiValidationError";
    this.errors = errors;
  }
}

// ---------- API token (bearer auth for cross-origin SPA) ----------
const TOKEN_KEY = "bvb_api_token";

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Storage may be unavailable (private mode). Auth still works for the session.
  }
}

// Raw bearer token for the health-check runner. The Authorization header is
// redacted before display.
export function getApiToken(): string | null {
  return getToken();
}

export interface HealthDetailed {
  status: string;
  service: string;
  database: string;
  environment: string;
  version: string;
  timestamp: string;
  database_details: Record<string, string | number | boolean | null>;
  server: Record<string, string | number | boolean | null>;
  endpoint: Record<string, string | number | boolean | null>;
  counts: Record<string, number>;
}

export interface WeatherForecastDay {
  date: string;
  max_temp_c: number;
  min_temp_c: number;
  average_temp_c: number;
  condition: string;
  icon_url: string;
  rain_chance_percent: number | null;
  max_wind_kph: number | null;
  max_wind_direction: string | null;
}

export interface WeatherForecastHour {
  time: string;
  time_epoch: number;
  temperature_c: number | null;
  feels_like_c: number | null;
  condition: string | null;
  condition_code?: number | null;
  icon_url: string | null;
  rain_chance_percent: number | null;
  wind_kph: number | null;
  wind_gust_kph: number | null;
  wind_degree?: number | null;
  wind_direction: string | null;
  humidity_percent?: number | null;
  uv_index?: number | null;
  precipitation_mm?: number | null;
  /** Playing-suitability assessment for this hour, computed by the API. */
  volleyball?: WeatherVolleyball | null;
}

export interface WeatherCurrent {
  temperature_c: number | null;
  feels_like_c: number | null;
  condition: string | null;
  condition_code: number | null;
  wind_kph: number | null;
  wind_gust_kph: number | null;
  wind_degree: number | null;
  wind_direction: string | null;
  humidity_percent: number | null;
  uv_index: number | null;
  precipitation_mm: number | null;
  /**
   * Only present on shared snapshots whose conditions were taken from an
   * hourly forecast entry; `/weather` current conditions do not include it.
   */
  rain_chance_percent?: number | null;
  icon_url: string | null;
}

export interface WeatherVolleyball {
  score: number | null;
  label: string;
  advice: string[];
  warnings: string[];
  safety_override: boolean;
  outside_comfort_range: boolean;
  comfort_range_violations: WeatherComfortRangeViolation[];
}

/** A single measured factor that falls outside its configured comfort range. */
export interface WeatherComfortRangeViolation {
  factor: "temperature" | "wind" | "rain" | "uv" | "humidity";
  value: number;
  unit: "°C" | "km/h" | "%" | "index";
  limit_type: "minimum" | "maximum";
  limit: number;
  /** How the measured value was resolved (optional for factors without a discriminator). */
  measurement?: "feels_like" | "air_temperature" | "rain_chance" | "precipitation_estimate";
}

export interface WeatherResponse {
  forecast: WeatherForecastDay[];
  hourly: WeatherForecastHour[];
  current: WeatherCurrent | null;
  location: {
    latitude: number;
    longitude: number;
    timezone: string | null;
  };
  updated_at: string | null;
  stale: boolean;
  volleyball: WeatherVolleyball | null;
  attribution: {
    name: string;
    url: string;
  };
}

export interface GeocodeResponse {
  latitude: number;
  longitude: number;
  formatted_address: string | null;
  locality: string | null;
  administrative_area: string | null;
  country_code: string | null;
}

function authHeaders(
  extra: Record<string, string> = {},
): Record<string, string> {
  const token = getToken();
  const headers: Record<string, string> = { ...extra };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  // Private test-access gate: attach the signed token issued by
  // /test_access (no-op when absent — e.g. gate disabled).
  const testToken = getTestAccessToken();
  if (testToken) headers["X-Test-Access-Token"] = testToken;
  return headers;
}

/** Shape of the API's gate rejection body (see TestAccess concern). */
export interface TestAccessErrorBody {
  authenticated: false;
  error: string;
  code?: string;
}

export type MergeConflictDetail =
  | { session_id: number; session_name: string }
  | {
      session_id: number;
      session_name: string;
      source_inclusion: string;
      canonical_inclusion: string;
    }
  | { consolidation_id: number; consolidation_name: string };

export type MergeConflict = {
  type:
    | "training_session_participants"
    | "assessment_session_participants"
    | "ranking_consolidation_rows"
    | "player_coaches";
  auto_resolved: boolean;
  details: MergeConflictDetail[];
};

function throwApiError(status: number, data: unknown, fallback: string): Error {
  if (Array.isArray((data as { errors?: string[] })?.errors)) {
    return new ApiValidationError((data as { errors: string[] }).errors);
  }
  if ((data as { error?: string })?.error) {
    const err = new Error((data as { error: string }).error) as Error & {
      status?: number;
      code?: string;
      blockers?: string[];
      conflicts?: MergeConflict[];
    };
    err.status = status;
    err.code = (data as { code?: string })?.code;
    const blockers = (data as { blockers?: unknown })?.blockers;
    if (
      Array.isArray(blockers) &&
      blockers.every((item) => typeof item === "string")
    ) {
      err.blockers = blockers;
    }
    const conflicts = (data as { conflicts?: unknown })?.conflicts;
    if (Array.isArray(conflicts)) {
      err.conflicts = conflicts as MergeConflict[];
    }
    return err;
  }
  const err = new Error(fallback) as Error & { status?: number };
  err.status = status;
  return err;
}

async function fetchAPI<T>(endpoint: string, init: RequestInit = {}): Promise<T> {
  const defaultHeaders = init.body instanceof FormData
    ? authHeaders()
    : authHeaders({ "Content-Type": "application/json" });
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    headers: defaultHeaders,
    ...init,
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    if (
      response.status === 401 &&
      (data as TestAccessErrorBody)?.code === "test_access_required"
    ) {
      clearTestAccessToken();
      if (!window.location.pathname.startsWith("/test-access")) {
        window.location.assign("/test-access?expired=1");
      }
    }
    throw throwApiError(response.status, data, `API Error: ${response.status}`);
  }
  return response.json();
}

function normalizePaginatedResponse<T>(
  response: T[] | PaginatedResponse<T>,
): PaginatedResponse<T> {
  if (Array.isArray(response)) {
    return {
      data: response,
      meta: {
        page: 1,
        per_page: response.length,
        total: response.length,
        total_pages: 1,
      },
    };
  }
  return response;
}

export interface Discipline {
  id: number;
  name: string;
  slug: string;
}

export interface DisciplineCustom {
  id: number;
  name: string;
  visibility: "shared" | "private";
  created_by?: { id: number; name: string } | null;
}

/** Progress of the Analysis the team creates for an approved request. */
export interface AnalysisRequestAnalysis {
  id: number;
  title: string;
  status: "draft" | "published" | "archived";
  /** Content is readable only once shared/completed. */
  available: boolean;
  percent: number;
  steps: Array<{ key: string; label: string; done: boolean; current: boolean }>;
  video_count: number;
  comment_count: number;
  summary: string | null;
  videos: Array<{
    id: number;
    title: string | null;
    source_type: string;
    /** Request video this analysis video was copied from. */
    request_video_id?: number | null;
    external_url: string | null;
    embed_url: string | null;
    playback_url: string | null;
  }>;
  comments: Array<{
    id: number;
    body: string;
    created_at: string;
    author: { id: number; name: string };
  }>;
}

/** One analysis request row (IDENTITY-265). Detail responses add videos,
 * messages, deliverables and — for staff only — internal notes and the
 * submitter's contact details. */
/**
 * An assessment session linked to an analysis request as a deliverable.
 * Deliberately shallow (title/status/date): submitters and guests never get
 * assessment-session internals through this payload.
 */
export interface RequestAssessmentSession {
  id: number;
  title: string;
  status: string;
  date: string | null;
  public_slug?: string;
}

export interface AnalysisRequestRecord {
  id: number;
  reference: string;
  title: string;
  description: string | null;
  package_key: string | null;
  price_cents: number;
  price_aud: string;
  workflow_status: string;
  payment_status: string;
  submitted_at: string | null;
  accepted_at: string | null;
  completed_at: string | null;
  assigned_coach: { id: number; display_name: string | null } | null;
  account_id?: number | null;
  guest_name?: string | null;
  guest_email?: string | null;
  submitter_email?: string | null;
  guest_access_token?: string | null;
  videos?: Array<{
    id: number;
    source_type: string;
    position: number;
    external_url?: string | null;
    video_id?: number | null;
    file_url: string | null;
    video?: { id: number; title: string | null } | null;
  }>;
  messages?: Array<{
    id: number;
    body: string;
    from_submitter: boolean;
    internal: boolean;
    created_at: string;
    author?: { id: number; name: string } | null;
  }>;
  deliverables?: Array<{
    id: number;
    title: string;
    file_url: string | null;
    created_at: string;
  }>;
  /** Assessment sessions linked as deliverables (title/status/date only). */
  assessment_sessions?: RequestAssessmentSession[];
  internal_notes?: Array<{
    id: number;
    body: string;
    created_at: string;
    author: { id: number; name: string };
  }>;
  /** Staff-only: invoices issued against this request. */
  invoices?: AnalysisRequestInvoiceRecord[];
  /** Linked analysis progress (and content once shared). */
  analysis?: AnalysisRequestAnalysis | null;
}

/** One conversation message (IDENTITY-265). */
export interface AnalysisRequestMessageRecord {
  id: number;
  body: string;
  from_submitter: boolean;
  internal: boolean;
  created_at: string;
  author?: { id: number; name: string } | null;
}

export interface AnalysisRequestListMeta {
  current_page: number;
  per_page: number;
  total_pages: number;
  total_count: number;
}

/** One row of the invoice ledger (`/admin/invoices`). */
export interface AnalysisRequestInvoiceRecord {
  id: number;
  number: string;
  amount_cents: number;
  amount_aud: string;
  currency: string;
  status: "pending" | "sent" | "paid" | "overdue" | "cancelled" | "refunded";
  external_reference: string | null;
  sent_at: string | null;
  paid_at: string | null;
  emailed_at: string | null;
  created_at: string;
  analysis_request?: {
    id: number;
    reference: string;
    title: string;
    workflow_status: string;
    payment_status: string;
  };
  submitter?: { name: string | null; email: string | null };
}

export interface InvoiceLedger {
  data: AnalysisRequestInvoiceRecord[];
  meta: AnalysisRequestListMeta;
  totals: { count: number; amount_cents: number; amount_aud: string };
}

export interface InvoiceFilters {
  status?: string;
  q?: string;
  /** ISO date (YYYY-MM-DD); filters on the invoice issue date. */
  from?: string;
  to?: string;
  overdueOnly?: boolean;
  page?: number;
  per_page?: number;
    sort?: "created_at" | "updated_at" | "title";
    direction?: "asc" | "desc";
}

/** Guest view of an analysis request (IDENTITY-265), fetched with the secure
 * token from the confirmation email. Internal notes are never included. */
export interface GuestAnalysisRequest {
  id: number;
  reference: string;
  title: string;
  description: string | null;
  package_key: string | null;
  price_cents: number;
  price_aud: string;
  workflow_status: string;
  payment_status: string;
  submitted_at: string | null;
  accepted_at: string | null;
  completed_at: string | null;
  guest_name?: string | null;
  guest_email?: string | null;
  videos: Array<{
    id: number;
    source_type: string;
    external_url?: string | null;
    file_url?: string | null;
    video?: { id: number; title: string | null } | null;
  }>;
  deliverables: Array<{ id: number; title: string; file_url: string | null }>,
  /** Assessment sessions linked as deliverables (title/status/date only). */
  assessment_sessions?: RequestAssessmentSession[];
  messages: Array<{
    id: number;
    body: string;
    from_submitter: boolean;
    internal: boolean;
    created_at: string;
  }>;
  /** Progress of the analysis; content appears once the team shares it. */
  analysis?: AnalysisRequestAnalysis | null;
}

export interface AnalysisPackage {
  id?: number;
  key: string;
  name: string;
  description: string;
  price_cents: number;
  price_aud: string;
  max_videos: number;
  max_duration_minutes: number;
  includes_annotated_video: boolean;
  includes_written_report: boolean;
  includes_assessment: boolean;
  includes_consultation: boolean;
  turnaround_days: number;
  active?: boolean;
  position?: number;
  created_at?: string;
  updated_at?: string;
}

export type AssessmentDefinitionStatus = "draft" | "active" | "archived";
export type AssessmentCategorySource = "discipline" | "custom_discipline";

export interface AssessmentCategory {
  id: number;
  discipline_id: number | null;
  discipline_custom_id: number | null;
  source_type: AssessmentCategorySource;
  label: string;
  weight: number;
  position: number;
  discipline?: Discipline | null;
  discipline_custom?: { id: number; name: string; visibility: string } | null;
}

export interface AssessmentDefinition {
  id: number;
  name: string;
  description: string | null;
  status: AssessmentDefinitionStatus;
  created_by_id: number | null;
  created_by?: { id: number; name: string } | null;
  created_at: string;
  updated_at: string;
  total_weight: number;
  remaining_weight: number;
  weights_balanced: boolean;
  /** A recorded result quotes this configuration, so it is frozen (D7). */
  referenced: boolean;
  /**
   * What points at this definition. Wider than `referenced`: a session or ranking
   * can quote a definition with no results recorded, and that still blocks a hard
   * delete. Counts are absent on older payloads, hence the partials.
   */
  usage_counts?: {
    assessments: number;
    assessment_sessions: number;
    ranking_consolidations: number;
  };
  in_use?: boolean;
  /** Whether a hard delete would be accepted. Gates the delete button. */
  deletable?: boolean;
  /** Human-readable blockers, e.g. "2 assessment session(s)". */
  usage_summary?: string;
  archivable?: boolean;
  restorable?: boolean;
  assessment_categories: AssessmentCategory[];
}

export interface AssessmentDefinitionInput {
  name: string;
  description?: string | null;
  status: AssessmentDefinitionStatus;
  assessment_categories_attributes: Array<{
    id?: number;
    discipline_id?: number | null;
    discipline_custom_id?: number | null;
    weight: number;
    position: number;
    _destroy?: boolean;
  }>;
}

export interface Skill {
  id: number;
  title: string;
  slug: string;
  description: string | null;
  discipline_id: number;
  discipline?: Discipline;
  /** Who may see the skill. Defaults to `shared` on the API. */
  visibility?: ContentVisibility;
  /** Publication state. Defaults to `published` on the API. */
  status?: CatalogueStatus;
  /** Owner of the skill; drives the UI edit affordance (API re-checks). */
  created_by_id?: number | null;
  video_references?: VideoReference[];
}

/** Content visibility: who may see a record. Only `shared` is public. */
export type ContentVisibility = "shared" | "private" | "unlisted";

/**
 * Catalogue/media publication state. Only `published` records are returned by
 * the public endpoints; `draft` and `archived` stay out of public queries.
 * The API enforces this server-side.
 */
export type CatalogueStatus = "draft" | "published" | "archived";

/** Drill visibility: who may see it. Only `shared` + `published` is public. */
export type DrillVisibility = "shared" | "private" | "unlisted";

/**
 * Drill publication lifecycle. Only `published` drills with `shared`
 * visibility are returned by the public endpoints; `draft`, `submitted`,
 * `archived`, and `rejected` stay out of public queries. The API enforces
 * this server-side — the frontend must never assume a drill is public.
 */
export type DrillStatus = "draft" | "submitted" | "published" | "archived" | "rejected";

export interface Drill {
  id: number;
  title: string;
  slug: string;
  setup_instructions: string;
  training_stage: "warmup" | "beginning" | "middle" | "end" | null;
  difficulty_level: "beginner" | "intermediate" | "advanced" | null;
  min_players: number | null;
  max_players: number | null;
  ideal_num_players: number | null;
  /** Who may see the drill. Defaults to `shared` on the API. */
  visibility?: DrillVisibility;
  /** Publication state. Defaults to `draft` on the API. */
  status?: DrillStatus;
  /** Set by the API when a drill transitions to `published`. */
  published_at?: string | null;
  /** Owner of the drill; drives the UI edit affordance (API re-checks). */
  created_by_id?: number | null;
  definition?: DrillDefinition | null;
  /** Present on list payloads: true when a renderable visual definition exists. */
  has_definition?: boolean;
  skills?: Skill[];
  video_references?: VideoReference[];
}

/** A reusable external video (provider + normalized identity), see README. */
export interface Video {
  id: number;
  title: string | null;
  description?: string | null;
  provider: string;
  source_url: string;
  thumbnail_url: string | null;
  duration_seconds: number | null;
  provider_label: string;
  /** Owner of the Video row; drives who may edit/delete it in the UI. */
  created_by_id?: number | null;
  /** Who may see the video. Defaults to `shared` on the API. */
  visibility?: ContentVisibility;
  /** Publication state. Defaults to `published` on the API. */
  status?: CatalogueStatus;
  /** Videos belong to at most one discipline; null means "Uncategorized". */
  video_category?: VideoCategory | null;
  video_tags?: VideoTag[];
}

/** Row of GET /videos — a video plus its playback/usage summary. */
export interface VideoSummary extends Video {
  can_embed: boolean;
  embed_url: string | null;
  external_url: string;
  reference_count: number;
}

/** Video category for grouping videos in the library. */
export interface VideoCategory {
  id: number;
  name: string;
  slug: string;
  description?: string | null;
  position: number;
  video_count?: number;
  created_at: string;
  updated_at: string;
}

/** Reusable tag for videos. */
export interface VideoTag {
  id: number;
  name: string;
  /** Admin-curated drag-and-drop order (app-managed, never edited directly).
   *  Optional on the frontend type: the API always returns it for persisted
   *  records, but mock/test fixtures and in-flight objects may omit it.
   */
  position?: number;
  video_count?: number;
  created_at: string;
  updated_at: string;
}

/** How a Video is used by a Drill/Skill: relevance window, text, order. */
export interface VideoReference {
  id: number;
  start_seconds: number | null;
  end_seconds: number | null;
  title: string | null;
  description: string | null;
  position: number;
  can_embed: boolean;
  embed_url: string | null;
  external_url: string;
  video: Video;
}

export interface VideoReferenceInput {
  video_id?: number;
  video?: { source_url: string; title?: string; description?: string };
  start_seconds?: number | null;
  end_seconds?: number | null;
  title?: string;
  description?: string;
  position?: number;
}

/** Which resource a video reference is attached to (API path segment). */
export type VideoReferenceTarget = "drills" | "skills" | "training_sessions";

/**
 * Payload for creating/updating a standalone library Video.
 * `video_tag_ids` replaces the full tag set when present; omit it to leave the
 * tags untouched (the backend only syncs tags when the key is sent).
 */
export interface VideoInput {
  source_url?: string;
  title?: string | null;
  description?: string | null;
  video_category_id?: number | null;
  video_tag_ids?: number[];
}

export type TrainingSessionStatus =
  | "draft"
  | "scheduled"
  | "cancelled"
  | "completed";

export interface TrainingFocusSkill {
  id: number;
  title: string;
  slug: string;
  description: string | null;
  discipline?: Discipline;
}

export interface TrainingFocus {
  id: number;
  skill_id: number | null;
  custom_focus: string | null;
  description: string | null;
  position: number;
  label?: string;
  skill?: TrainingFocusSkill | null;
}

export interface TrainingSessionDrillRow {
  id: number;
  drill_id: number;
  position: number;
  duration_minutes: number | null;
  notes: string | null;
  drill?: Drill;
}

/**
 * Who may see a training session. `shared` is the normal case: the session is
 * part of the published schedule. `private` narrows it to the people who run
 * trainings (coaches/curators/admins) — used for one-to-one work, rehab blocks
 * and anything that should not appear in a player's calendar.
 */
export type TrainingSessionVisibility = "shared" | "private";

export interface Court {
  id: number;
  location_id: number;
  name: string;
  latitude: string | number | null;
  longitude: string | number | null;
  access_instructions: string | null;
  status: "active" | "archived";
}

export interface Location {
  id: number;
  name: string;
  slug?: string | null;
  location_type: "beach" | "sports_venue" | "park" | "indoor" | "club" | "other";
  /** Curator/Admin classification: recognised as a place to play. */
  is_place_to_play?: boolean;
  formatted_address: string | null;
  locality: string | null;
  administrative_area: string | null;
  country_code: string | null;
  country?: CountryRef | null;
  timezone: string | null;
  latitude: string | number | null;
  longitude: string | number | null;
  status: "active" | "archived" | "merged";
  verification_status: "proposed" | "verified" | "rejected";
  geocoding_status: "not_requested" | "pending" | "resolved" | "failed" | "manual";
  coordinate_source: string | null;
  map_url: string | null;
  courts?: Court[];
  /** Organisations linked to this location via organisation_locations. */
  organisations?: OrganisationSummary[];
  /** Organisations that have this location as their default. */
  default_organisations?: OrganisationSummary[];
  proposed_by_account_id?: number | null;
  verified_by_account_id?: number | null;
  verified_at?: string | null;
  archived_at?: string | null;
  merged_into_id?: number | null;
  can_edit?: boolean;
}

export type LocationType = Location["location_type"];

/**
 * Account-owned personal location assignment (Origin, Base, Current).
 */
export interface AccountLocation {
  id: number;
  role: "origin" | "base" | "current";
  visibility: "public" | "friends" | "private";
  ended_at: string | null;
  created_at: string;
  location: Location;
}

/**
 * Input for creating/updating an account location.
 */
export interface AccountLocationInput {
  role: "origin" | "base" | "current";
  location_id: number;
  visibility?: "public" | "friends" | "private";
}

/**
 * A verified location attached to an organisation.
 *
 * The attachment is a row of its own (`OrganisationLocation`) so one venue can
 * serve several organisations, and so an organisation's note about a venue is
 * kept apart from the venue itself. `association_id` identifies that row —
 * it is what a detach addresses — and is deliberately not the location id.
 */
export interface OrganisationLocation extends Location {
  /** The attachment's id, not the location's. */
  association_id: number;
  notes: string | null;
  /** Whether this is the organisation's default location. */
  default: boolean;
}

export interface LocationInput {
  name: string;
  location_type: LocationType;
  formatted_address?: string | null;
  locality?: string | null;
  administrative_area?: string | null;
  country_code?: string | null;
  country_id?: number | null;
  timezone?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  /** Oversight-only lifecycle status. Ignored by the server for ordinary users. */
  status?: "active" | "archived" | "merged";
  /** Oversight-only verification status. Ignored by the server for ordinary users. */
  verification_status?: "proposed" | "verified" | "rejected";
  /**
   * Oversight-only classification. Ignored by the server for ordinary users.
   */
  is_place_to_play?: boolean;
  /**
   * When set, the new venue is linked to this organisation at creation — its
   * members can see and schedule it while it awaits verification. Only
   * officers (owner/administrator) of the organisation may propose for it.
   */
  organisation_id?: number | null;
}

/**
 * Where a participant stands. The backend keeps the state machine
 * (`invited → confirmed → attended|absent`, with `declined` as the opt-out), so
 * the UI only labels and colours these values.
 */
export type ParticipantStatus =
  | "invited"
  | "confirmed"
  | "declined"
  | "attended"
  | "absent";

/** Person fields exposed on a serialized participant. */
export interface ParticipantPerson {
  id: number;
  first_name: string;
  last_name: string | null;
  email: string | null;
  phone: string | null;
}

export interface ParticipantPlayerProfile {
  id: number;
  preferred_position: string | null;
  preferred_function?: string | null;
  self_reported_level: string | null;
  person?: ParticipantPerson;
}

export interface TrainingSessionParticipant {
  id: number;
  player_profile_id: number;
  status: ParticipantStatus;
  notes: string | null;
  /** Server-computed display name (present on serialized rows). */
  player_name?: string;
  /** true when the player has an Account, false for a staff-recorded profile. */
  account_connected?: boolean;
  /** Published and stakeholder-visible assessments recorded during this session. */
  assessments?: Assessment[];
  player_profile?: ParticipantPlayerProfile;
}

/**
 * A participant row submitted with a training session (nested attributes).
 *
 * Either `player_profile_id` names an existing player, or `person` records a
 * player who has no account yet — the server then creates Person +
 * PlayerProfile (creation_source: "coach_created") and links them, without an
 * Account. `_destroy` removes a row.
 */
export interface TrainingSessionParticipantInput {
  id?: number;
  player_profile_id?: number;
  status?: ParticipantStatus;
  notes?: string | null;
  _destroy?: boolean;
  person?: {
    first_name: string;
    last_name?: string | null;
    email?: string | null;
    phone?: string | null;
    date_of_birth?: string | null;
  };
}
export type AssessmentStatus = "draft" | "active" | "withdrawn";
export type AssessmentScale = "one_to_five" | "one_to_ten" | "one_to_hundred";

export interface AssessmentCategoryScore {
  id: number;
  assessment_category_id: number;
  label: string;
  source_type: "discipline" | "custom_discipline";
  weight: number;
  score: number | null;
  reported_value: number | null;
  scale: AssessmentScale;
  score_label: string;
  ten_scale: number | null;
  five_scale: number | null;
  notes: string | null;
}

export interface Assessment {
  id: number;
  player_profile_id: number;
  player_profile?: {
    id: number;
    display_name: string;
    account_name: string | null;
  };
  coach_profile_id: number;
  coach_profile?: {
    id: number;
    display_name: string;
    account_name: string | null;
  };
  /** Responsible CoachProfile display name. */
  coach_name?: string | null;
  /** Linked account name, when the responsible CoachProfile belongs to an account. */
  coach_account_name?: string | null;
  assessment_definition_id?: number | null;
  assessment_definition?: AssessmentDefinition | null;
  assessment_session_id?: number | null;
  assessment_session?: {
    id: number;
    name: string | null;
    scheduled_on: string | null;
    public_slug?: string;
  } | null;
  /** Stable session identity fields for assessment catalogue rows. */
  assessment_session_name?: string | null;
  assessment_session_scheduled_on?: string | null;
  assessment_category_scores?: AssessmentCategoryScore[];
  discipline_scores?: AssessmentCategoryScore[];
  discipline_id: number | null;
  custom_discipline: string | null;
  training_session_id: number | null;
  score: number | null;
  reported_value: number | null;
  scale?: AssessmentScale | null;
  notes: string | null;
  status: AssessmentStatus;
  created_at: string;
  updated_at: string;
  discipline_label: string;
  ten_scale: number | null;
  five_scale: number | null;
  score_label: string;
  status_label: string;
  created_by: ProfileOwner | null;
  discipline: Discipline | null;
}

export interface AssessmentInput {
  player_profile_id: number;
  coach_profile_id?: number | null;
  assessment_definition_id?: number | null;
  discipline_id?: number | null;
  custom_discipline?: string | null;
  training_session_id?: number | null;
  value?: number | null;
  scale?: AssessmentScale;
  status?: AssessmentStatus;
  notes?: string | null;
  assessment_category_scores_attributes?: Array<{
    id?: number;
    assessment_category_id?: number | null;
    value?: number | null;
    scale?: AssessmentScale;
    notes?: string | null;
  }>;
}

export type AssessmentUpdateInput = Partial<
  Omit<AssessmentInput, "player_profile_id">
>;
export interface AssessmentFilters {
  player_id?: number;
  coach_id?: number;
  discipline_id?: number;
  training_session_id?: number;
  status?: AssessmentStatus;
  mine?: boolean;
  page?: number;
  per_page?: number;
    sort?: "created_at" | "updated_at" | "title";
    direction?: "asc" | "desc";
}

export type AssessmentSessionStatus = "draft" | "published" | "withdrawn";

export type AssessmentSessionVisibility = "public" | "unlisted" | "internal" | "private";
export type AssessmentSessionInclusion = "included" | "excluded";

export interface AssessmentSessionDiscipline {
  id: number;
  label: string;
  weight: number;
  position: number;
}

export interface AssessmentSessionDefinition {
  id: number;
  name: string;
  status: AssessmentDefinitionStatus;
  assessment_categories: AssessmentSessionDiscipline[];
}

export interface AssessmentSessionDisciplineScore {
  assessment_category_id: number;
  /** The coach's own typed entry, on `scale`. Null when the cell was left blank. */
  reported_value: number | null;
  scale: AssessmentScale;
  /** The canonical 0-100 value after conversion through `scale`. */
  score: number | null;
}

// ---------- Groups (Phase A / D23) ----------

/**
 * A named roster ("U19 squad"). A group is a *selection aid* only: membership
 * carries no authorization and no attendance, so nothing about a group changes
 * what a coach may schedule. The lifecycle is archive-not-delete, and the
 * visibility switch is presentation, never access control.
 */
export type GroupStatus = "active" | "archived";
export type GroupVisibility = "shared" | "private";

export interface Group {
  can_edit?: boolean;
  can_archive?: boolean;
  /** Server-authorized owner/admin/curator deletion. */
  can_delete?: boolean;
  id: number;
  name: string;
  slug: string;
  description: string | null;
  status: GroupStatus;
  status_label: string;
  visibility: GroupVisibility;
  /**
   * The join policy: when true a self-service `join` records a `pending` request
   * for the owner's review instead of an active roster row. Open (false) joins
   * immediately. Archived groups accept neither.
   */
  requires_approval: boolean;
  /** Same value as `requires_approval`, named as the question it answers. */
  approval_required: boolean;
  default_location?: Location | null;
  /**
   * The venue a session for this group starts from: the group's own default
   * if it has one, otherwise the parent organisation's. Null when neither is
   * set — the server resolves the fallback, so the client never has to
   * reimplement "group default, else organisation default".
   */
  effective_default_location?: Location | null;
  /** Whether the caller may decide a pending join request (owner/curator/admin). */
  can_approve_members: boolean;
  /** The signed-in account's own non-ended roster row, when present. */
  my_membership?: { id: number; status: GroupMember["status"]; role: GroupMember["role"] } | null;
  /** Roster size, so a picker can label a squad without loading its members. */
  player_count: number;
  /**
   * The organisation this group belongs to — plan §10's "people who share an
   * Organisation". `null` for a group placed before it was recorded, and until an
   * administrator places it.
   */
  organisation: { id: number; name: string; slug?: string } | null;
  /** Who runs it, from the membership rather than from `created_by`. */
  owner: {
    id: number;
    account_id?: number | null;
    person_id?: number | null;
    name: string | null;
  } | null;
  created_by: { id: number; name: string } | null;
  created_at: string;
  updated_at: string;
}

export interface GroupMember {
  /** The GroupMembership id (not the person id). */
  id: number;
  /** Account when the subject is (or has been claimed by) one. */
  account_id?: number | null;
  /** Polymorphic subject actually rostered. */
  memberable_type?: "Account" | "PlayerProfile" | "CoachProfile" | null;
  memberable_id?: number | null;
  /** Person key, only present for backfilled rows — prefer memberable/account. */
  person_id: number | null;
  name: string | null;
  /**
   * Present only when this person has registered as a player. A squad may hold a
   * coach, a parent or a volunteer, and these are legitimately null for them.
   */
  player_profile_id: number | null;
  self_reported_level: string | null;
  preferred_function?: string | null;
  preferred_position: string | null;
  email: string | null;
  role: "owner" | "coach" | "member";
  /**
   * `pending` is a self-service join request awaiting review; it grants nothing
   * until an approver activates it. `ended` rows are kept as history (§2.5).
   */
  status: "pending" | "active" | "ended";
  joined_at: string | null;
  /** Set only when the membership ended (§2.5). */
  left_at: string | null;
}

/** `show` returns the summary plus the roster rows. */
export interface GroupDetail extends Group {
  members: GroupMember[];
}

export interface GroupInput {
  name: string;
  description?: string | null;
  visibility?: GroupVisibility;
  status?: GroupStatus;
  /**
   * The organisation the group belongs to. Optional, but the server refuses to
   * create it for an organisation the caller is not an active member of.
   */
  organisation_id?: number | null;
  /** Join policy. Omit to leave unchanged on an edit. */
  requires_approval?: boolean;
  default_location_id?: number | null;
}

export interface AssessmentSessionRankingRow {
  player_profile_id: number;
  player_name: string;
  /** The linked account name, when the profile is claimed by an account; null for a profile-only player. */
  account_name?: string | null;
  assessment_id?: number | null;
  overall_score: number | null;
  rank: number | null;
  missing_discipline_ids: number[];
  /** The per-discipline entries behind `overall_score`; empty when unscored. */
  discipline_scores?: AssessmentSessionDisciplineScore[];
  status?: string;
  missing_reason?: string | null;
}

export interface AssessmentSessionRankingPayload {
  ranking: AssessmentSessionRankingRow[];
  incomplete: AssessmentSessionRankingRow[];
  excluded: AssessmentSessionRankingRow[];
}

export interface AssessmentSessionParticipant {
  id: number;
  player_profile_id: number;
  player_name: string;
  /** The linked account's name, when the profile is claimed by an account; null for a staff-recorded profile-only player. */
  account_name?: string | null;
  inclusion: AssessmentSessionInclusion;
  missing_reason?: string | null;
  result?: AssessmentSessionRankingRow;
}

/**
 * A hierarchical organisational context: a federation, a state body, a club.
 * `parent_organisation_id` builds an unbounded tree — nothing assumes a fixed
 * number of tiers — and `organisation_type` is a label only, never something
 * behaviour branches on.
 */
export type OrganisationType =
  | "international_federation"
  | "national_federation"
  | "state_federation"
  | "club"
  | "academy"
  | "school"
  | "association"
  | "other";

/** Lightweight organisation summary for embedding in other payloads. */
export interface OrganisationSummary {
  id: number;
  name: string;
  slug: string;
  acronym: string | null;
  organisation_type: OrganisationType;
  status: 'active' | 'archived';
}

/**
 * One person's membership of one organisation.
 *
 * The `status` is a lifecycle, not a mood: `pending` means an invitation nobody has
 * accepted, which is the only state that can be withdrawn outright. Ending a real
 * member's membership is `ended` and the row survives, because a historical
 * assessment has to remain explicable by the membership that existed at the time.
 */
export interface OrganisationMembership {
  id: number;
  organisation_id: number;
  account_id?: number | null;
  /** Polymorphic subject actually rostered — stable key for group picking. */
  memberable_type?: "Account" | "PlayerProfile" | "CoachProfile";
  memberable_id?: number;
  member_type?: "Account" | "PlayerProfile" | "CoachProfile";
  member_id?: number;
  display_name?: string | null;
  person_id?: number | null;
  person_name?: string | null;
  role: OrganisationMembershipRole;
  role_label: string;
  status: "pending" | "active" | "suspended" | "ended";
  status_label: string;
  joined_at: string | null;
  left_at: string | null;
  /** Whether this person may run the organisation's roster. */
  manages: boolean;
  organisation?: { id: number; name: string; slug?: string };
  created_at: string;
  updated_at: string;
}

export type OrganisationMembershipRole =
  | "owner"
  | "administrator"
  | "coach"
  | "member";

export interface OrganisationMembershipList {
  organisation: { id: number; name: string; slug?: string };
  data: OrganisationMembership[];
}

export type OrganisationMemberableType =
  | "Account"
  | "PlayerProfile"
  | "CoachProfile";

export interface OrganisationMemberCandidate {
  id: string;
  memberable_type: OrganisationMemberableType;
  memberable_id: number;
  account_id: number | null;
  player_profile_id: number | null;
  coach_profile_id: number | null;
  display_name: string;
  member_type_label: string;
  account_status: string;
}

export interface OrganisationMemberInput {
  account_id?: number;
  memberable_type?: OrganisationMemberableType;
  memberable_id?: number;
  player_profile_id?: number;
  coach_profile_id?: number;
  role?: OrganisationMembershipRole;
  status?: string;
}

/** Outcome of leaving or withdrawing: the row survives only for a real departure. */
export interface OrganisationMembershipEnded {
  removed: boolean;
  person_id?: number;
  membership?: OrganisationMembership;
  message?: string;
}

/** The directory bucket an organisation renders in (issue #288). */
export type OrganisationClassification = "official" | "independent" | "other";

export interface Organisation {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  /**
   * Short display form ("FIVB"), or null. Preferred over initials derived from the
   * name: "Fédération Internationale de Volleyball" would otherwise fall back to
   * "FÉ".
   */
  acronym: string | null;
  organisation_type: OrganisationType;
  status: "active" | "archived";
  status_label: string;
  /** Public website URL, or null when not set. */
  website: string | null;
  parent_organisation_id: number | null;
  parent_organisation: { id: number; name: string; slug: string } | null;
  /** Immediate children only; the full subtree is deliberately not inlined. */
  child_count: number;
  /** Tiers above this organisation, 0 for a root. */
  depth: number;
  /** Absolute URL, or null when no logo is attached. */
  logo_url: string | null;
  logo_attached: boolean;
  /** Number of active members directly belonging to this organisation. */
  member_count: number;
  /** Number of active groups directly belonging to this organisation. */
  group_count: number;
  /**
   * Locality of the organisation's default location (e.g. "Sydney"), returned
   * top-level by the lightweight tree endpoint (`?tree=1`) so search can match it
   * directly; the full `default_location` object is returned by the detail
   * endpoint.
   */
  locality: string | null;
  /**
   * Directory bucket (issue #288): "official" renders in the genuine parent-child
   * tree, "independent" groups under virtual country nodes, "other" lands in the
   * Other section. Always present on tree rows — the server resolves an
   * unclassified record to "other" for presentation without writing it back.
   */
  classification?: OrganisationClassification;
  /**
   * The country the organisation explicitly represents (its own record, not
   * derived). Null for an independent club, which inherits its default
   * location's country instead.
   */
  represented_country?: CountryRef | null;
  /**
   * The country the directory groups and displays by, resolved server-side so the
   * client never re-derives it: explicit represented country first, then the
   * default location's country for independent organisations. Null when neither
   * applies — such records stay visible under the unspecified country group
   * rather than disappearing.
   */
  country_code?: string | null;
  /**
   * Whether the signed-in user may change this record. Per organisation, not per
   * role: a curator can edit all of them, a club's owner only their own. The server
   * is the authority — this only decides which controls to render, and a stale
   * `true` would simply earn a 403.
   */
  can_edit: boolean;
  /**
   * Whether a hard delete is possible at all: admin-only, and refused for anything
   * with children or members. A real club is archived, never deleted.
   */
  can_delete: boolean;
  /**
   * Whether the caller may run this organisation's roster. Per organisation, not
   * per role, and narrower than `can_edit`: a curator may correct any record but is
   * not an officer of any club.
   */
  can_manage_members: boolean;
  /**
   * Whether the caller may decide a pending self-service join request — the org's
   * owner/administrators plus curator/admin oversight. Narrower than
   * `can_manage_members` only in intent; the server enforces it per request.
   */
  can_approve_members: boolean;
  /**
   * The join policy: when true a self-service `join` records a `pending` request
   * for review instead of an active membership. Open (false) joins immediately.
   */
  requires_approval: boolean;
  /** Same value as `requires_approval`, named as the question it answers. */
  approval_required: boolean;
  /**
   * Whether the signed-in caller follows this organisation on their watchlist.
   * A follow is a bookmark, not a membership — it grants no authority and is
   * only ever false for anonymous callers.
   */
  my_following: boolean;
  /**
   * The organisation's default venue — the one its events and training
   * sessions start from. Null until one of the organisation's attached
   * locations is marked as the default.
   */
  default_location?: Location | null;
  created_by_person: { id: number; name: string } | null;
  created_at: string;
  updated_at: string;
}

/**
 * The identity slice of a coach who may run sessions for an organisation —
 * its active coach members. Returned by the organisation-scoped coach picker
 * endpoint the training forms use after selecting an organisation.
 */
export interface OrganisationCoach {
  id: number;
  display_name: string | null;
  full_name: string | null;
  account: { id: number; full_name: string } | null;
}

/** Public organisation card returned by the nearby discovery endpoint. */
export interface NearbyOrganisation {
  id: number;
  name: string;
  slug: string;
  acronym: string | null;
  organisation_type: OrganisationType;
  logo_url: string | null;
  default_location: Pick<
    Location,
    | "id"
    | "name"
    | "slug"
    | "location_type"
    | "formatted_address"
    | "locality"
    | "administrative_area"
    | "country_code"
    | "country"
    | "latitude"
    | "longitude"
    | "map_url"
  >;
  distance_km: number;
}

export interface NearbyOrganisationsResponse {
  organisations: NearbyOrganisation[];
}

/** Curated playing location returned by the nearby discovery endpoint. */
export interface NearbyLocation {
  id: number;
  name: string;
  slug: string | null;
  location_type: LocationType;
  formatted_address: string | null;
  locality: string | null;
  administrative_area: string | null;
  country_code: string | null;
  country?: CountryRef | null;
  latitude: number | string;
  longitude: number | string;
  distance_km: number;
  /** Distinct active organisations using this venue as their default. */
  organisations_count: number;
  /** Distinct active independent (organisation-less, shared) groups. */
  independent_groups_count: number;
}

export interface NearbyLocationsResponse {
  locations: NearbyLocation[];
}

export interface OrganisationInput {
  name: string;
  /** URL identifier. The server normalizes it to a URL-safe unique value. */
  slug?: string;
  description?: string | null;
  /** Omit to leave unchanged on an edit; null or "" clears it. */
  acronym?: string | null;
  /**
   * Public website. A scheme-less value ("www.fivb.com") is normalised to
   * https://… server-side; null or "" clears it.
   */
  website?: string | null;
  organisation_type?: OrganisationType;
  parent_organisation_id?: number | null;
  /**
   * The country this organisation represents (issue #288). A federation root
   * represents its own country; an independent club inherits its default
   * location's country and does not need this. Only admins may change it.
   */
  represented_country_id?: number | null;
  /**
   * The organisation's default venue. On create, the server atomically attaches
   * this active, verified location before setting it as the default. On update it
   * must already be attached. Null clears the default.
   */
  default_location_id?: number | null;
  /** Join policy. Omit to leave unchanged on an edit. */
  requires_approval?: boolean;
}

/**
 * A club ranking this session was merged into. `included_in_ranking` is the
 * snapshot's own record of whether this session's scores are in the numbers: a
 * withdrawn source stays attached to its ranking without contributing to it, so
 * the two must never be inferred from one another.
 */
export interface AssessmentSessionConsolidation {
  id: number;
  name: string | null;
  status: RankingConsolidationStatus;
  status_label: string;
  published_at: string | null;
  included_in_ranking: boolean;
}

export interface AssessmentSession {
  id: number;
  public_slug: string;
  visibility: AssessmentSessionVisibility;
  name: string;
  status: AssessmentSessionStatus;
  status_label: string;
  scheduled_on: string;
  notes?: string | null;
  published_at?: string | null;
  /**
   * IDENTITY-270: whether this published session may be selected as an official
   * skill-level source. Enabling it is an explicit author act (default false).
   */
  eligible_for_skill_level_calculation: boolean;
  created_by_id: number;
  coach_profile_id: number;
  coach_profile: {
    id: number;
    full_name: string;
    /** The linked account name, when the coach profile is claimed by an account; null for a profile-only coach. */
    account_name?: string | null;
    /** Display name for share token responses (unlisted sessions). */
    display_name?: string;
  };
  group_id?: number | null;
  group?: { id: number; name: string } | null;
  assessment_definition: AssessmentSessionDefinition;
  ranking: AssessmentSessionRankingPayload;
  participants: AssessmentSessionParticipant[];
  /** The club rankings this session feeds. Empty when it has not been merged yet. */
  consolidations?: AssessmentSessionConsolidation[];
}

export interface AssessmentSessionInput {
  name: string;
  assessment_definition_id: number;
  coach_profile_id: number;
  group_id?: number | null;
  scheduled_on: string;
  notes?: string | null;
  visibility?: AssessmentSessionVisibility;
  /** IDENTITY-270: opt this source in to skill-level calculation (default false). */
  eligible_for_skill_level_calculation?: boolean;
}

export interface AssessmentSessionPlayerInput {
  player_profile_id?: number;
  inclusion?: AssessmentSessionInclusion;
  missing_reason?: string | null;
  /** A new, accountless profile recorded directly from the session roster. */
  profile?: {
    display_name: string;
    email?: string | null;
  };
}

export interface AssessmentSessionDisciplineScoreInput {
  assessment_category_id: number;
  scale?: AssessmentScale;
  value?: number | null;
  score?: number | null;
  reported_value?: number | null;
  notes?: string | null;
}

export interface AssessmentSessionScoreInput {
  player_profile_id: number;
  discipline_scores: AssessmentSessionDisciplineScoreInput[];
}

// ---------- Ranking consolidation (Phase 4) ----------
// A consolidation is an immutable snapshot merging several coaches' published
// session results into one club ranking. Nothing here is ever edited: the
// source sessions are snapshotted at creation, so withdrawing a session later
// cannot rewrite the record (D24).
/** One source session's frozen ranking, as captured at creation. */
export interface RankingConsolidationSnapshotEntry {
  player_profile_id: number;
  overall_score: number;
  rank: number;
}

export interface RankingConsolidationSource {
  assessment_session_id: number;
  name: string | null;
  coach_name: string | null;
  /** The linked account name, when the coach profile is claimed by an account. */
  coach_account_name?: string | null;
  public_slug?: string;
  /**
   * Whether this source is finished. A draft source holds the whole consolidation
   * back from being published, so the UI badges it rather than hiding it.
   */
  status?: AssessmentSessionStatus | null;
  status_label?: string | null;
  /**
   * How many players this session left incomplete, plus their names (D21). A
   * consolidation never blocks over these, so the session records why it merged
   * anyway and the UI badges it.
   */
  incomplete_count: number;
  incomplete_players: string[];
  /**
   * When this source was retracted. Present only for a withdrawn source, and the
   * basis for telling "already excluded" from "still counted" against the ranking's
   * `computed_at` — live status alone cannot answer that.
   */
  withdrawn_at?: string | null;
  /**
   * Whether this source's scores are in the figures being shown. A published ranking
   * keeps a source that was withdrawn after it was frozen, so this stays `true` until
   * the ranking is recalculated. Inferring it from `status` would make the UI claim a
   * session is excluded while its scores are still on screen.
   */
  included_in_ranking: boolean;
  ranking_snapshot: RankingConsolidationSnapshotEntry[];
}

/**
 * One ranked player. `coach_scores` maps a source session id to the score that
 * coach gave; `coverage` is how many source sessions ranked the player. A player
 * absent from some sessions averages over the covered ones only and is reported
 * through a `coverage` below the session count — never zero-filled (D21).
 */
export interface RankingConsolidationRow {
  player_profile_id: number;
  player_name: string;
  /** The linked account name, when the player profile is claimed by an account. */
  account_name?: string | null;
  coach_scores: Record<string, number>;
  coverage: number;
  average_score: number;
  rank: number;
}

/**
 * A source session that contributed fewer ranked rows than it had participants,
 * captured at merge time so the consolidation explains itself even after the
 * source session changes (D21).
 */
export interface RankingConsolidationWarning {
  assessment_session_id: number;
  name: string;
  incomplete_count: number;
  incomplete_players: string[];
}

/** A consolidation is assembled as a draft and frozen when published. */
export type RankingConsolidationStatus = "draft" | "published" | "withdrawn";

export interface RankingConsolidation {
  id: number;
  name: string;
  notes?: string | null;
  status: RankingConsolidationStatus;
  status_label: string;
  published_at: string | null;
  /**
   * IDENTITY-270: whether this published ranking may be selected as an official
   * skill-level source. Enabling it is an explicit author act (default false).
   */
  eligible_for_skill_level_calculation: boolean;
  created_by_id?: number | null;
  assessment_definition: { id: number; name: string };
  session_count: number;
  player_count: number;
  /**
   * How many source sessions are still drafts. This is the publish gate: a
   * consolidation stays a draft until every source is finished. Withdrawn sessions
   * are NOT counted here — they are excluded from the ranking rather than blocking
   * it, and are reported by `withdrawn_session_count`.
   */
  unpublished_session_count: number;
  /**
   * How many source sessions were withdrawn. They stay in the consolidation but
   * contribute no scores, so the coach is told which sessions are being left out of
   * the ranking.
   */
  withdrawn_session_count: number;
  /**
   * Withdrawn sources whose scores are *still in* the figures on screen, because they
   * were retracted after this ranking was computed. A withdrawal does not cascade, so
   * these keep counting until someone recalculates — which is why they must not be
   * reported as excluded.
   */
  stale_withdrawn_session_count: number;
  /**
   * Withdrawn sources already absent from the figures, because they were retracted
   * before the ranking was computed and the merge skipped them.
   */
  excluded_withdrawn_session_count: number;
  /**
   * Sources the merge skipped that have since been restored to published. They are
   * scoring again, but the frozen ranking is not using them, so it under-reports
   * until it is recalculated. The mirror of `stale_withdrawn_session_count`.
   */
  restored_session_count: number;
  /**
   * When these figures were computed: the original publication, or a later
   * recalculation. Compare against a source's `withdrawn_at` to tell a retracted
   * session that is out of the numbers from one that is still counted in them.
   */
  computed_at: string | null;
  /** Set only when a curator/admin has corrected the ranking after publication. */
  recalculated_at: string | null;
  recalculated_by_id?: number | null;
  /**
   * Whether there is anything to correct: a published ranking with a source retracted
   * after it was frozen.
   */
  recalculable: boolean;
  /**
   * Whether the signed-in user may do it. `recalculable` describes the ranking, this
   * describes the viewer — recalculating is curator/admin work, so a coach is not
   * shown a button that would be refused.
   */
  can_recalculate: boolean;
  source_warnings: RankingConsolidationWarning[];
  assessment_sessions: RankingConsolidationSource[];
  rows: RankingConsolidationRow[];
}

export interface RankingConsolidationInput {
  name: string;
  assessment_definition_id: number;
  assessment_session_ids: number[];
  notes?: string | null;
  /** IDENTITY-270: opt this source in to skill-level calculation (default false). */
  eligible_for_skill_level_calculation?: boolean;
}

export interface TrainingSession {
  id: number;
  title: string;
  description: string | null;
  starts_at: string;
  ends_at: string;
  location: string | null;
  location_id?: number | null;
  court_id?: number | null;
  canonical_location?: Location | null;
  court?: Court | null;
  location_detail?: string | null;
  status: TrainingSessionStatus;
  visibility: TrainingSessionVisibility;
  created_by_id: number | null;
  capacity?: number | null;
  level?: string | null;
  organisation_id?: number | null;
  group_id?: number | null;
  coach_profile_id?: number | null;
  training_series_id?: number | null;
  training_template_id?: number | null;
  recurrence_key?: string | null;
  original_starts_at?: string | null;
  override_fields?: Record<string, unknown>;
  cancellation_reason?: string | null;
  cancelled_at?: string | null;
  cancelled_by_id?: number | null;
  /** Present on series-occurrence payloads. */
  overridden?: boolean;
  deletable?: boolean;
  cancellable?: boolean;
  duration_minutes?: number;
  status_label?: string;
  created_by?: { id: number; name: string } | null;
  coach_profile?: { id: number; display_name: string } | null;
  training_series?: {
    id: number;
    training_template_id: number;
    frequency: string;
    interval: number;
    weekdays: string[];
    starts_on: string;
    ends_on: string;
    local_start_time: string;
    duration_minutes: number;
    time_zone: string;
    status: string;
  } | null;
  training_template?: { id: number; name: string } | null;
  organisation?: { id: number; name: string } | null;
  group?: { id: number; name: string } | null;
  training_focuses?: TrainingFocus[];
  training_session_drills?: TrainingSessionDrillRow[];
  training_session_participants?: TrainingSessionParticipant[];
  video_references?: VideoReference[];
}

export interface TrainingFocusInput {
  id?: number;
  skill_id?: number | null;
  custom_focus?: string | null;
  description?: string | null;
  position?: number;
  _destroy?: boolean;
}

export interface TrainingSessionDrillInput {
  id?: number;
  drill_id?: number;
  position?: number;
  duration_minutes?: number | null;
  notes?: string | null;
  _destroy?: boolean;
}

export interface TrainingSessionInput {
  title: string;
  description?: string | null;
  starts_at: string;
  ends_at: string;
  location?: string | null;
  location_id?: number | null;
  court_id?: number | null;
  location_detail?: string | null;
  capacity?: number | null;
  level?: string | null;
  organisation_id?: number | null;
  group_id?: number | null;
  coach_profile_id?: number | null;
  /** The series this session belongs to, if any; must match the organisation. */
  training_series_id?: number | null;
  /** Optional template to pre-fill focuses, drills and settings. */
  training_template_id?: number | null;
  status?: TrainingSessionStatus;
  visibility?: TrainingSessionVisibility;
  training_focuses_attributes?: TrainingFocusInput[];
  training_session_drills_attributes?: TrainingSessionDrillInput[];
  training_session_participants_attributes?: TrainingSessionParticipantInput[];
}

// ---------- Recurring training (IDENTITY-184) ----------
export type TrainingTemplateStatus = "active" | "archived";
export type TrainingSeriesStatus = "active" | "stopped";
export type TrainingWeekday = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

export interface TrainingTemplateInput {
  name: string;
  description?: string | null;
  organisation_id?: number | null;
  group_id?: number | null;
  coach_profile_id?: number | null;
  location?: string | null;
  /** Canonical venue, picked from the organisation's own locations. */
  location_id?: number | null;
  location_detail?: string | null;
  level?: string | null;
  capacity?: number | null;
  duration_minutes?: number;
  visibility?: TrainingSessionVisibility;
  status?: TrainingTemplateStatus;
}

export interface TrainingTemplate extends TrainingTemplateInput {
  id: number;
  name: string;
  duration_minutes: number;
  visibility: TrainingSessionVisibility;
  status: TrainingTemplateStatus;
  location_summary?: string | null;
  created_by_id: number | null;
  created_at: string;
  updated_at: string;
  organisation?: { id: number; name: string } | null;
  group?: { id: number; name: string } | null;
  coach_profile?: { id: number; display_name: string } | null;
  created_by?: { id: number; name: string } | null;
}

/** Fields a series may override without touching the template. */
export interface TrainingSeriesOverrides {
  title?: string;
  description?: string | null;
  organisation_id?: number | null;
  group_id?: number | null;
  coach_profile_id?: number | null;
  location?: string | null;
  location_detail?: string | null;
  level?: string | null;
  capacity?: number | null;
  visibility?: TrainingSessionVisibility;
}

export interface TrainingSeriesInput {
  training_template_id: number;
  starts_on: string;
  ends_on: string;
  weekdays: TrainingWeekday[] | string[];
  local_start_time: string;
  duration_minutes?: number;
  time_zone?: string;
  frequency?: "weekly";
  interval?: number;
  organisation_id?: number | null;
  overrides?: TrainingSeriesOverrides;
}

export interface TrainingSeries {
  id: number;
  training_template_id: number;
  organisation_id: number | null;
  created_by_id: number | null;
  frequency: "weekly";
  interval: number;
  weekdays: string[];
  starts_on: string;
  ends_on: string;
  local_start_time: string;
  duration_minutes: number;
  time_zone: string;
  status: TrainingSeriesStatus;
  generated_through: string | null;
  last_generated_at: string | null;
  stopped_at: string | null;
  stopped_reason: string | null;
  created_at: string;
  updated_at: string;
  defaults: Record<string, unknown>;
  next_generation_start: string | null;
  completed: boolean;
  occurrence_count?: number;
  scheduled_count?: number;
  cancelled_count?: number;
  completed_count?: number;
  draft_count?: number;
  next_occurrence_at?: string | null;
  training_template?: {
    id: number;
    name: string;
    location?: string | null;
    location_detail?: string | null;
    capacity?: number | null;
    duration_minutes?: number;
    visibility?: TrainingSessionVisibility;
    status?: TrainingTemplateStatus;
  } | null;
  organisation?: { id: number; name: string } | null;
  created_by?: { id: number; name: string } | null;
}

export interface TrainingSeriesConflict {
  id: number;
  title: string;
  status: TrainingSessionStatus;
  starts_at: string;
  ends_at: string;
  location: string | null;
  reasons: string[];
}

export interface TrainingSeriesPreviewOccurrence {
  recurrence_key: string;
  local_date: string;
  local_start_time: string;
  starts_at: string;
  ends_at: string;
  duration_minutes: number;
  warnings: string[];
  conflicts: TrainingSeriesConflict[];
}

export interface TrainingSeriesPreview {
  valid: boolean;
  errors: string[];
  warnings: string[];
  time_zone: string;
  total: number;
  returned: number;
  truncated: boolean;
  occurrences: TrainingSeriesPreviewOccurrence[];
}

export interface TrainingSeriesGenerationResult {
  created_count: number;
  already_present: string[];
  errors: string[];
}

export interface TrainingSeriesCreateResponse {
  training_series: TrainingSeries;
  generation: TrainingSeriesGenerationResult;
}

export interface TrainingSeriesSkipped {
  id: number;
  reason: string;
}

export interface TrainingSeriesBulkResult {
  affected_ids: number[];
  skipped: TrainingSeriesSkipped[];
  errors: string[];
}

export interface TrainingSeriesDeleteResult {
  deleted_ids: number[];
  skipped: TrainingSeriesSkipped[];
  errors: string[];
}

export interface TrainingSeriesFutureEditResult {
  updated_ids: number[];
  skipped: TrainingSeriesSkipped[];
  errors: string[];
}

export interface TrainingSeriesSplitResult {
  training_series: TrainingSeries;
  new_series: TrainingSeries;
  destroyed_count: number;
  generation: TrainingSeriesGenerationResult;
}

export interface TrainingSeriesSplitBlocker {
  id: number;
  reasons: string[];
}

// ---------- People, players and coaches (identity model) ----------
/**
 * Whether a person can authenticate. "connected" = the person has an Account
 * (they signed up / were invited and accepted); "profile_only" = staff recorded
 * them so they could be scheduled, without any Account or permissions.
 */
export type AccountStatus = "connected" | "profile_only";

export type ProfileStatus = "active" | "inactive" | "archived";

/**
 * Who may see a player/coach in the catalogues. `shared` is the normal case:
 * every training manager sees the profile. `private` hides it from other
 * coaches' lists and detail — the coach who recorded it keeps it to
 * themselves. Curators and admins always see everything, and the flag never
 * blocks scheduling: any coach can still add any player to any session. Soft
 * means *presentation*, not authorization — the only hard rule is that the
 * switch itself may be flipped only by the owner or an admin.
 */
export type ProfileVisibility = "shared" | "private";

/** Who recorded the profile (nil for rows created before Phase C). */
export interface ProfileOwner {
  id: number;
  name: string;
}

/**
 * How a Person came to exist. Provenance is what lets the system tell a
 * self-signup from a staff-recorded profile — claiming and duplicate
 * resolution both branch on it.
 */
export type CreationSource =
  | "signup"
  | "coach_created"
  | "player_created"
  | "system";

/**
 * Compact identity payload: returned by the people search (`GET /api/v1/people`)
 * and inside `possible_duplicates` on player/coach creation, so both render
 * with the same component.
 */
export interface PersonIdentity {
  id: number;
  first_name: string;
  last_name: string | null;
  full_name: string;
  email: string | null;
  phone: string | null;
  date_of_birth: string | null;
  creation_source: CreationSource | string;
  account_status: AccountStatus;
  /** Set when the person is already a player / coach — no second profile needed. */
  player_profile_id: number | null;
  coach_profile_id: number | null;
  /** Complete profile lists; singular keys remain during client migration. */
  player_profile_ids?: number[];
  coach_profile_ids?: number[];
  /**
   * Alternate names (nicknames, previous names after a rename). Not identity
   * evidence, but how a coach usually recognises someone.
   */
  aliases?: string[];
  organisation_memberships?: OrganisationMembership[];
}

/** Nested attributes for organisation memberships (mirrors Rails convention). */
export interface OrganisationMembershipInput {
  id?: number;
  organisation_id: number;
  role: OrganisationMembershipRole;
  status: "pending" | "active" | "suspended" | "ended";
  _destroy?: boolean;
}

export interface UserGroupMembership {
  id: number;
  group_id: number;
  account_id?: number | null;
  memberable_type?: OrganisationMemberableType;
  memberable_id?: number;
  role: "owner" | "coach" | "member";
  status: "active" | "ended";
  joined_at: string | null;
  left_at: string | null;
  group: {
    id: number;
    name: string;
    slug: string;
    status: GroupStatus;
    organisation: { id: number; name: string; slug?: string } | null;
  };
}

/**
 * One period of coaching: a coach coaching a player (plan Phase 5).
 *
 * The period *is* the lifecycle — `end_date` null means "still coaching" and a
 * non-null value is a historical period that is kept forever (an ended
 * relationship explains a past assessment, so it is never deleted). `current` is
 * derived from `end_date` by the server rather than stored, so a client can
 * never be told a relationship is running when its dates say otherwise.
 */
export interface PlayerCoach {
  id: number;
  player_profile_id: number;
  coach_profile_id: number;
  player_name: string | null;
  coach_name: string | null;
  /** `YYYY-MM-DD` (a Rails `date`, not a timestamp). */
  start_date: string;
  end_date: string | null;
  current: boolean;
  /** Length of an ended period, in days. Nil while the relationship is open. */
  duration_in_days: number | null;
  created_at: string;
  updated_at: string;
}

/**
 * Create payload. Only one side is sent: the page names its own profile and the
 * picker supplies the other. `start_date` defaults to today server-side.
 */
export interface PlayerCoachInput {
  player_profile_id?: number;
  coach_profile_id?: number;
  start_date?: string;
}

export interface ProfilePerson {
  id: number;
  first_name: string;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  date_of_birth: string | null;
  creation_source: CreationSource | string;
  organisation_memberships?: OrganisationMembership[];
}

export interface Player {
  id: number;
  person_id: number | null;
  display_name?: string | null;
  email?: string | null;
  preferred_position: string | null;
  preferred_function?: string | null;
  self_reported_level: string | null;
  /**
   * Official skill level inferred from a published assessment source
   * (IDENTITY-270). Distinct from the coach-entered `level`, which is never
   * overwritten by the inference service.
   */
  official_skill_level?: string | null;
  official_skill_level_score?: number | null;
  official_skill_level_source_type?: string | null;
  official_skill_level_source_id?: number | null;
  official_skill_level_source_name?: string | null;
  official_skill_level_calculated_at?: string | null;
  status: ProfileStatus;
  /** Soft visibility: `shared` for everyone, `private` for the owner only. */
  visibility: ProfileVisibility;
  /**
   * Set when this profile was merged into another one: the surviving
   * (canonical) profile's id, or null while the profile stands on its own.
   */
  merged_into_profile_id?: number | null;
  /** When the merge happened; only present on merged profiles. */
  merged_at?: string | null;
  /** Who recorded the player (null for rows created before Phase C). */
  created_by: ProfileOwner | null;
  created_at: string;
  updated_at: string;
  full_name?: string;
  account_status?: AccountStatus;
  account?: ProfileAccount | null;
  player_profile_id?: number;
  training_session_count?: number;
  assessment_count?: number;
  assessments?: Assessment[];
  /** Roster memberships held by this profile or, after claim, its linked account. */
  organisation_memberships?: OrganisationMembership[];
  /** Group roster memberships held by this profile or, after claim, its linked account. */
  group_memberships?: UserGroupMembership[];
  person: ProfilePerson | null;
  /** Only on show: the sessions this player is attached to. */
  training_session_participants?: {
    id: number;
    status: ParticipantStatus;
    notes: string | null;
    created_at: string;
    training_session?: {
      id: number;
      title: string;
      starts_at: string;
      ends_at: string;
      location: string | null;
      status: TrainingSessionStatus;
      visibility: TrainingSessionVisibility;
    };
  }[];
}

/**
 * Published sources that can feed the official skill level inference
 * (IDENTITY-270): sessions that ranked the player, and consolidations whose
 * frozen rows include the player.
 */
export interface SkillLevelSources {
  assessment_sessions: Array<{
    id: number;
    name: string;
    scheduled_on: string | null;
    public_slug: string;
    coach_name: string | null;
    coach_account_name: string | null;
    /** The server-resolved score for this player from this session's ranking. */
    score: number | null;
    /** The level the server would derive from that score today (IDENTITY-270). */
    preview_level: string | null;
  }>;
  ranking_consolidations: Array<{
    id: number;
    name: string | null;
    status: string;
    status_label: string;
    published_at: string | null;
    session_count: number;
    player_count: number;
    /** The server-resolved average score for this player from the frozen rows. */
    score: number | null;
    /** The level the server would derive from that score today (IDENTITY-270). */
    preview_level: string | null;
  }>;
}

export interface ProfileMergeResult {
  id: number;
  source_profile_id: number;
  canonical_profile_id: number;
  reference_counts: Record<string, number>;
  merged_at: string;
}

/**
 * Create payload. Name the human either way:
 *   * `person_id` — link a profile to a person that already exists (the result
 *     of a people search);
 *   * `person`    — record a new person, with no Account (coach_created).
 *
 * Omit `person` and `person_id` entirely to record a profile with no Person
 * (`display_name` only). That is the state a claim invitation can later be
 * issued against; a profile linked to a Person never needs one.
 */
export interface PlayerInput {
  /** Optional initial roster context; profile and memberships are created atomically. */
  organisation_id?: number | null;
  /** Must belong to `organisation_id` when supplied. */
  group_id?: number | null;
  person_id?: number;
  person?: {
    first_name: string;
    last_name?: string | null;
    email?: string | null;
    phone?: string | null;
    date_of_birth?: string | null;
  };
  player_profile?: {
    /** Required when recording a player before their Person is known. */
    display_name?: string;
    email?: string | null;
    preferred_position?: string | null;
    preferred_function?: string | null;
    self_reported_level?: string | null;
    status?: ProfileStatus;
    visibility?: ProfileVisibility;
    /** When true, links the created profile to the current user's account (self-service flow). */
    link_to_account?: boolean;
  };
}

export interface PlayerClaim {
  id: number;
  player_profile_id: number | null;
  claimable_type?: string | null;
  claimable_id?: number | null;
  claimant_account_id?: number | null;
  person_id?: number | null;
  status: "pending" | "approved" | "rejected" | "cancelled";
  created_at: string;
  reviewed_at: string | null;
  verification_method?:
    | "staff_confirmed"
    | "government_id"
    | "in_person"
    | "other"
    | null;
  reviewed_by_account_id?: number | null;
  rejection_reason?: string | null;
  player_name?: string;
  claimable_name?: string | null;
}

/** Safe, unconfirmed suggestion returned by player profile candidate search. */
export interface PlayerProfileCandidate {
  id: number;
  player_profile_id?: number;
  coach_profile_id?: number;
  claimable_type?: "PlayerProfile" | "CoachProfile";
  claimable_id?: number;
  display_name: string;
  match_type: "exact_name" | "partial_name" | "name_search";
  result_type: "candidate";
}

export interface ClaimInvitation {
  id: number;
  /** Which kind of record this invitation is about. */
  claimable_type: "PlayerProfile" | "CoachProfile" | "Person";
  claimable_id: number;
  /** Retained so an existing client reading the player key keeps working. */
  player_profile_id: number | null;
  /** Set when the subject is a Person with no account. */
  person_id: number | null;
  invitee_email: string | null;
  /** Delivery telemetry; linking is authorized by a verified exact email match. */
  emailed_at: string | null;
  /** Whether an exact verified email match may link without staff review. */
  auto_approvable: boolean;
  status: "active" | "used" | "revoked" | "expired" | "declined";
  expires_at: string;
  used_at: string | null;
  revoked_at: string | null;
  declined_at?: string | null;
  created_at: string;
  claimable_name?: string | null;
}

export interface ManagementClaim extends PlayerClaim {
  can_review: boolean;
  claimant_account_name?: string | null;
}

export interface ManagementClaimableProfile {
  claimable_type: "PlayerProfile" | "CoachProfile";
  claimable_id: number;
  display_name: string;
  status: ProfileStatus;
  linked_to_account: boolean;
  can_invite: boolean;
}

/** What redeeming an invitation actually did. */
export type ClaimRedemptionOutcome =
  | {
      outcome: "linked";
      invitation: ClaimInvitation;
      person: PersonIdentity;
    }
  | {
      outcome: "pending_review";
      invitation: ClaimInvitation;
      claim: PlayerClaim;
      message: string;
    };

/** One-time invitation for an Account to claim a PlayerProfile or CoachProfile. */
export interface CreatedPlayerClaimInvitation {
  invitation: ClaimInvitation;
  /** Returned only when the invitation is created. Keep it out of persistent client storage. */
  token: string;
}

export interface Coach {
  id: number;
  /** Null for a coach profile recorded without a Person (Phase 18). */
  person_id: number | null;
  /** Only set on a profile recorded without a Person. */
  display_name?: string | null;
  email?: string | null;
  coaching_level: string | null;
  qualifications: string | null;
  status: ProfileStatus;
  /** Soft visibility: `shared` for everyone, `private` for the owner only. */
  visibility: ProfileVisibility;
  /** Who recorded the coach (null for rows created before Phase C). */
  created_by: ProfileOwner | null;
  created_at: string;
  updated_at: string;
  /** Set when this profile was merged into another one (mirrors Player). */
  merged_into_profile_id?: number | null;
  /** When the merge happened; only present on merged profiles. */
  merged_at?: string | null;
  full_name?: string;
  account_status?: AccountStatus;
  account?: ProfileAccount | null;
  coach_profile_id?: number;
  assessments_recorded_count?: number;
  recent_assessments?: Assessment[];
  /** Roster memberships held by this profile or, after claim, its linked account. */
  organisation_memberships?: OrganisationMembership[];
  /** Group roster memberships held by this profile or, after claim, its linked account. */
  group_memberships?: UserGroupMembership[];
  person: ProfilePerson | null;
}

export interface CoachInput {
  /** Optional initial roster context; profile and memberships are created atomically. */
  organisation_id?: number | null;
  /** Must belong to `organisation_id` when supplied. */
  group_id?: number | null;
  person_id?: number;
  person?: {
    first_name: string;
    last_name?: string | null;
    email?: string | null;
    phone?: string | null;
    date_of_birth?: string | null;
  };
  coach_profile?: {
    display_name?: string;
    email?: string | null;
    coaching_level?: string | null;
    qualifications?: string | null;
    status?: ProfileStatus;
    visibility?: ProfileVisibility;
    /** When true, links the created profile to the current user's account (self-service flow). */
    link_to_account?: boolean;
  };
}

/**
 * Creation response: the stored profile plus the people who may already
 * describe the same human. Suggestions only — nothing is ever merged
 * automatically, a coach decides.
 */
export interface PlayerCreateResponse extends Player {
  possible_duplicates: PersonIdentity[];
}

export interface CoachCreateResponse extends Coach {
  possible_duplicates: PersonIdentity[];
}

export interface User {
  id: number;
  name: string;
  email_address: string;
  roles: string[];
  coach_profile_id?: number | null;
  /** All coaching profiles owned by this Account; the singular ID is a legacy default. */
  coach_profile_ids?: number[];
  coach_profiles?: CoachContext[];
  primary_coach_profile_id?: number | null;
  player_profile_id?: number | null;
  /** Complete caller-owned profile and membership context from GET /me. */
  account_id?: number | null;
  /** Account URL slug, used for public profile links. Returned by GET /me. */
  account_slug?: string | null;
  player_profile_ids?: number[];
  player_profiles?: PlayerContext[];
  primary_player_profile_id?: number | null;
  organisation_memberships?: OrganisationMembership[];
  group_memberships?: UserGroupMembership[];
}

export interface CoachContext {
  id: number;
  coaching_level: string | null;
  qualifications: string | null;
  status: "active" | "archived";
  name?: string;
  display_name?: string;
  full_name?: string;
  is_primary?: boolean;
}

export interface PlayerContext {
  id: number;
  display_name: string | null;
  preferred_position: string | null;
  preferred_function?: string | null;
  self_reported_level: string | null;
  status: ProfileStatus;
  visibility: ProfileVisibility;
  is_primary?: boolean;
  /** Canonical profile id when this one has been merged away, else null. */
  merged_into_profile_id?: number | null;
  /** When the merge happened; only present on merged profiles. */
  merged_at?: string | null;
  official_skill_level?: string | null;
  official_skill_level_score?: number | null;
  official_skill_level_source_type?: string | null;
  official_skill_level_source_id?: number | null;
  official_skill_level_source_name?: string | null;
  official_skill_level_calculated_at?: string | null;
  /** Published assessments for this profile. */
  assessments?: Array<{
    id: number;
    status: string;
    created_at: string;
    updated_at: string;
    assessment_definition_id: number | null;
    assessment_definition_name: string | null;
    coach_profile_id: number | null;
    coach_name: string | null;
    coach_account_name: string | null;
    assessment_session_id: number | null;
    assessment_session: {
      id: number;
      name: string | null;
      scheduled_on: string | null;
      public_slug: string | null;
    } | null;
    assessment_session_name: string | null;
    assessment_session_scheduled_on: string | null;
    score: number | null;
    reported_value: number | null;
    scale: AssessmentScale | null;
    ten_scale: number | null;
    five_scale: number | null;
    created_by: {
      id: number;
      name: string;
    } | null;
  }>;
}

export interface UserWithToken extends User {
  token?: string;
  /** Present when the account still needs email verification (no session). */
  status?: "pending_verification";
  email?: string;
  message?: string;
}

export interface AdminUser {
  id: number;
  name: string;
  email_address: string;
  first_name?: string | null;
  last_name?: string | null;
  account_id?: number | null;
  account?: Account | null;
  email_verified?: boolean;
  invitation_accepted?: boolean;
  roles: { id: number; name: string }[];
}

export interface LogObject {
  type: string;
  id: number;
  label?: string | null;
  exists?: boolean;
  slug?: string | null;
}

export interface Log {
  id: number;
  description: string;
  action: string;
  method: string;
  path: string | null;
  status: number | null;
  user: { id: number; name: string; email_address: string } | null;
  objects: LogObject[];
  created_at: string;
  ip_address?: string | null;
  user_agent?: string | null;
  request_id?: string | null;
}

export interface LogsMeta {
  page: number;
  per_page: number;
  total: number;
  total_pages: number;
}

export interface LogsResponse {
  data: Log[];
  meta: LogsMeta;
}

/**
 * Global runtime configuration (admin-only), persisted in the backend's
 * app_settings table. Mirrors the wine words project's Configuration page:
 *   logs_saved_to_database — master switch for audit-log persistence
 *                            (maps to the "logs_enabled" key)
 *   test                   — when true, every outgoing email is redirected to
 *                            test_email with a [TEST] subject prefix
 *   test_email             — recipient address for test-mode redirection
 *                            (default: romalopes@yahoo.com.br)
 */
export interface AppConfiguration {
  logs_saved_to_database: boolean;
  use_test_email: boolean;
  test_email: string;
  bank_name: string;
  bank_account_name: string;
  bank_bsb: string;
  bank_account: string;
  /** Appearance preferences users may choose (subset of the four prefs). */
  allowed_appearances: string[];
}

export interface AppSettingRow {
  key: string;
  value: string;
  built_in: boolean;
}

export interface PaginationMeta {
  page: number;
  per_page: number;
  total: number;
  total_pages: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginationMeta;
}

interface TournamentListResponse {
  tournaments: Tournament[];
  meta: PaginationMeta;
}

export interface AccountAddress {
  street_address: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  country: string | null;
}

export interface Account {
  id: number | null;
  first_name: string | null;
  last_name: string | null;
  full_name?: string;
  email: string | null;
  phone: string | null;
  date_of_birth: string | null;
  address: AccountAddress;
  slug?: string;
  can_edit?: boolean;
  user?: AdminUser | null;
  player_profiles?: { id: number; name: string }[];
  coach_profiles?: { id: number; name: string }[];
  organisation_memberships?: OrganisationMembership[];
  group_memberships?: UserGroupMembership[];
}

export interface ProfileAccount {
  id: number;
  full_name: string;
}

async function postJSON<T>(
  endpoint: string,
  body: unknown,
  method = "POST",
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    method,
    headers: authHeaders({ "Content-Type": "application/json" }),
    credentials: "same-origin",
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    if (
      response.status === 401 &&
      (data as TestAccessErrorBody)?.code === "test_access_required"
    ) {
      clearTestAccessToken();
      if (!window.location.pathname.startsWith("/test-access")) {
        window.location.assign("/test-access?expired=1");
      }
    }
    throw throwApiError(response.status, data, `API Error: ${response.status}`);
  }
  if (response.status === 204) return undefined as T;
  return response.json();
}

/**
 * Posts multipart form data, for the one endpoint that accepts a file.
 *
 * Deliberately does not set `Content-Type`: the browser must add it *with* the
 * multipart boundary, and setting it by hand produces a body the server cannot
 * parse. Error handling mirrors `postJSON` so a rejected upload surfaces the same
 * way as any other API failure.
 */
async function postFormData<T>(endpoint: string, form: FormData): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    method: "POST",
    headers: authHeaders(),
    credentials: "same-origin",
    body: form,
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw throwApiError(response.status, data, `API Error: ${response.status}`);
  }
  if (response.status === 204) return undefined as T;
  return response.json();
}

/**
 * The client library reports upload failures as strings like
 * `Error storing "clip.mp4". Status: 401`. Status 0 means the browser never
 * received any response — a network or CORS-level block (e.g. the storage
 * bucket lacking a CORS policy for the frontend origin), which otherwise reads
 * like a server crash. Translate it into actionable copy; keep real HTTP
 * failures verbatim.
 */
export function describeUploadError(error: unknown): string {
  if (typeof error === "string" && /Status: 0$/.test(error)) {
    return (
      "Video upload failed — the storage service did not respond to the " +
      "browser (network or storage CORS problem). Please try again."
    );
  }
  return typeof error === "string" ? error : "Video upload failed";
}

/**
 * Active Storage direct upload: registers a blob with the API and then PUTs
 * the bytes straight to the storage service (Cloudflare R2) via a presigned
 * URL, reporting progress as the bytes leave the browser. Resolves with the
 * signed_id that is submitted in place of the file, so Rails never streams
 * the bytes and the heavy upload leg is visible to the user.
 */
function directUploadFile(
  file: File,
  onProgress?: (percent: number) => void,
): Promise<{ signedId: string }> {
  return new Promise((resolve, reject) => {
    const upload = new DirectUpload(
      file,
      `${API_BASE_URL}/direct_uploads`,
      {
        // The storage PUT is where the bytes actually move — surface its
        // progress so the UI can render a live bar.
        directUploadWillStoreFileWithXHR: (xhr) => {
          xhr.upload.addEventListener("progress", (event) => {
            if (event.lengthComputable && onProgress) {
              onProgress(Math.round((event.loaded / event.total) * 100));
            }
          });
        },
      },
      // The blob-registration POST must carry the same bearer/test-access
      // headers as every other API call (guests carry the test token only).
      authHeaders(),
    );
    upload.create((error, blob) => {
      if (error || !blob) {
        reject(new Error(describeUploadError(error)));
      } else {
        resolve({ signedId: blob.signed_id });
      }
    });
  });
}

/**
 * Multipart upload with progress. Same contract as `postFormData`, but built
 * on XMLHttpRequest because fetch cannot report upload progress. Used when
 * direct-to-storage upload is unavailable in a browser (storage CORS/network
 * block) and the file has to travel through the API instead — the progress
 * then reflects the browser→API leg.
 */
function postFormDataWithProgress<T>(
  endpoint: string,
  form: FormData,
  onProgress?: (percent: number) => void,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", `${API_BASE_URL}${endpoint}`);
    for (const [key, value] of Object.entries(authHeaders())) {
      request.setRequestHeader(key, value);
    }
    // Content-Type is deliberately not set: the browser must add the multipart
    // boundary itself (same reason as postFormData).
    if (onProgress) {
      request.upload.addEventListener("progress", (event) => {
        if (event.lengthComputable) {
          onProgress(Math.round((event.loaded / event.total) * 100));
        }
      });
    }
    request.addEventListener("load", () => {
      let data: unknown;
      try {
        data = JSON.parse(request.responseText);
      } catch {
        data = null;
      }
      if (request.status >= 200 && request.status < 300) {
        resolve(data as T);
      } else {
        reject(throwApiError(request.status, data, `API Error: ${request.status}`));
      }
    });
    request.addEventListener("error", () => {
      // Status 0: the browser never got a response (network/CORS block).
      reject(throwApiError(0, null, "API unreachable"));
    });
    request.send(form);
  });
}

// ---------- Test access API (private test-access gate) ----------
export interface TestAccessResponse {
  authenticated: boolean;
  token?: string | null;
  expires_at?: string;
  disabled?: boolean;
  error?: string;
  code?: string;
}

export const testAccessApi = {
  /** Exchange the entered password for a signed test-access token. */
  submit: (password: string) =>
    postJSON<TestAccessResponse>("/test_access", { password }),
  /** Verify the stored token (used on boot to detect expiry). */
  verify: () => fetchAPI<TestAccessResponse>("/test_access"),
};

// ===== Tournament API Types =====
export type TournamentScope = 'club' | 'state' | 'national' | 'international' | 'other';
export type PublicationState = 'draft' | 'active' | 'cancelled' | 'archived';
export type DivisionScheme = 'letter' | 'numbered';
export type TemporalStatus = 'upcoming' | 'ongoing' | 'completed';

export interface TournamentFilters {
  search?: string;
  scope?: TournamentScope;
  /** Legacy single-organisation filter, retained for bookmarked API callers. */
  organisation_id?: string;
  organisation_ids?: string[];
  division_scheme?: DivisionScheme;
  letter_levels?: string[];
  division_numbers?: number[];
  location?: string;
  temporal_status?: TemporalStatus;
  /** Legacy: only tournaments the account participates in; the server reads it as `relationship: ["participating"]`. */
  mine?: boolean;
  /**
   * The caller's ties to a tournament, OR-combined server-side: "created",
   * "participating", "following". Requires authentication.
   */
  relationship?: TournamentRelationship[];
  /**
   * Only tournaments run by an organisation the caller follows. A separate
   * concept from `relationship: ["following"]` — that tie is to a tournament,
   * this one to its organiser — and the two compose server-side. Requires
   * authentication.
   */
  following_organisations?: boolean;
  publication_state?: PublicationState;
  starts_at?: string; // ISO string
  ends_at?: string; // ISO string
  /**
   * Radius filter, applied server-side against the canonical venue: keep only
   * tournaments within `radius_km` of (latitude, longitude). All three travel
   * together. Deliberately not part of FILTER_KEYS in utils/tournaments — it is
   * a transient view control, not a bookmarkable directory filter.
   */
  latitude?: number;
  longitude?: number;
  radius_km?: number;
  page?: number;
  per_page?: number;
    sort?: "created_at" | "updated_at" | "title";
    direction?: "asc" | "desc";
}

/**
 * How the current account is tied to a tournament. "Created" is the organiser
 * tie (created_by_account_id), "participating" the attendance tie, "following"
 * the watching-list bookmark.
 */
export type TournamentRelationship = "created" | "participating" | "following";

export interface TournamentOptions {
  scopes: TournamentScope[];
  schemes: DivisionScheme[];
  ordered_levels: string[]; // e.g., ['AAAA', 'AAA', 'AA', 'A', 'BBB', 'BB', 'B']
  participation_roles: ParticipationRole[];
}

export type ParticipationRole = 'player' | 'coach' | 'referee' | 'organiser';

export interface Division {
  id: number;
  letter_level: string | null;
  division_number: number | null;
  active: boolean;
  strength_order: number;
  division_code: string;
}

export interface Participation {
  id: number;
  account_id: number;
  role: ParticipationRole;
  created_at: string; // ISO string
  division_ids: number[];
}

export interface WatchLink {
  id: number;
  name: string;
  url: string;
  provider: string;
  /** `link_type` mirrors the backend `provider` column (Phase 5/7 contract). */
  link_type: string;
  description: string | null;
  starts_at: string;
  position: number;
  active: boolean;
}

export interface Tournament {
  id: number;
  /**
   * Stable public identifier used in URLs (`/tournaments/:slug`, issue #271).
   * `id` remains in the payload for relationship references and legacy links.
   */
  slug: string;
  name: string;
  organisation: Organisation;
  scope: TournamentScope;
  division_scheme: DivisionScheme;
  publication_state: PublicationState;
  website_url: string | null;
  description: string | null;
  location_name: string | null;
  location?: Location | null;
  court?: Court | null;
  location_detail?: string | null;
  timezone: string;
  all_day: boolean;
  starts_at: string; // ISO string
  ends_at: string; // ISO string
  created_by_account_id: number;
  divisions: Division[];
  participations: Participation[];
  /** Present on detail and authenticated mine responses; omitted by legacy list payloads. */
  my_participation?: Participation | null;
  /** True when the current account follows this tournament (the watching-list bookmark). */
  my_following?: boolean;
  watch_links: WatchLink[];
}

export interface TournamentInput {
  name: string;
  organisation_id: number;
  scope: TournamentScope;
  division_scheme: DivisionScheme;
  publication_state: PublicationState;
  website_url?: string | null;
  description?: string | null;
  location_name?: string | null;
  location_id?: number | null;
  court_id?: number | null;
  location_detail?: string | null;
  timezone: string;
  all_day: boolean;
  starts_at: string;
  ends_at: string;
}
// ===== End Tournament API Types =====

// ===== Analysis types (Issue #242) =====

export type AnalysisStatus = "draft" | "published" | "archived";

export interface AnalysisParticipant {
  id: number;
  player_profile_id: number;
  name: string;
  notes?: string | null;
}

export interface AnalysisVideo {
  id: number;
  source_type: "external" | "upload";
  /** Set when the video was copied from an analysis-request submission. */
  analysis_request_video_id?: number | null;
  title: string | null;
  description: string | null;
  position: number;
  playback_url: string | null;
  external_url: string | null;
  can_embed: boolean | null;
  duration_seconds: number | null;
  annotations: AnalysisAnnotation[];
}

export interface AnalysisAnnotation {
  id: number;
  timestamp_seconds: number;
  body: string;
  author: { id: number; name: string };
  player_profile: { id: number; name: string } | null;
  created_at: string;
}

export interface AnalysisComment {
  id: number;
  body: string;
  parent_id: number | null;
  author: { id: number; name: string };
  created_at: string;
  can_delete: boolean;
}

export interface AnalysisAssessmentSession {
  id: number;
  name: string;
  status: string;
  scheduled_on: string | null;
  assessment_definition: { id: number; name: string };
  public_slug?: string;
  participant_player_profile_ids: number[];
}

export interface AnalysisInput {
  title: string;
  summary?: string | null;
  assigned_coach_profile_id?: number | null;
  organisation_id?: number | null;
  group_id?: number | null;
  training_session_id?: number | null;
  tournament_id?: number | null;
  player_profile_ids?: number[];
}

export interface AnalysisSummary {
  id: number;
  title: string;
  summary: string | null;
  status: AnalysisStatus;
  published_at: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  can_manage: boolean;
  can_delete: boolean;
  can_comment: boolean;
  created_by: { id: number; name: string };
  assigned_coach_profile: { id: number; name: string } | null;
  organisation: { id: number; name: string } | null;
  group: { id: number; name: string } | null;
  training_session: { id: number; title: string } | null;
  tournament: { id: number; name: string } | null;
  participants: AnalysisParticipant[];
  video_count: number;
  /** Set when this analysis came from "Hire an Analysis". */
  analysis_request?: { id: number; reference: string } | null;
}

export interface AnalysisDetail extends AnalysisSummary {
  videos: AnalysisVideo[];
  comments: AnalysisComment[];
  assessment_sessions: AnalysisAssessmentSession[];
}

// ===== End Analysis API Types =====

// ===== Notifications (IDENTITY-249) =====

/**
 * One in-app notification as returned by `/api/v1/notifications`.
 *
 * `event_type` is the stable machine-readable kind (e.g. `training.cancelled`);
 * the UI groups and labels on it. `target_path` is an internal SPA route, never
 * an absolute URL.
 */
export interface AppNotification {
  id: number;
  event_type: string;
  title: string;
  message: string;
  target_path: string | null;
  target_label: string | null;
  metadata: Record<string, unknown>;
  read: boolean;
  read_at: string | null;
  created_at: string;
  actor: { id: number; name: string } | null;
}

export type NotificationEmailCadence = "immediate" | "daily" | "weekly" | "none";

export interface NotificationPreference {
  in_app_enabled: boolean;
  email_enabled: boolean;
  email_cadence: NotificationEmailCadence;
  muted_event_types: string[];
}

export interface WeatherAdvisorConditions {
  temperature: { min_c: number; ideal_min_c: number; ideal_max_c: number; max_c: number };
  wind: { ideal_max_kph: number; comfortable_max_kph: number; high_kph: number };
  rain: { preferred_max_percent: number; comfortable_max_percent: number; high_percent: number };
  uv: { preferred_max: number; comfortable_max: number; high: number };
  humidity: { preferred_max_percent: number; comfortable_max_percent: number; high_percent: number };
}

export type WeatherDirectionValue = "neutral" | "bad" | "very_bad";
export type WeatherDirectionKey = "N" | "NE" | "E" | "SE" | "S" | "SW" | "W" | "NW";
export interface WeatherDirectionPreferences {
  N?: WeatherDirectionValue;
  NE?: WeatherDirectionValue;
  E?: WeatherDirectionValue;
  SE?: WeatherDirectionValue;
  S?: WeatherDirectionValue;
  SW?: WeatherDirectionValue;
  W?: WeatherDirectionValue;
  NW?: WeatherDirectionValue;
}

export interface WeatherAdvisorPreference {
  wind_weight: number;
  temperature_weight: number;
  rain_weight: number;
  uv_weight: number;
  humidity_weight: number;
  conditions: WeatherAdvisorConditions;
  wind_direction_preferences: WeatherDirectionPreferences;
}

// ---------- Contact messages (IDENTITY-259) ----------
// The public Contact form and the internal Settings → Contact Messages inbox.
// The categories are the server's allowlist (published by
// GET /contact_messages/options); the server remains authoritative on every
// submission, so a stale bundled list can never widen what is accepted.
export type ContactMessageType =
  | "general"
  | "account_access"
  | "coaching"
  | "organisation"
  | "training_tournament"
  | "location"
  | "technical_support"
  | "partnership"
  | "feedback"
  | "other";

export type ContactMessageStatus = "unread" | "read" | "archived";

export interface ContactTypeOption {
  value: ContactMessageType;
  label: string;
}

/** One row of the inbox list (no message body). */
export interface ContactMessageSummary {
  id: number;
  name: string;
  email: string;
  contact_type: ContactMessageType;
  contact_type_label: string;
  subject: string;
  status: ContactMessageStatus;
  created_at: string;
  read_at: string | null;
  archived_at: string | null;
  emailed_at: string | null;
  notified_at: string | null;
}

/** The detail payload, which includes the plain-text body. */
export interface ContactMessageDetail extends ContactMessageSummary {
  message: string;
}

export interface ContactMessageInput {
  name: string;
  email: string;
  contact_type: ContactMessageType;
  subject: string;
  message: string;
  /** Cloudflare Turnstile token; verified server-side, never trusted here. */
  turnstile_token?: string;
  /** Honeypot. Must stay empty; the server discards submissions that fill it. */
  website?: string;
}

export interface ContactMessageFilters {
  status?: ContactMessageStatus | "all";
  contact_type?: ContactMessageType | "";
  search?: string;
  page?: number;
  per_page?: number;
  sort?: "created_at" | "status";
  direction?: "asc" | "desc";
}

export interface ContactMessageInbox extends PaginatedResponse<ContactMessageSummary> {
  counts: Record<"all" | ContactMessageStatus, number>;
}

// ---------- Subscriptions and Stripe billing (IDENTITY-116) ----------
//
// Everything below mirrors the Rails billing API. Prices and features come from
// the catalogue endpoint — never hardcode them in a component, and never treat a
// hidden/frontend-only check as authorization.
export type SubscriptionOwnerType = "personal" | "organisation";

export interface BillingOwnerParams {
  owner_type?: SubscriptionOwnerType;
  owner_id?: number;
}

export interface SubscriptionFeature {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  active: boolean;
  position: number;
}

export interface SubscriptionPlan {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  active: boolean;
  visible: boolean;
  popular: boolean;
  default: boolean;
  position: number;
  currency: string;
  yearly_price_cents: number;
  /** Decimal string, e.g. "5.00". */
  yearly_price: string;
  /** Display label, e.g. "A$5.00/year" or "Free". */
  price_label: string;
  owner_scope: "personal" | "organisation" | "both";
  /** null = unlimited, 0 = owner access only, n = explicit quota. */
  included_users: number | null;
  history_limit: number | null;
  purchasable: boolean;
  stripe_price_configured: boolean;
  features: SubscriptionFeature[];
}

export interface SubscriptionCatalogueResponse {
  data: SubscriptionPlan[];
  meta: {
    currency: string;
    billing_configured: boolean;
    enforcement_enabled: boolean;
  };
}

export interface BillingLimit {
  value: number | null;
  unlimited: boolean;
  label: string;
}

export interface BillingLimitUsage {
  limit: number | null;
  usage: number | null;
  remaining: number | null;
  unlimited: boolean;
  exceeded: boolean;
}

export interface BillingPendingChange {
  plan: { id: number; slug: string; name: string };
  requested_at: string | null;
  effective_at: string | null;
}

export interface BillingSubscriptionRecord {
  id: number;
  status: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  current_period_start: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  canceled_at: string | null;
  ended_at: string | null;
  grace_period_ends_at: string | null;
  last_synced_at: string | null;
  pending_change: BillingPendingChange | null;
}

export interface BillingStatus {
  owner: {
    type: "Account" | "Organisation";
    id: number;
    name: string;
    can_manage: boolean;
  };
  plan: SubscriptionPlan | null;
  /** A Stripe status, or "free" when the owner has no paid subscription. */
  status: string;
  entitled: boolean;
  free_fallback: boolean;
  features: SubscriptionFeature[];
  limits: { included_users: BillingLimit; history_limit: BillingLimit };
  usage: { included_users: BillingLimitUsage; history_limit: BillingLimitUsage };
  subscription: BillingSubscriptionRecord | null;
  billing_customer: { present: boolean; email: string | null };
  can_checkout: boolean;
  can_open_portal: boolean;
  can_change_plan: boolean;
}

export interface BillingHistoryEntry {
  id: number;
  plan: { id: number; slug: string; name: string } | null;
  previous_plan: { id: number; slug: string; name: string } | null;
  status: string;
  source: string;
  started_at: string | null;
  ended_at: string | null;
  canceled_at: string | null;
  created_at: string;
  stripe_subscription_id: string | null;
  metadata: Record<string, unknown>;
}

export interface BillingHistoryResponse {
  owner: { type: "Account" | "Organisation"; id: number };
  data: BillingHistoryEntry[];
}

export interface CheckoutResponse {
  checkout_url: string;
  session_id: string;
  reused: boolean;
}

export interface PortalResponse {
  portal_url: string;
}

export interface PlanChangeResponse {
  status: string;
  action?: "upgrade" | "downgrade";
  plan_slug?: string;
  effective_at?: string | null;
  message?: string;
}

export interface AdminBillingRecord {
  id: number;
  owner: { type: "Account" | "Organisation"; id: number; name: string };
  plan: { id: number; slug: string; name: string };
  status: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  grace_period_ends_at: string | null;
  last_synced_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminBillingEvent {
  id: number;
  stripe_event_id: string;
  event_type: string;
  stripe_object_id: string | null;
  status: string;
  attempts: number;
  error_message: string | null;
  received_at: string | null;
  processed_at: string | null;
  created_at: string;
}

export interface AdminBillingDiagnostics {
  billing: {
    secret_key_configured: boolean;
    publishable_key_configured: boolean;
    webhook_secret_configured: boolean;
    configured: boolean;
    enforcement_enabled: boolean;
    grace_period_days: number;
    frontend_url: string;
    success_url: string;
    cancel_url: string;
    missing_settings: string[];
    plans: Array<{
      slug: string;
      price_configured: boolean;
      price_source: string | null;
      currency: string;
      yearly_price_cents: number;
      active: boolean;
    }>;
  };
  counts: {
    billing_subscriptions: number;
    billing_customers: number;
    billing_events: number;
    failed_events: number;
    open_checkout_sessions: number;
  };
}


export interface WeatherShareCreateRequest {
  lat: number;
  lon: number;
  location_name: string;
  forecast_target_time?: string;
}

export interface WeatherShareCreateResponse {
  public_token: string;
  public_url: string;
  image_url: string | null;
  expires_at: string;
  created_at: string;
}

export interface WeatherShareMetadata {
  public_token: string;
  location_name: string;
  latitude: number;
  longitude: number;
  forecast_target_time: string | null;
  timezone: string | null;
  current: WeatherCurrent | null;
  forecast: WeatherForecastDay[];
  volleyball: WeatherVolleyball;
  image_url: string | null;
  canonical_url: string;
  expires_at: string | null;
  created_at: string;
}

/**
 * Owner-scoped billing query string. Personal billing needs no parameters — the
 * API resolves it from the session — so `personal` deliberately adds nothing.
 * There is no way to pass an owner id for a personal subscription, which is the
 * point: one account cannot address another's billing.
 */
function billingOwnerQuery(params: BillingOwnerParams): string {
  if (params.owner_type !== "organisation" || !params.owner_id) return "";
  const query = new URLSearchParams({
    owner_type: "organisation",
    owner_id: String(params.owner_id),
  });
  return `?${query.toString()}`;
}

function billingOwnerBody(params: BillingOwnerParams): Record<string, unknown> {
  if (params.owner_type !== "organisation" || !params.owner_id) return {};
  return { owner_type: "organisation", owner_id: params.owner_id };
}

export const api = {
  weather: (lat: number, lon: number, signal?: AbortSignal) =>
    fetchAPI<WeatherResponse>(
      `/weather?${new URLSearchParams({ lat: String(lat), lon: String(lon) })}`,
      { signal },
    ),
  geocode: (query: string, signal?: AbortSignal) =>
    fetchAPI<GeocodeResponse>(
      `/geocode?${new URLSearchParams({ q: query })}`,
      { signal },
    ),
  disciplines: () => fetchAPI<Discipline[]>("/disciplines"),
  skills: () => fetchAPI<Skill[]>("/skills"),
  skill: (slugOrId: string) =>
    fetchAPI<Skill>(`/skills/${encodeURIComponent(slugOrId)}`),
  drills: () => fetchAPI<Drill[]>("/drills"),
  drill: (slugOrId: string) =>
    fetchAPI<Drill>(`/drills/${encodeURIComponent(slugOrId)}`),
  videos: () => fetchAPI<VideoSummary[]>("/videos"),
  video: (id: number | string) =>
    fetchAPI<VideoSummary>(`/videos/${encodeURIComponent(String(id))}`),
  createVideo: (data: VideoInput) =>
    postJSON<VideoSummary>("/videos", { video: data }),
  updateVideo: (id: number | string, data: Partial<VideoInput>) =>
    postJSON<VideoSummary>(
      `/videos/${encodeURIComponent(String(id))}`,
      { video: data },
      "PATCH",
    ),
  deleteVideo: (id: number | string) =>
    postJSON<void>(`/videos/${encodeURIComponent(String(id))}`, {}, "DELETE"),
  createVideoReference: (
    target: VideoReferenceTarget,
    targetId: number,
    data: VideoReferenceInput,
  ) =>
    postJSON<VideoReference>(`/${target}/${targetId}/video_references`, {
      video_reference: data,
    }),
  updateVideoReference: (
    target: VideoReferenceTarget,
    targetId: number,
    id: number,
    data: VideoReferenceInput,
  ) =>
    postJSON<VideoReference>(
      `/${target}/${targetId}/video_references/${id}`,
      { video_reference: data },
      "PATCH",
    ),
  removeVideoReference: (
    target: VideoReferenceTarget,
    targetId: number,
    id: number,
  ) =>
    postJSON<void>(
      `/${target}/${targetId}/video_references/${id}`,
      {},
      "DELETE",
    ),

  // ---------- Video categories (public read) ----------
  videoCategories: () => fetchAPI<VideoCategory[]>("/video_categories"),
  videoCategory: (id: number | string) =>
    fetchAPI<VideoCategory>(
      `/video_categories/${encodeURIComponent(String(id))}`,
    ),

  // ---------- Video tags (public read, optional search) ----------
  videoTags: (search?: string) => {
    const qs = new URLSearchParams();
    if (search) qs.set("search", search);
    const query = qs.toString();
    return fetchAPI<VideoTag[]>(`/video_tags${query ? `?${query}` : ""}`);
  },
  videoTag: (id: number | string) =>
    fetchAPI<VideoTag>(`/video_tags/${encodeURIComponent(String(id))}`),
  trainingSessions: (params?: {
    starts_at_from?: string;
    starts_at_to?: string;
    status?: TrainingSessionStatus;
    /** mine=true narrows the calendar to the current player's own sessions. */
    mine?: boolean;
    training_series_id?: number;
    /** Text search on the owning organisation's name. */
    organisation?: string;
    /**
     * Radius filter: keep only sessions whose canonical venue lies within
     * `radius_km` of (latitude, longitude). All three travel together.
     */
    latitude?: number;
    longitude?: number;
    radius_km?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.starts_at_from) qs.set("starts_at_from", params.starts_at_from);
    if (params?.starts_at_to) qs.set("starts_at_to", params.starts_at_to);
    if (params?.status) qs.set("status", params.status);
    if (params?.mine) qs.set("mine", "1");
    if (params?.training_series_id)
      qs.set("training_series_id", String(params.training_series_id));
    if (params?.organisation) qs.set("organisation", params.organisation);
    if (params?.latitude !== undefined) qs.set("latitude", String(params.latitude));
    if (params?.longitude !== undefined) qs.set("longitude", String(params.longitude));
    if (params?.radius_km !== undefined) qs.set("radius_km", String(params.radius_km));
    const query = qs.toString();
    return fetchAPI<TrainingSession[]>(
      `/training_sessions${query ? `?${query}` : ""}`,
    );
  },
  trainingSession: (id: number) =>
    fetchAPI<TrainingSession>(`/training_sessions/${id}`),
  locations: (params?: {
    q?: string;
    page?: number;
    per_page?: number;
    sort?: "created_at" | "updated_at" | "title";
    direction?: "asc" | "desc";
    /**
     * Restrict to a verification state. "verified" is the one that matters
     * for attaching a venue to an organisation — the server refuses anything
     * that is not active and verified.
     */
    verification_status?: string;
    status?: string;
    /** Return every location submitted by the signed-in account, including rejected/archived rows. */
    created_by_me?: boolean;
    /** Filter by curated "place to play" classification. */
    is_place_to_play?: boolean;
  }) => {
    const qs = new URLSearchParams();
    if (params?.q) qs.set("q", params.q);
    if (params?.page) qs.set("page", String(params.page));
    if (params?.per_page) qs.set("per_page", String(params.per_page));
    if (params?.verification_status)
      qs.set("verification_status", params.verification_status);
    if (params?.status) qs.set("status", params.status);
    if (params?.created_by_me) qs.set("created_by_me", "1");
    if (params?.is_place_to_play !== undefined)
      qs.set("is_place_to_play", params.is_place_to_play ? "1" : "0");
    const query = qs.toString();
    return fetchAPI<PaginatedResponse<Location>>(`/locations${query ? `?${query}` : ""}`);
  },
  location: (idOrSlug: number | string) =>
    fetchAPI<{ location: Location }>(
      `/locations/${encodeURIComponent(String(idOrSlug))}`,
    ).then((response) => response.location),
  createLocation: (data: LocationInput) =>
    postJSON<{ location: Location }>("/locations", { location: data }).then(
      (response) => response.location,
    ),
  verifyLocation: (id: number, isPlaceToPlay?: boolean) =>
    postJSON<{ location: Location }>(
      `/locations/${encodeURIComponent(String(id))}/verify`,
      { is_place_to_play: isPlaceToPlay },
    ).then((response) => response.location),
  rejectLocation: (id: number) =>
    postJSON<{ location: Location }>(
      `/locations/${encodeURIComponent(String(id))}/reject`,
      {},
    ).then((response) => response.location),
  archiveLocation: (id: number) =>
    postJSON<{ location: Location }>(
      `/locations/${encodeURIComponent(String(id))}/archive`,
      {},
    ).then((response) => response.location),
  activateLocation: (id: number) =>
    postJSON<{ location: Location }>(
      `/locations/${encodeURIComponent(String(id))}/activate`,
      {},
    ).then((response) => response.location),
  nearbyLocations: (
    params?: {
      latitude: number;
      longitude: number;
      radius_km?: number;
      limit?: number;
    },
    signal?: AbortSignal,
  ) => {
    const qs = new URLSearchParams();
    if (params?.latitude !== undefined) qs.set("latitude", String(params.latitude));
    if (params?.longitude !== undefined) qs.set("longitude", String(params.longitude));
    if (params?.radius_km !== undefined) qs.set("radius_km", String(params.radius_km));
    if (params?.limit !== undefined) qs.set("limit", String(params.limit));
    const query = qs.toString();
    return fetchAPI<NearbyLocationsResponse>(
      `/locations/nearby${query ? `?${query}` : ""}`,
      { signal },
    );
  },
  updateLocation: (id: number, data: Partial<LocationInput>) =>
    postJSON<{ location: Location }>(
      `/locations/${encodeURIComponent(String(id))}`,
      { location: data },
      "PATCH",
    ).then((response) => response.location),
  destroyLocation: (id: number) =>
    postJSON<void>(
      `/locations/${encodeURIComponent(String(id))}`,
      {},
      "DELETE",
    ),
  locationCourts: (locationId: number) =>
    fetchAPI<{ courts: Court[] }>(`/locations/${locationId}/courts`).then((response) => response.courts),

  // ---------- Account Locations (Origin, Base, Current) ----------
  accountLocations: () =>
    fetchAPI<{ account_locations: AccountLocation[] }>("/account/locations").then(
      (response) => response.account_locations,
    ),
  createAccountLocation: (data: AccountLocationInput) =>
    postJSON<{ account_location: AccountLocation }>("/account/locations", { account_location: data }).then(
      (response) => response.account_location,
    ),
  updateAccountLocation: (id: number, data: Partial<AccountLocationInput>) =>
    postJSON<{ account_location: AccountLocation }>(
      `/account/locations/${id}`,
      { account_location: data },
      "PATCH",
    ).then((response) => response.account_location),
  deleteAccountLocation: (id: number) =>
    postJSON<void>(`/account/locations/${id}`, {}, "DELETE"),

  createTrainingSession: (data: TrainingSessionInput) =>
    postJSON<TrainingSession>("/training_sessions", { training_session: data }),
  updateTrainingSession: (id: number, data: Partial<TrainingSessionInput>) =>
    postJSON<TrainingSession>(
      `/training_sessions/${id}`,
      { training_session: data },
      "PATCH",
    ),
  deleteTrainingSession: (id: number) =>
    postJSON<void>(`/training_sessions/${id}`, {}, "DELETE"),

  // ---------- Recurring training (IDENTITY-184) ----------
  trainingTemplates: (params?: {
    status?: TrainingTemplateStatus;
    include_archived?: boolean;
    organisation_id?: number;
    group_id?: number;
    coach_profile_id?: number;
    q?: string;
    page?: number;
    per_page?: number;
    sort?: "created_at" | "updated_at" | "title";
    direction?: "asc" | "desc";
  }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set("status", params.status);
    if (params?.include_archived) qs.set("include_archived", "1");
    if (params?.organisation_id)
      qs.set("organisation_id", String(params.organisation_id));
    if (params?.group_id) qs.set("group_id", String(params.group_id));
    if (params?.coach_profile_id)
      qs.set("coach_profile_id", String(params.coach_profile_id));
    if (params?.q) qs.set("q", params.q);
    if (params?.page) qs.set("page", String(params.page));
    if (params?.per_page) qs.set("per_page", String(params.per_page));
    const query = qs.toString();
    return fetchAPI<PaginatedResponse<TrainingTemplate>>(
      `/training_templates${query ? `?${query}` : ""}`,
    );
  },
  trainingTemplate: (id: number) =>
    fetchAPI<{ training_template: TrainingTemplate }>(
      `/training_templates/${id}`,
    ).then((response) => response.training_template),
  createTrainingTemplate: (data: TrainingTemplateInput) =>
    postJSON<{ training_template: TrainingTemplate }>("/training_templates", {
      training_template: data,
    }).then((response) => response.training_template),
  updateTrainingTemplate: (
    id: number,
    data: Partial<TrainingTemplateInput>,
  ) =>
    postJSON<{ training_template: TrainingTemplate }>(
      `/training_templates/${id}`,
      { training_template: data },
      "PATCH",
    ).then((response) => response.training_template),
  archiveTrainingTemplate: (id: number) =>
    postJSON<{ training_template: TrainingTemplate }>(
      `/training_templates/${id}/archive`,
      {},
    ).then((response) => response.training_template),
  restoreTrainingTemplate: (id: number) =>
    postJSON<{ training_template: TrainingTemplate }>(
      `/training_templates/${id}/restore`,
      {},
    ).then((response) => response.training_template),
  cloneTrainingTemplate: (id: number) =>
    postJSON<{ training_template: TrainingTemplate }>(
      `/training_templates/${id}/clone`,
      {},
    ).then((response) => response.training_template),

  previewTrainingSeries: (data: TrainingSeriesInput) =>
    postJSON<TrainingSeriesPreview>("/training_series/preview", {
      training_series: data,
    }),
  trainingSeriesList: (params?: {
    status?: TrainingSeriesStatus;
    training_template_id?: number;
    organisation_id?: number;
    from?: string;
    to?: string;
    upcoming?: boolean;
    page?: number;
    per_page?: number;
    sort?: "created_at" | "updated_at" | "title";
    direction?: "asc" | "desc";
  }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set("status", params.status);
    if (params?.training_template_id)
      qs.set("training_template_id", String(params.training_template_id));
    if (params?.organisation_id)
      qs.set("organisation_id", String(params.organisation_id));
    if (params?.from) qs.set("from", params.from);
    if (params?.to) qs.set("to", params.to);
    if (params?.upcoming) qs.set("upcoming", "1");
    if (params?.page) qs.set("page", String(params.page));
    if (params?.per_page) qs.set("per_page", String(params.per_page));
    const query = qs.toString();
    return fetchAPI<PaginatedResponse<TrainingSeries>>(
      `/training_series${query ? `?${query}` : ""}`,
    );
  },
  trainingSeries: (id: number) =>
    fetchAPI<{ training_series: TrainingSeries }>(
      `/training_series/${id}`,
    ).then((response) => response.training_series),
  createTrainingSeries: (data: TrainingSeriesInput) =>
    postJSON<TrainingSeriesCreateResponse>("/training_series", {
      training_series: data,
    }),
  trainingSeriesSessions: (
    id: number,
    params?: {
      status?: TrainingSessionStatus;
      from?: string;
      to?: string;
      page?: number;
      per_page?: number;
    sort?: "created_at" | "updated_at" | "title";
    direction?: "asc" | "desc";
    },
  ) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set("status", params.status);
    if (params?.from) qs.set("from", params.from);
    if (params?.to) qs.set("to", params.to);
    if (params?.page) qs.set("page", String(params.page));
    if (params?.per_page) qs.set("per_page", String(params.per_page));
    const query = qs.toString();
    return fetchAPI<PaginatedResponse<TrainingSession>>(
      `/training_series/${id}/sessions${query ? `?${query}` : ""}`,
    );
  },
  bulkCancelTrainingSeries: (
    id: number,
    data: { session_ids: number[]; reason: string; notify_participants?: boolean },
  ) =>
    postJSON<TrainingSeriesBulkResult>(
      `/training_series/${id}/bulk_cancel`,
      data,
    ),
  bulkDeleteTrainingSeries: (id: number, sessionIds: number[]) =>
    postJSON<TrainingSeriesDeleteResult>(
      `/training_series/${id}/bulk_delete`,
      { session_ids: sessionIds },
    ),
  stopTrainingSeries: (id: number, reason?: string) =>
    postJSON<{ training_series: TrainingSeries; changed: boolean }>(
      `/training_series/${id}/stop`,
      { reason },
    ),
  cancelFutureTrainingSeries: (
    id: number,
    data: { from: string; reason: string; notify_participants?: boolean },
  ) =>
    postJSON<TrainingSeriesBulkResult>(
      `/training_series/${id}/cancel_future`,
      data,
    ),
  updateFutureTrainingSeries: (
    id: number,
    data: {
      effective_from: string;
      changes: TrainingSeriesOverrides;
      overwrite_overrides?: boolean;
    },
  ) =>
    postJSON<TrainingSeriesFutureEditResult>(
      `/training_series/${id}/update_future`,
      data,
    ),
  splitTrainingSeries: (
    id: number,
    data: {
      effective_from: string;
      reason: string;
      recurrence: {
        weekdays?: string[];
        local_start_time?: string;
        duration_minutes?: number;
        time_zone?: string;
        interval?: number;
        ends_on?: string;
        overrides?: TrainingSeriesOverrides;
      };
      discard_overrides?: boolean;
    },
  ) =>
    postJSON<TrainingSeriesSplitResult>(`/training_series/${id}/split`, data),

  // ---------- Legacy identity search (staff only) ----------
  /**
   * The identity typeahead: a bare array, hard-capped server-side at 25. It is a
   * shape stays stable for profile creation and organisation roster workflows.
   */
  people: (params?: { q?: string; email?: string }) => {
    const qs = new URLSearchParams();
    if (params?.q) qs.set("q", params.q);
    if (params?.email) qs.set("email", params.email);
    const query = qs.toString();
    return fetchAPI<PersonIdentity[]>(
      `/accounts/search${query ? `?${query}` : ""}`,
    );
  },

  // ---------- Players (read: training managers; create: coach/admin) ----------
  /**
   * Paginated catalogue (`{ data, meta }`, 20 per page by default).
   * The training form's player picker asks for `include_private` (plus a
   * `per_page` big enough to hold the roster), so it can filter locally while
   * a coach types — visibility never blocks scheduling.
   */
  players: async (params?: {
    q?: string;
    email?: string;
    status?: ProfileStatus;
    include_private?: boolean;
    mine?: boolean;
    page?: number;
    per_page?: number;
    sort?: "created_at" | "updated_at" | "title";
    direction?: "asc" | "desc";
  }) => {
    const qs = new URLSearchParams();
    if (params?.q) qs.set("q", params.q);
    if (params?.email) qs.set("email", params.email);
    if (params?.status) qs.set("status", params.status);
    if (params?.include_private) qs.set("include_private", "1");
    if (params?.mine) qs.set("mine", "1");
    if (params?.page) qs.set("page", String(params.page));
    if (params?.per_page) qs.set("per_page", String(params.per_page));
    const query = qs.toString();
    const response = await fetchAPI<Player[] | PaginatedResponse<Player>>(
      `/players${query ? `?${query}` : ""}`,
    );
    return normalizePaginatedResponse(response);
  },
  player: (id: number) => fetchAPI<Player>(`/players/${id}`),
  createPlayer: (data: PlayerInput) =>
    postJSON<PlayerCreateResponse>("/players", { player: data }),
  /**
   * Correct a player's own attributes or the person's contact details. The
   * response carries `possible_duplicates` again: a correction is exactly when
   * a duplicate shows up. `person_id` is rejected by the API — re-pointing a
   * profile is a merge, not an edit.
   */
  updatePlayer: (id: number, data: PlayerInput) =>
    postJSON<PlayerCreateResponse>(`/players/${id}`, { player: data }, "PATCH"),
  deletePlayer: (id: number) => postJSON<void>(`/players/${id}`, {}, "DELETE"),
  mergePlayerProfile: (
    id: number,
    canonicalProfileId: number,
    reason: string,
    resolutions?: Record<string, Record<string, string>>,
  ) =>
    postJSON<ProfileMergeResult>(`/players/${id}/merge`, {
      canonical_profile_id: canonicalProfileId,
      reason,
      ...(resolutions && Object.keys(resolutions).length > 0 ? { resolutions } : {}),
    }),

  /** Marks a player profile as the primary profile for its account. */
  setPlayerPrimary: (id: number) =>
    postJSON<Player & { is_primary: boolean }>(`/players/${id}/set_primary`, {}, "PATCH"),

  // ---------- Player claims (self-service request; coach/admin review) ----------
  playerProfileCandidates: () =>
    fetchAPI<
      PlayerProfileCandidate[] | PaginatedResponse<PlayerProfileCandidate>
    >("/player_claims/candidates?per_page=100").then(
      (response) => normalizePaginatedResponse(response).data,
    ),
  profileCandidates: (type: "PlayerProfile" | "CoachProfile") =>
    fetchAPI<
      PlayerProfileCandidate[] | PaginatedResponse<PlayerProfileCandidate>
    >(`/player_claims/candidates?claimable_type=${type}&per_page=100`).then(
      (response) => normalizePaginatedResponse(response).data,
    ),
  searchProfileCandidates: async (params: {
    type: "PlayerProfile" | "CoachProfile";
    q?: string;
    organisationId?: number;
    page?: number;
    perPage?: number;
  }) => {
    const query = new URLSearchParams({
      claimable_type: params.type,
      page: String(params.page ?? 1),
      per_page: String(params.perPage ?? 20),
    });
    if (params.q?.trim()) query.set("q", params.q.trim());
    if (params.organisationId)
      query.set("organisation_id", String(params.organisationId));
    const response = await fetchAPI<PaginatedResponse<PlayerProfileCandidate>>(
      `/player_claims/candidates?${query}`,
    );
    return normalizePaginatedResponse(response);
  },
  playerClaims: () =>
    fetchAPI<PlayerClaim[] | PaginatedResponse<PlayerClaim>>(
      "/player_claims?per_page=100",
    ).then((response) => normalizePaginatedResponse(response).data),
  managementPlayerClaims: (
    params: {
      status?: string;
      claimableType?: string;
      page?: number;
      perPage?: number;
    } = {},
  ) => {
    const query = new URLSearchParams({
      management: "1",
      page: String(params.page ?? 1),
      per_page: String(params.perPage ?? 20),
    });
    if (params.status) query.set("status", params.status);
    if (params.claimableType) query.set("claimable_type", params.claimableType);
    return fetchAPI<PaginatedResponse<ManagementClaim>>(
      `/player_claims?${query}`,
    );
  },
  requestPlayerClaim: (playerProfileId: number) =>
    postJSON<PlayerClaim>("/player_claims", {
      player_profile_id: playerProfileId,
    }),
  requestProfileClaim: (
    type: "PlayerProfile" | "CoachProfile",
    profileId: number,
  ) =>
    postJSON<PlayerClaim>("/player_claims", {
      claimable_type: type,
      claimable_id: profileId,
    }),
  approvePlayerClaim: (
    id: number,
    verificationMethod: NonNullable<PlayerClaim["verification_method"]>,
  ) =>
    postJSON<PlayerClaim>(`/player_claims/${id}/approve`, {
      verification_method: verificationMethod,
    }),
  rejectPlayerClaim: (id: number, rejectionReason: string) =>
    postJSON<PlayerClaim>(`/player_claims/${id}/reject`, {
      rejection_reason: rejectionReason,
    }),
  cancelPlayerClaim: (id: number) =>
    postJSON<PlayerClaim>(`/player_claims/${id}/cancel`, {}),

  // ---------- Claim invitations (unified: player profile, coach profile, person) ----------

  /**
   * Invitations for any claimable subject. A matching verified email links
   * immediately even when the link is shared manually; an open invitation
   * without a recipient email files a request for review.
   */
  claimInvitations: (
    claimableType?: ClaimInvitation["claimable_type"],
    claimableId?: number,
  ) =>
    fetchAPI<ClaimInvitation[]>(
      claimableType && claimableId
        ? `/claim_invitations?claimable_type=${claimableType}&claimable_id=${claimableId}`
        : "/claim_invitations",
    ),
  managementClaimInvitations: (
    params: {
      status?: string;
      claimableType?: string;
      page?: number;
      perPage?: number;
    } = {},
  ) => {
    const query = new URLSearchParams({
      management: "1",
      page: String(params.page ?? 1),
      per_page: String(params.perPage ?? 20),
    });
    if (params.status) query.set("status", params.status);
    if (params.claimableType) query.set("claimable_type", params.claimableType);
    return fetchAPI<PaginatedResponse<ClaimInvitation>>(
      `/claim_invitations?${query}`,
    );
  },
  managementClaimables: (
    params: {
      claimableType?: string;
      status?: string;
      linkState?: string;
      q?: string;
      page?: number;
      perPage?: number;
    } = {},
  ) => {
    const query = new URLSearchParams({
      page: String(params.page ?? 1),
      per_page: String(params.perPage ?? 20),
    });
    if (params.claimableType) query.set("claimable_type", params.claimableType);
    if (params.status) query.set("status", params.status);
    if (params.linkState) query.set("link_state", params.linkState);
    if (params.q?.trim()) query.set("q", params.q.trim());
    return fetchAPI<PaginatedResponse<ManagementClaimableProfile>>(
      `/claim_invitations/claimables?${query}`,
    );
  },
  receivedClaimInvitations: () =>
    fetchAPI<ClaimInvitation[]>("/claim_invitations/received"),
  acceptReceivedClaimInvitation: (id: number) =>
    postJSON<ClaimRedemptionOutcome>(`/claim_invitations/${id}/accept`, {}),
  declineReceivedClaimInvitation: (id: number) =>
    postJSON<ClaimInvitation>(`/claim_invitations/${id}/decline`, {}),
  createClaimInvitation: (
    claimableType: ClaimInvitation["claimable_type"],
    claimableId: number,
    inviteeEmail?: string,
  ) =>
    postJSON<{
      invitation: ClaimInvitation;
      token: string;
      email_delivered: boolean;
    }>("/claim_invitations", {
      claimable_type: claimableType,
      claimable_id: claimableId,
      invitee_email: inviteeEmail,
    }),
  redeemClaimInvitation: (token: string) =>
    postJSON<ClaimRedemptionOutcome>("/claim_invitations/redeem", { token }),
  revokeClaimInvitation: (id: number) =>
    postJSON<ClaimInvitation>(`/claim_invitations/${id}/revoke`, {}),

  /** @deprecated Use the unified `claimInvitations` family above. */
  playerClaimInvitations: (playerProfileId: number) =>
    fetchAPI<ClaimInvitation[]>(
      `/player_claim_invitations?player_profile_id=${playerProfileId}`,
    ),
  playerClaimInvitation: (id: number) =>
    fetchAPI<ClaimInvitation>(`/player_claim_invitations/${id}`),
  /**
   * Restrict the invitation to one address: only a signed-in Person whose
   * email matches may redeem it. Omit for an open bearer link (today's
   * behaviour). The server lowercases and trims before comparing.
   */
  createPlayerClaimInvitation: (
    playerProfileId: number,
    inviteeEmail?: string,
  ) =>
    postJSON<CreatedPlayerClaimInvitation>("/player_claim_invitations", {
      player_profile_id: playerProfileId,
      invitee_email: inviteeEmail,
    }),
  redeemPlayerClaimInvitation: (token: string) =>
    postJSON<ClaimRedemptionOutcome>("/player_claim_invitations/redeem", {
      token,
    }),
  revokePlayerClaimInvitation: (id: number) =>
    postJSON<ClaimInvitation>(`/player_claim_invitations/${id}/revoke`, {}),

  // ---------- Coaches (read: training managers; create: coach/admin) ----------
  /** Paginated catalogue — see `players`. */
  coaches: async (params?: {
    q?: string;
    email?: string;
    status?: ProfileStatus;
    include_private?: boolean;
    mine?: boolean;
    page?: number;
    per_page?: number;
    sort?: "created_at" | "updated_at" | "title";
    direction?: "asc" | "desc";
  }) => {
    const qs = new URLSearchParams();
    if (params?.q) qs.set("q", params.q);
    if (params?.email) qs.set("email", params.email);
    if (params?.status) qs.set("status", params.status);
    if (params?.include_private) qs.set("include_private", "1");
    if (params?.mine) qs.set("mine", "1");
    if (params?.page) qs.set("page", String(params.page));
    if (params?.per_page) qs.set("per_page", String(params.per_page));
    const query = qs.toString();
    const response = await fetchAPI<Coach[] | PaginatedResponse<Coach>>(
      `/coaches${query ? `?${query}` : ""}`,
    );
    return normalizePaginatedResponse(response);
  },
  coach: (id: number) => fetchAPI<Coach>(`/coaches/${id}`),
  createCoach: (data: CoachInput) =>
    postJSON<CoachCreateResponse>("/coaches", { coach: data }),
  /** See `updatePlayer` — same contract, same rules. */
  updateCoach: (id: number, data: CoachInput) =>
    postJSON<CoachCreateResponse>(`/coaches/${id}`, { coach: data }, "PATCH"),
  deleteCoach: (id: number) => postJSON<void>(`/coaches/${id}`, {}, "DELETE"),
  mergeCoachProfile: (
    id: number,
    canonicalProfileId: number,
    reason: string,
    resolutions?: Record<string, Record<string, string>>,
  ) =>
    postJSON<ProfileMergeResult>(`/coaches/${id}/merge`, {
      canonical_profile_id: canonicalProfileId,
      reason,
      ...(resolutions && Object.keys(resolutions).length > 0 ? { resolutions } : {}),
    }),

  /** Marks a coach profile as the primary profile for its account. */
  setCoachPrimary: (id: number) =>
    postJSON<Coach & { is_primary: boolean }>(`/coaches/${id}/set_primary`, {}, "PATCH"),

  // ---------- Assessments (canonical score is derived by the server) ----------
  assessments: (filters: AssessmentFilters = {}) => {
    const qs = new URLSearchParams();
    if (filters.player_id != null)
      qs.set("player_id", String(filters.player_id));
    if (filters.coach_id != null) qs.set("coach_id", String(filters.coach_id));
    if (filters.discipline_id != null)
      qs.set("discipline_id", String(filters.discipline_id));
    if (filters.training_session_id != null)
      qs.set("training_session_id", String(filters.training_session_id));
    if (filters.status) qs.set("status", filters.status);
    if (filters.mine) qs.set("mine", "1");
    if (filters.page != null) qs.set("page", String(filters.page));
    if (filters.per_page != null) qs.set("per_page", String(filters.per_page));
    const query = qs.toString();
    return fetchAPI<PaginatedResponse<Assessment>>(
      `/assessments${query ? `?${query}` : ""}`,
    );
  },
  assessment: (id: number) => fetchAPI<Assessment>(`/assessments/${id}`),
  createAssessment: (data: AssessmentInput) =>
    postJSON<Assessment>("/assessments", { assessment: data }),
  updateAssessment: (id: number, data: AssessmentUpdateInput) =>
    postJSON<Assessment>(`/assessments/${id}`, { assessment: data }, "PATCH"),
  assessmentDefinitions: (status?: AssessmentDefinitionStatus) =>
    fetchAPI<PaginatedResponse<AssessmentDefinition>>(
      `/assessment_definitions${status ? `?status=${encodeURIComponent(status)}` : ""}`,
    ),
  assessmentDefinition: (id: number) =>
    fetchAPI<AssessmentDefinition>(`/assessment_definitions/${id}`),
  createAssessmentDefinition: (data: AssessmentDefinitionInput) =>
    postJSON<AssessmentDefinition>("/assessment_definitions", {
      assessment_definition: data,
    }),
  updateAssessmentDefinition: (
    id: number,
    data: Partial<AssessmentDefinitionInput>,
  ) =>
    postJSON<AssessmentDefinition>(
      `/assessment_definitions/${id}`,
      { assessment_definition: data },
      "PATCH",
    ),
  reorderAssessmentDefinition: (id: number, ids: number[]) =>
    postJSON<AssessmentDefinition>(
      `/assessment_definitions/${id}/reorder`,
      { ids },
      "PATCH",
    ),
  /**
   * Soft delete: archives a definition so it drops out of circulation but is kept,
   * and can be brought back. Never blocked by usage — hiding a configuration people
   * are still scoring against loses nothing. Admin only.
   */
  archiveAssessmentDefinition: (id: number) =>
    postJSON<AssessmentDefinition>(
      `/assessment_definitions/${id}/archive`,
      {},
      "POST",
    ),
  /** Undo an archive, returning the definition to draft. Admin only. */
  restoreAssessmentDefinition: (id: number) =>
    postJSON<AssessmentDefinition>(
      `/assessment_definitions/${id}/restore`,
      {},
      "POST",
    ),
  /**
   * Hard delete, admin only, and only for a definition nothing references. The
   * server refuses when it is in use, so `deletable` is the gate to check first:
   * it is what the UI uses to explain the refusal instead of offering a dead button.
   */
  deleteAssessmentDefinition: (id: number) =>
    postJSON<{ message: string; id: number }>(
      `/assessment_definitions/${id}`,
      {},
      "DELETE",
    ),
  // ---- Coaching relationships (PlayerCoach, plan Phase 5) ------------------
  /**
   * The periods of coaching for one side of the relationship. `status` narrows
   * to `current` (end_date NULL) or `historical`; the default returns both, so a
   * detail page can render the running relationship above its own history in one
   * request. Not paginated: a person has a handful of coaches or players.
   */
  playerCoaches: async (params: {
    player_profile_id?: number;
    coach_profile_id?: number;
    status?: "current" | "historical" | "all";
  }) => {
    const qs = new URLSearchParams();
    if (params.player_profile_id)
      qs.set("player_profile_id", String(params.player_profile_id));
    if (params.coach_profile_id)
      qs.set("coach_profile_id", String(params.coach_profile_id));
    if (params.status) qs.set("status", params.status);
    const query = qs.toString();
    const response = await fetchAPI<{ data: PlayerCoach[] }>(
      `/player_coaches${query ? `?${query}` : ""}`,
    );
    return response.data ?? [];
  },
  /**
   * Open a new period. The server refuses a second open period for the same
   * pair with 409 and a coach may only record their own coaching (admin may
   * record any) — those come back as an error, never as a silent second row.
   */
  createPlayerCoach: (data: PlayerCoachInput) =>
    postJSON<PlayerCoach>("/player_coaches", { player_coach: data }),
  /** Correct the dates of a period. Re-pointing it is a new relationship. */
  updatePlayerCoach: (id: number, data: Partial<PlayerCoachInput>) =>
    postJSON<PlayerCoach>(
      `/player_coaches/${id}`,
      { player_coach: data },
      "PATCH",
    ),
  /**
   * End the period. Deliberately `POST /end_relationship`, not DELETE: an ended
   * relationship is the context that makes a past assessment explicable, so the
   * row survives with an end date. Resuming later is a *new* period.
   */
  endPlayerCoach: (id: number, endDate?: string) =>
    postJSON<PlayerCoach>(
      `/player_coaches/${id}/end_relationship`,
      { player_coach: endDate ? { end_date: endDate } : {} },
      "POST",
    ),

  // ---- Organisations -------------------------------------------------------
  /**
   * `tree` asks for the whole hierarchy unpaginated, for the tree view. A page
   * boundary is meaningless there: a child whose parent is on another page has
   * nothing to be drawn under, and a client walking from the roots loses it.
   *
   * `mine` narrows to the organisations the caller actively belongs to — the
   * choices worth offering an ordinary person creating a group. Admins and
   * curators instead receive every active organisation they may create for.
   */
  organisations: (
    status?: string,
    type?: string,
    tree = false,
    mine = false,
    roles?: string,
  ) => {
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    if (type) params.set("organisation_type", type);
    if (tree) params.set("tree", "1");
    if (mine) params.set("mine", "1");
    if (roles) params.set("roles", roles);
    const query = params.toString();
    return fetchAPI<PaginatedResponse<Organisation>>(
      `/organisations${query ? `?${query}` : ""}`,
    );
  },
  nearbyOrganisations: (
    params: {
      latitude: number;
      longitude: number;
      radius_km?: number;
      limit?: number;
    },
    signal?: AbortSignal,
  ) => {
    const query = new URLSearchParams({
      latitude: String(params.latitude),
      longitude: String(params.longitude),
    });
    if (params.radius_km !== undefined)
      query.set("radius_km", String(params.radius_km));
    if (params.limit !== undefined) query.set("limit", String(params.limit));
    return fetchAPI<NearbyOrganisationsResponse>(
      `/organisations/nearby?${query}`,
      { signal },
    );
  },
  organisation: (identifier: number | string) =>
    fetchAPI<Organisation>(`/organisations/${identifier}`),
  organisationCoaches: (id: number) =>
    fetchAPI<{ coaches: OrganisationCoach[] }>(
      `/organisations/${id}/coaches`,
    ).then((response) => response.coaches),
  createOrganisation: (data: OrganisationInput) =>
    postJSON<Organisation>("/organisations", { organisation: data }),
  updateOrganisation: (id: number, data: Partial<OrganisationInput>) =>
    postJSON<Organisation>(
      `/organisations/${id}`,
      { organisation: data },
      "PATCH",
    ),
  archiveOrganisation: (id: number) =>
    postJSON<Organisation>(`/organisations/${id}/archive`, {}),
  restoreOrganisation: (id: number) =>
    postJSON<Organisation>(`/organisations/${id}/restore`, {}),
  /**
   * Hard delete, and unlike every archival action above it is not reversible.
   *
   * The server refuses it for an organisation with children or members, so a
   * 409 here is a normal answer rather than an error: a real club is archived,
   * and only a mistake is deleted.
   */
  deleteOrganisation: (id: number) =>
    postJSON<{ message: string; id: number }>(
      `/organisations/${id}`,
      {},
      "DELETE",
    ),
  /**
   * The personal watchlist bookmark, mirroring followTournament. Following
   * needs no membership — any signed-in account may follow an organisation —
   * and the returned payload reports the refreshed `my_following` state.
   */
  followOrganisation: (id: number) =>
    postJSON<Organisation>(`/organisations/${id}/follow`, {}),
  /** Both directions are idempotent server-side; unfollowing returns no body. */
  unfollowOrganisation: (id: number) =>
    postJSON<void>(`/organisations/${id}/follow`, {}, "DELETE"),

  // ---------- Organisation locations -----------------------------------------
  // The venues an organisation uses. Attaching a location is what makes it
  // eligible to be that organisation's default, so the two are separate calls:
  // attach first, then mark the default.

  /**
   * The locations attached to an organisation, each carrying the attachment's
   * own `association_id` and whether it is the default.
   */
  organisationLocations: (id: number) =>
    fetchAPI<{ locations: OrganisationLocation[] }>(
      `/organisations/${id}/locations`,
    ),
  /**
   * Attach a location to an organisation. The server refuses anything that is
   * not active and verified, and re-attaching an existing location updates its
   * note rather than duplicating the row.
   */
  createOrganisationLocation: (
    id: number,
    locationId: number,
    notes?: string | null,
  ) =>
    postJSON<{ organisation_location: OrganisationLocation }>(
      `/organisations/${id}/locations`,
      {
        organisation_location: {
          location_id: locationId,
          ...(notes ? { notes } : {}),
        },
      },
    ),
  /**
   * Detach a location. The address is the *attachment's* id, not the
   * location's. The server refuses to detach the current default — clear the
   * default first.
   */
  destroyOrganisationLocation: (id: number, associationId: number) =>
    postJSON<void>(
      `/organisations/${id}/locations/${associationId}`,
      {},
      "DELETE",
    ),

  // ---------- Organisation membership -----------------------------------------
  // Delegated to the organisation's own officers, not the site admin, so these
  // read a roster that may be far narrower than the full list.

  /** The roster. Managers see everyone; others see only their own row and history. */
  organisationMembers: (id: number) =>
    fetchAPI<OrganisationMembershipList>(`/organisations/${id}/members`),
  organisationMemberCandidates: (id: number, q: string) => {
    const qs = new URLSearchParams();
    qs.set("q", q);
    return fetchAPI<{ data: OrganisationMemberCandidate[] }>(
      `/organisations/${id}/member_candidates?${qs.toString()}`,
    ).then((response) => response.data);
  },
  /**
   * Invite someone. Defaults to a `pending` invitation server-side — adding
   * somebody to a roster is an invitation, not a grant.
   */
  addOrganisationMember: (
    id: number,
    member: number | OrganisationMemberInput,
    data: { role?: OrganisationMembershipRole; status?: string } = {},
  ) =>
    postJSON<OrganisationMembership>(`/organisations/${id}/members`, {
      membership:
        typeof member === "number"
          ? { account_id: member, ...data }
          : { ...member, ...data },
    }),
  /** Adds the caller-created player/coach profile; the server scopes this to that profile only. */
  addProfileToOrganisation: (
    id: number,
    profile: { type: "PlayerProfile" | "CoachProfile"; id: number },
  ) =>
    postJSON<OrganisationMembership>(
      `/organisations/${id}/memberships/profile`,
      {
        memberable_type: profile.type,
        memberable_id: profile.id,
      },
    ),
  removeProfileFromOrganisation: (
    id: number,
    profile: { type: "PlayerProfile" | "CoachProfile"; id: number },
  ) =>
    postJSON<OrganisationMembershipEnded>(
      `/organisations/${id}/memberships/profile`,
      {
        memberable_type: profile.type,
        memberable_id: profile.id,
      },
      "DELETE",
    ),
  updateOrganisationMember: (
    id: number,
    accountId: number,
    data: { role?: OrganisationMembershipRole; status?: string },
  ) =>
    postJSON<OrganisationMembership>(
      `/organisations/${id}/members/${accountId}`,
      {
        membership: data,
      },
      "PATCH",
    ),
  updateOrganisationMembership: (
    id: number,
    membershipId: number,
    data: { role?: OrganisationMembershipRole; status?: string },
  ) =>
    postJSON<OrganisationMembership>(
      `/organisations/${id}/memberships/${membershipId}`,
      {
        membership: data,
      },
      "PATCH",
    ),
  /**
   * Leave or withdraw. A real member's membership ends and the row survives; an
   * unaccepted invitation is withdrawn and removed. `removed` says which happened.
   */
  endOrganisationMember: (id: number, accountId: number) =>
    postJSON<OrganisationMembershipEnded>(
      `/organisations/${id}/members/${accountId}`,
      {},
      "DELETE",
    ),
  endOrganisationMembership: (id: number, membershipId: number) =>
    postJSON<OrganisationMembershipEnded>(
      `/organisations/${id}/memberships/${membershipId}`,
      {},
      "DELETE",
    ),
  /**
   * Ends the current user's own organisation membership (self-service leave).
   * Counterpart to `joinOrganisation` — no admin authority required.
   */
  leaveOrganisation: (id: number) =>
    postJSON<OrganisationMembershipEnded>(
      `/organisations/${id}/memberships/leave`,
      {},
      "DELETE",
    ),
  /**
   * Uploads or replaces a logo. Multipart, and on its own route so the JSON
   * `update` above keeps a single content-type contract. The server validates
   * content type, size and pixel dimensions.
   */
  uploadOrganisationLogo: (id: number, file: File) => {
    const form = new FormData();
    form.append("logo", file);
    return postFormData<Organisation>(`/organisations/${id}/logo`, form);
  },

  assessmentSessions: (params?: { page?: number; per_page?: number }) => {
    const qs = new URLSearchParams();
    if (params?.page) qs.set("page", String(params.page));
    if (params?.per_page) qs.set("per_page", String(params.per_page));
    const query = qs.toString();
    return fetchAPI<{
      assessment_sessions: AssessmentSession[];
      meta: PaginationMeta;
    }>(`/assessment_sessions${query ? `?${query}` : ""}`);
  },
  assessmentSession: (id: number) =>
    fetchAPI<{ assessment_session: AssessmentSession }>(
      `/assessment_sessions/${id}`,
    ),
  createAssessmentSession: (data: AssessmentSessionInput) =>
    postJSON<{ assessment_session: AssessmentSession }>(
      "/assessment_sessions",
      {
        assessment_session: data,
      },
    ),
  updateAssessmentSession: (
    id: number,
    data: Partial<AssessmentSessionInput>,
  ) =>
    postJSON<{ assessment_session: AssessmentSession }>(
      `/assessment_sessions/${id}`,
      { assessment_session: data },
      "PATCH",
    ),
  addAssessmentSessionPlayers: (
    id: number,
    players: AssessmentSessionPlayerInput[],
  ) =>
    postJSON<{ assessment_session: AssessmentSession; added: number }>(
      `/assessment_sessions/${id}/add_players`,
      { players },
    ),
  removeAssessmentSessionPlayers: (id: number, playerProfileIds: number[]) =>
    postJSON<{ assessment_session: AssessmentSession; removed: number }>(
      `/assessment_sessions/${id}/remove_players`,
      { player_profile_ids: playerProfileIds },
      "PATCH",
    ),
  saveAssessmentSessionScores: (
    id: number,
    scores: AssessmentSessionScoreInput[],
  ) =>
    postJSON<{ assessment_session: AssessmentSession }>(
      `/assessment_sessions/${id}/scores`,
      { scores },
      "PUT",
    ),
  publishAssessmentSession: (id: number) =>
    postJSON<{ assessment_session: AssessmentSession }>(
      `/assessment_sessions/${id}/publish`,
      {},
      "POST",
    ),
  /**
   * Retract a published session. Reversible by an admin via `restore`; deleting
   * is a separate, admin-only, irreversible route.
   */
  withdrawAssessmentSession: (id: number) =>
    postJSON<{ assessment_session: AssessmentSession }>(
      `/assessment_sessions/${id}/withdraw`,
      {},
      "POST",
    ),
  /** Admin only. `to` is "draft" or "published". */
  restoreAssessmentSession: (id: number, to: "draft" | "published") =>
    postJSON<{ assessment_session: AssessmentSession }>(
      `/assessment_sessions/${id}/restore`,
      { to_status: to },
      "POST",
    ),
  /**
   * Discard a draft session. A published or withdrawn one may be deleted by an
   * admin only, as the escape hatch for a publication that should not have
   * happened.
   */
  deleteAssessmentSession: (id: number) =>
    postJSON<{ message: string; id: number }>(
      `/assessment_sessions/${id}`,
      {},
      "DELETE",
    ),
  assessmentSessionRanking: (id: number) =>
    fetchAPI<{
      assessment_session: {
        id: number;
        name: string;
        status: AssessmentSessionStatus;
        scheduled_on: string;
        assessment_definition: AssessmentSessionDefinition;
      };
      ranking: AssessmentSessionRankingRow[];
      incomplete: AssessmentSessionRankingRow[];
      excluded: AssessmentSessionRankingRow[];
    }>(`/assessment_sessions/${id}/ranking`),

  // --- Visibility & Sharing ---
  /** Get session by public slug (authenticated). */
  assessmentSessionBySlug: (publicSlug: string) =>
    fetchAPI<{ assessment_session: AssessmentSession }>(
      `/assessment_sessions/${publicSlug}`,
    ),

  /** Get session by share token (UNAUTHENTICATED). */
  assessmentSessionByShareToken: (shareToken: string) =>
    fetchAPI<{ assessment_session: AssessmentSession }>(
      `/assessment_sessions/share/${shareToken}`,
      { headers: {} },
    ),

  /** Regenerate share link (management only, session must be unlisted). */
  regenerateAssessmentSessionShareLink: (id: number) =>
    postJSON<{ share_url: string }>(
      `/assessment_sessions/${id}/regenerate_share_link`,
      {},
      "POST",
    ),

  // ---------- Groups (Phase A / D23) ----------
  // Full catalogue read is open to training managers; `joinable` is the narrow
  // self-service catalogue for a caller's organisations. Any player, coach,
  // curator, or admin can create a group. Update/delete retain ownership rules.
  // The picker asks for `include_private` because visibility is presentation
  // only — a coach may schedule any group they can see the name of.
  groups: async (params?: {
    q?: string;
    status?: GroupStatus | "all";
    include_private?: boolean;
    mine?: boolean;
    organisation_id?: number;
    /** Self-service catalogue limited to groups in the caller's organisations. */
    joinable?: boolean;
  }) => {
    const qs = new URLSearchParams();
    if (params?.q) qs.set("q", params.q);
    if (params?.status) qs.set("status", params.status);
    if (params?.include_private) qs.set("include_private", "1");
    if (params?.mine) qs.set("mine", "1");
    if (params?.organisation_id)
      qs.set("organisation_id", String(params.organisation_id));
    if (params?.joinable) qs.set("joinable", "1");
    const query = qs.toString();
    const response = await fetchAPI<Group[] | PaginatedResponse<Group>>(
      `/groups${query ? `?${query}` : ""}`,
    );
    return normalizePaginatedResponse(response);
  },
  /** Accepts an id or a slug; the API resolves both. */
  group: (id: number | string) =>
    fetchAPI<{ group: GroupDetail }>(`/groups/${id}`),
  groupMemberCandidates: (id: number, q: string) => {
    const qs = new URLSearchParams();
    qs.set("q", q);
    return fetchAPI<{ data: OrganisationMemberCandidate[] }>(
      `/groups/${id}/member_candidates?${qs.toString()}`,
    ).then((response) => response.data);
  },
  createGroup: (
    data: GroupInput,
    members: { accountIds?: number[]; memberables?: { type: "PlayerProfile" | "CoachProfile"; id: number }[] } = {},
  ) =>
    postJSON<{ group: GroupDetail }>("/groups", {
      group: data,
      ...(members.accountIds ? { account_ids: members.accountIds } : {}),
      ...(members.memberables ? { memberables: members.memberables } : {}),
    }),
  /**
   * Omit the roster fields to leave the roster untouched; pass empty arrays to
   * clear it.
   */
  updateGroup: (
    id: number,
    data: GroupInput,
    members?: { accountIds?: number[]; memberables?: { type: "PlayerProfile" | "CoachProfile"; id: number }[] },
  ) =>
    postJSON<{ group: GroupDetail }>(
      `/groups/${id}`,
      {
        group: data,
        ...(members?.accountIds ? { account_ids: members.accountIds } : {}),
        ...(members?.memberables ? { memberables: members.memberables } : {}),
      },
      "PATCH",
    ),
  /** Refused with 422 when the group has already run sessions — archive instead. */
  deleteGroup: (id: number) =>
    postJSON<{ message: string; id: number }>(`/groups/${id}`, {}, "DELETE"),
  /**
   * Adds a member to a group's roster. A member is either an Account
   * (`accountIds`) or an accountless PlayerProfile/CoachProfile
   * (`memberableType` + `memberableId`) — the roster is keyed on a polymorphic
   * subject (§4.4), so a profile with no account can be added in its own right.
   * The server refuses anybody who is not an active member of the group's
   * organisation.
   */
  addGroupMember: (
    id: number,
    member:
      | { accountIds: number[] }
      | {
          memberableType: "PlayerProfile" | "CoachProfile";
          memberableId: number;
        },
  ) =>
    postJSON<{ group: GroupDetail; added: number }>(`/groups/${id}/members`, {
      ...("accountIds" in member ? { account_ids: member.accountIds } : {}),
      ...("memberableType" in member
        ? {
            memberable_type: member.memberableType,
            memberable_id: member.memberableId,
          }
        : {}),
    }),
  /**
   * Ends the membership rather than deleting the row (§2.5). Refused with 422 for
   * the group's owner, who cannot be walked away from.
   */
  removeGroupMember: (id: number, personId: number) =>
    postJSON<{ group: GroupDetail; removed: number }>(
      `/groups/${id}/members/${personId}`,
      {},
      "DELETE",
    ),

  /**
   * Join an organisation yourself. Separate from `addOrganisationMember`, which an
   * officer uses on somebody else: this writes your own row, so it cannot grant a
   * role — you become a `member` whatever you send. 409 if you already belong.
   * When the organisation `requires_approval`, the membership comes back `pending`
   * until an officer approves it.
   */
  joinOrganisation: (id: number) =>
    postJSON<{ membership: OrganisationMembership }>(
      `/organisations/${id}/join`,
      {},
    ),
  /**
   * Approve a pending join request. Owner/administrators of the organisation plus
   * curator/admin oversight may approve; anyone else gets a 403 from the server.
   */
  approveOrganisationMembership: (id: number, membershipId: number) =>
    postJSON<{ membership: OrganisationMembership }>(
      `/organisations/${id}/memberships/${membershipId}/approve`,
      {},
    ),
  /**
   * Reject (or, for the requester, withdraw) a pending join request. The row is
   * removed — a request nobody answered records no stint.
   */
  rejectOrganisationMembership: (id: number, membershipId: number) =>
    postJSON<{ removed: boolean; membership_id: number }>(
      `/organisations/${id}/memberships/${membershipId}/reject`,
      {},
    ),
  /**
   * Join a group yourself. Separate from `addGroupMembers`, which the owner uses on
   * somebody else: this writes your own row as `member`. When the group
   * `requires_approval`, the row comes back `pending` until the owner approves.
   */
  joinGroup: (id: number) =>
    postJSON<{ membership: GroupMember }>(`/groups/${id}/join`, {}),
  /** Adds the caller-created player/coach profile; the server scopes this to that profile only. */
  addProfileToGroup: (
    id: number,
    profile: { type: "PlayerProfile" | "CoachProfile"; id: number },
  ) =>
    postJSON<{ group: Group; added: number }>(
      `/groups/${id}/memberships/profile`,
      {
        memberable_type: profile.type,
        memberable_id: profile.id,
      },
    ),
  removeProfileFromGroup: (
    id: number,
    profile: { type: "PlayerProfile" | "CoachProfile"; id: number },
  ) =>
    postJSON<{ removed: boolean; membership_id: number }>(
      `/groups/${id}/memberships/profile`,
      {
        memberable_type: profile.type,
        memberable_id: profile.id,
      },
      "DELETE",
    ),
  /**
   * Approve a pending group join request. The group's owner plus curator/admin
   * oversight may approve; anyone else gets a 403 from the server.
   */
  approveGroupMembership: (id: number, membershipId: number) =>
    postJSON<{ membership: GroupMember }>(
      `/groups/${id}/memberships/${membershipId}/approve`,
      {},
    ),
  /**
   * Reject (or, for the requester, withdraw) a pending group join request. The row
   * is removed — a request nobody answered records no stint.
   */
  rejectGroupMembership: (id: number, membershipId: number) =>
    postJSON<{ removed: boolean; membership_id: number }>(
      `/groups/${id}/memberships/${membershipId}/reject`,
      {},
    ),
  /**
   * Ends the current user's own non-owner group membership (self-service leave).
   * Counterpart to `joinGroup` — no group-management authority required.
   */
  leaveGroup: (id: number) =>
    postJSON<{ removed: boolean; membership_id: number; new_owner_membership_id: number | null }>(
      `/groups/${id}/memberships/leave`,
      {},
      "DELETE",
    ),

  /**
   * Update a group member's role (owner, coach, member).
   * Only the group owner (or admin/curator) can change roles.
   * Cannot change your own role or demote the owner without assigning a new one.
   */
  updateGroupMember: (
    id: number,
    membershipId: number,
    role: "owner" | "coach" | "member",
  ) =>
    postJSON<{ membership: GroupMember }>(
      `/groups/${id}/memberships/${membershipId}`,
      { role },
      "PATCH",
    ),

  /**
   * Remove a member from the group (end membership).
   * Only the group owner (or admin/curator) can remove members.
   * Cannot remove yourself or the owner.
   */
  endGroupMember: (id: number, membershipId: number) =>
    postJSON<{ removed: boolean; membership_id: number }>(
      `/groups/${id}/memberships/${membershipId}`,
      {},
      "DELETE",
    ),

  /** Update a group membership's role or status. */
  updateGroupMembership: (
    id: number,
    membershipId: number,
    data: { role?: GroupMember["role"]; status?: GroupMember["status"] },
  ) =>
    postJSON<{ membership: GroupMember }>(
      `/groups/${id}/memberships/${membershipId}`,
      { membership: data },
      "PATCH",
    ),

  // ---------- Ranking consolidations (Phase 4) ----------
  // Archival records: there is no update or delete. A correction is a new
  // consolidation, so a published club ranking can never be quietly rewritten.
  rankingConsolidations: () =>
    fetchAPI<{ ranking_consolidations: RankingConsolidation[] }>(
      "/ranking_consolidations",
    ),
  rankingConsolidation: (id: number) =>
    fetchAPI<{ ranking_consolidation: RankingConsolidation }>(
      `/ranking_consolidations/${id}`,
    ),
  createRankingConsolidation: (data: RankingConsolidationInput) =>
    postJSON<{ ranking_consolidation: RankingConsolidation }>(
      "/ranking_consolidations",
      {
        ranking_consolidation: data,
      },
    ),
  /**
   * Freeze a draft as the club's official ranking. Refused with 422 while any
   * source session is still unpublished; the server re-derives the ranking from
   * the sessions' current scores before freezing it, so a published ranking can
   * never disagree with the sessions behind it.
   */
  publishRankingConsolidation: (id: number) =>
    postJSON<{ ranking_consolidation: RankingConsolidation }>(
      `/ranking_consolidations/${id}/publish`,
      {},
      "POST",
    ),
  /**
   * Retract a published ranking. Reversible: an admin can restore it to draft or
   * published. Deleting is a separate, admin-only, irreversible route.
   */
  withdrawRankingConsolidation: (id: number) =>
    postJSON<{ ranking_consolidation: RankingConsolidation }>(
      `/ranking_consolidations/${id}/withdraw`,
      {},
      "POST",
    ),
  /** Admin only. `to` is "draft" or "published"; published re-derives the ranking. */
  restoreRankingConsolidation: (id: number, to: "draft" | "published") =>
    postJSON<{ ranking_consolidation: RankingConsolidation }>(
      `/ranking_consolidations/${id}/restore`,
      { to_status: to },
      "POST",
    ),
  /**
   * Rebuild a published ranking so a source withdrawn *after* publication stops
   * contributing. Curator/admin only, and only offered when `can_recalculate` — a
   * withdrawal never cascades on its own, so this is the deliberate, recorded
   * correction. `published_at` is preserved; `recalculated_at` records the change.
   */
  recalculateRankingConsolidation: (id: number) =>
    postJSON<{ ranking_consolidation: RankingConsolidation }>(
      `/ranking_consolidations/${id}/recalculate`,
      {},
      "POST",
    ),
  updateRankingConsolidation: (
    id: number,
    // IDENTITY-270: eligibility is the one field that may still change on a
    // published ranking, so the PATCH payload accepts it beside name/notes.
    data: Partial<Pick<RankingConsolidationInput, "name" | "notes" | "eligible_for_skill_level_calculation">>,
  ) =>
    postJSON<{ ranking_consolidation: RankingConsolidation }>(
      `/ranking_consolidations/${id}`,
      { ranking_consolidation: data },
      "PATCH",
    ),
  deleteRankingConsolidation: (id: number) =>
    postJSON<{ message: string; id: number }>(
      `/ranking_consolidations/${id}`,
      {},
      "DELETE",
    ),

  disciplineCustoms: () => fetchAPI<DisciplineCustom[]>("/discipline_customs"),
  createDisciplineCustom: (data: {
    name: string;
    visibility?: "shared" | "private";
  }) =>
    postJSON<DisciplineCustom>("/discipline_customs", { discipline_custom: data }),

  // Admin
  adminUsers: async (params?: {
    page?: number;
    per_page?: number;
    sort?: "created_at" | "updated_at" | "title";
    direction?: "asc" | "desc";
    search?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.page) qs.set("page", String(params.page));
    if (params?.per_page) qs.set("per_page", String(params.per_page));
    if (params?.search) qs.set("search", params.search);
    const query = qs.toString();
    const response = await fetchAPI<AdminUser[] | PaginatedResponse<AdminUser>>(
      `/admin/users${query ? `?${query}` : ""}`,
    );
    return normalizePaginatedResponse(response);
  },
  adminUser: (id: number): Promise<AdminUser> =>
    fetchAPI<AdminUser>(`/admin/users/${id}`),
  adminAddRole: (userId: number, role: string) =>
    postJSON<{ roles: string[] }>(`/admin/users/${userId}/roles`, { role }),
  adminRemoveRole: (userId: number, role: string) =>
    postJSON<{ roles: string[] }>(
      `/admin/users/${userId}/roles/${encodeURIComponent(role)}`,
      {},
      "DELETE",
    ),
  adminDeleteUser: (userId: number) =>
    postJSON<void>(`/admin/users/${userId}`, {}, "DELETE"),

  adminCreateUser: (data: {
    email_address: string;
    password: string;
    first_name?: string;
    last_name?: string;
  }) => postJSON<AdminUser>(`/admin/users`, data),

  // Admin Settings — Skills (admin-only endpoints, authorize_admin! on backend)
  adminSkills: async (params?: { page?: number; per_page?: number }) => {
    const qs = new URLSearchParams();
    if (params?.page) qs.set("page", String(params.page));
    if (params?.per_page) qs.set("per_page", String(params.per_page));
    const query = qs.toString();
    const response = await fetchAPI<Skill[] | PaginatedResponse<Skill>>(
      `/admin/skills${query ? `?${query}` : ""}`,
    );
    return normalizePaginatedResponse(response);
  },
  adminSkill: (id: string | number) =>
    fetchAPI<Skill>(`/admin/skills/${encodeURIComponent(String(id))}`),
  adminCreateSkill: (data: {
    title: string;
    discipline_id: number;
    description?: string | null;
  }) => postJSON<Skill>("/admin/skills", { skill: data }),
  adminUpdateSkill: (
    id: string | number,
    data: { title?: string; discipline_id?: number; description?: string | null },
  ) =>
    postJSON<Skill>(
      `/admin/skills/${encodeURIComponent(String(id))}`,
      { skill: data },
      "PATCH",
    ),
  adminDestroySkill: (id: string | number) =>
    postJSON<void>(
      `/admin/skills/${encodeURIComponent(String(id))}`,
      {},
      "DELETE",
    ),

  // Admin Settings — Disciplines
  adminDisciplines: async (params?: { page?: number; per_page?: number }) => {
    const qs = new URLSearchParams();
    if (params?.page) qs.set("page", String(params.page));
    if (params?.per_page) qs.set("per_page", String(params.per_page));
    const query = qs.toString();
    const response = await fetchAPI<Discipline[] | PaginatedResponse<Discipline>>(
      `/admin/disciplines${query ? `?${query}` : ""}`,
    );
    return normalizePaginatedResponse(response);
  },
  adminDiscipline: (id: string | number) =>
    fetchAPI<Discipline>(`/admin/disciplines/${encodeURIComponent(String(id))}`),
  adminCreateDiscipline: (data: { name: string }) =>
    postJSON<Discipline>("/admin/disciplines", { discipline: data }),
  adminUpdateDiscipline: (id: string | number, data: { name?: string }) =>
    postJSON<Discipline>(
      `/admin/disciplines/${encodeURIComponent(String(id))}`,
      { discipline: data },
      "PATCH",
    ),
  adminDestroyDiscipline: (id: string | number, confirmDestroy = false) =>
    postJSON<void>(
      `/admin/disciplines/${encodeURIComponent(String(id))}${
        confirmDestroy
          ? `?confirm_destroy=${encodeURIComponent(String(id))}`
          : ""
      }`,
      {},
      "DELETE",
    ),

  // Admin — Video Categories
  adminVideoCategories: () =>
    fetchAPI<VideoCategory[]>("/admin/video_categories"),
  adminCreateVideoCategory: (data: {
    name: string;
    description?: string | null;
  }) =>
    postJSON<VideoCategory>("/admin/video_categories", {
      video_category: data,
    }),
  adminUpdateVideoCategory: (
    id: string | number,
    data: { name?: string; description?: string | null },
  ) =>
    postJSON<VideoCategory>(
      `/admin/video_categories/${encodeURIComponent(String(id))}`,
      { video_category: data },
      "PATCH",
    ),
  adminDestroyVideoCategory: (id: string | number) =>
    postJSON<void>(
      `/admin/video_categories/${encodeURIComponent(String(id))}`,
      {},
      "DELETE",
    ),
  /** Persists the drag-and-drop order; `ids` must list every discipline once. */
  adminReorderVideoCategories: (ids: number[]) =>
    postJSON<VideoCategory[]>(
      "/admin/video_categories/reorder",
      { ids },
      "PATCH",
    ),

  // Admin — Video Tags
  adminVideoTags: () => fetchAPI<VideoTag[]>("/admin/video_tags"),
  adminCreateVideoTag: (data: { name: string }) =>
    postJSON<VideoTag>("/admin/video_tags", { video_tag: data }),
  adminUpdateVideoTag: (id: string | number, data: { name?: string }) =>
    postJSON<VideoTag>(
      `/admin/video_tags/${encodeURIComponent(String(id))}`,
      { video_tag: data },
      "PATCH",
    ),
  adminDestroyVideoTag: (id: string | number) =>
    postJSON<void>(
      `/admin/video_tags/${encodeURIComponent(String(id))}`,
      {},
      "DELETE",
    ),
  /** Persists the drag-and-drop order; `ids` must list every tag once. */
  adminReorderVideoTags: (ids: number[]) =>
    postJSON<VideoTag[]>("/admin/video_tags/reorder", { ids }, "PATCH"),

  // Admin Settings — Drills
  adminDrills: async (params?: { page?: number; per_page?: number }) => {
    const qs = new URLSearchParams();
    if (params?.page) qs.set("page", String(params.page));
    if (params?.per_page) qs.set("per_page", String(params.per_page));
    const query = qs.toString();
    const response = await fetchAPI<Drill[] | PaginatedResponse<Drill>>(
      `/admin/drills${query ? `?${query}` : ""}`,
    );
    return normalizePaginatedResponse(response);
  },
  adminDrill: (id: string | number) =>
    fetchAPI<Drill>(`/admin/drills/${encodeURIComponent(String(id))}`),
  adminCreateDrill: (data: {
    title: string;
    setup_instructions?: string | null;
    training_stage?: string | null;
    difficulty_level?: string | null;
    min_players?: number | null;
    max_players?: number | null;
    ideal_num_players?: number | null;
    visibility?: DrillVisibility;
    status?: DrillStatus;
    definition?: DrillDefinition | null;
    skill_ids: number[];
  }) => postJSON<Drill>("/admin/drills", { drill: data }),
  adminUpdateDrill: (
    id: string | number,
    data: {
      title?: string;
      setup_instructions?: string | null;
      training_stage?: string | null;
      difficulty_level?: string | null;
      min_players?: number | null;
      max_players?: number | null;
      ideal_num_players?: number | null;
      visibility?: DrillVisibility;
      status?: DrillStatus;
      definition?: DrillDefinition | null;
      skill_ids?: number[];
    },
  ) =>
    postJSON<Drill>(
      `/admin/drills/${encodeURIComponent(String(id))}`,
      { drill: data },
      "PATCH",
    ),
  adminDestroyDrill: (id: string | number) =>
    postJSON<void>(
      `/admin/drills/${encodeURIComponent(String(id))}`,
      {},
      "DELETE",
    ),

  // ---------- Admin "Act as User" impersonation ----------
  startImpersonation: (userId: number) =>
    postJSON<{
      impersonating: boolean;
      effective_user: {
        id: number;
        name: string;
        email_address: string;
        roles: string[];
      } | null;
      real_admin: { id: number; name: string; email_address: string };
    }>("/admin/impersonations", { user_id: userId }),
  stopImpersonation: () =>
    postJSON<{
      impersonating: boolean;
      effective_user: {
        id: number;
        name: string;
        email_address: string;
        roles: string[];
      } | null;
      real_admin: { id: number; name: string; email_address: string };
    }>("/admin/impersonations", {}, "DELETE"),

  // ---------- Health diagnostics (admin) ----------
  health: () => fetchAPI<{ status: string }>("/health"),
  healthDetailed: () => fetchAPI<HealthDetailed>("/health/detailed"),

  me: () => fetchAPI<User | null>("/me"),
  // Public probe for the hire-analysis flow (IDENTITY-265): is this email
  // already registered? Drives the login / create-account / guest prompt.
  checkEmail: (email_address: string) =>
    fetchAPI<{ email_address: string; registered: boolean }>(
      `/email_check?email=${encodeURIComponent(email_address)}`,
    ),
  login: (email_address: string, password: string, turnstile_token?: string | null) =>
    postJSON<UserWithToken>("/sessions", {
      email_address,
      password,
      turnstile_token: turnstile_token ?? undefined,
      api: true,
    }).then((data) => {
      // Pending verification never carries an email token or session token.
      if (data.status === "pending_verification") return data;
      if (data.token) setToken(data.token);
      return data;
    }),
  logout: () => {
    const request = postJSON<void>("/sessions", {}, "DELETE");
    setToken(null);
    return request;
  },
  register: (
    first_name: string,
    last_name: string,
    email_address: string,
    password: string,
    password_confirmation: string,
    turnstile_token?: string | null,
  ) =>
    postJSON<UserWithToken>("/registrations", {
      user: {
        first_name,
        last_name,
        email_address,
        password,
        password_confirmation,
        turnstile_token: turnstile_token ?? undefined,
      },
      api: true,
    }).then((data) => {
      // Same guard as login: no session is created until email verification.
      if (data.status === "pending_verification") return data;
      if (data.token) setToken(data.token);
      return data;
    }),
  resendVerification: (email_address: string) =>
    postJSON<{ status: string; message?: string }>(
      "/email-verifications/resend",
      { email_address },
    ),
  verifyEmail: (token: string) =>
    fetchAPI<{ status: string; email_address: string; name: string }>(
      `/email-verifications/${encodeURIComponent(token)}`,
    ),
  requestPasswordReset: (email_address: string, turnstile_token?: string | null) =>
    postJSON<void>("/passwords", { email_address, turnstile_token: turnstile_token ?? undefined }),

  /** Email password-setup instructions to an unverified user (admin only) */
  sendInvitation: (userId: number) =>
    postJSON<void>(`/admin/users/${userId}/send_invitation`, {}),

  resetPassword: (
    token: string,
    password: string,
    password_confirmation: string,
  ) =>
    postJSON<UserWithToken>(
      `/passwords/${encodeURIComponent(token)}`,
      {
        password,
        password_confirmation,
        api: true,
      },
      "PUT",
    ).then((data) => {
      if (data.token) setToken(data.token);
      return data;
    }),

  // Admin audit logs (read-only)
  adminLogs: (
    params: {
      page?: number;
      per_page?: number;
    sort?: "created_at" | "updated_at" | "title";
    direction?: "asc" | "desc";
      action?: string;
      action_filter?: string;
      user_id?: string;
      object_type?: string;
      object_id?: string;
      request_id?: string;
      date_from?: string;
      date_to?: string;
      start_date?: string;
      end_date?: string;
      search?: string;
    } = {},
  ) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
    });
    const query = qs.toString();
    return fetchAPI<LogsResponse>(`/admin/logs${query ? `?${query}` : ""}`);
  },
  adminLog: (id: number | string) =>
    fetchAPI<{ data: Log }>(`/admin/logs/${id}`),

  // Rails log file tail (read-only)
  adminSystemLogs: (lines: number = 500) =>
    fetchAPI<{ lines: string[] }>(`/admin/system_logs?lines=${lines}`),

  // Global configuration (admin-only): runtime settings persisted in the
  // backend's app_settings table — log persistence toggle plus test-mode
  // email redirection. Mirrors the wine words project's Configuration page.
  getConfiguration: () => fetchAPI<AppConfiguration>("/admin/configuration"),
  updateConfiguration: (data: Partial<AppConfiguration>) =>
    postJSON<AppConfiguration>("/admin/configuration", data, "PATCH"),

  // Public read of the appearance preferences users are allowed to select.
  // Admin curates the subset on the Configuration page; every client
  // (including logged-out visitors) needs it to honour the restriction.
  appearanceOptions: () =>
    fetchAPI<{ allowed: string[] }>("/appearance"),

  // Generic app_settings rows (admin-only key/value pairs) for the
  // Configuration page's custom-settings table.
  appSettings: () =>
    fetchAPI<{ settings: AppSettingRow[] }>("/admin/app_settings"),
  createAppSetting: (data: { key: string; value: string }) =>
    postJSON<AppSettingRow>("/admin/app_settings", data),
  updateAppSetting: (key: string, value: string) =>
    postJSON<AppSettingRow>(
      `/admin/app_settings/${encodeURIComponent(key)}`,
      { value },
      "PATCH",
    ),
  deleteAppSetting: (key: string) =>
    postJSON<void>(
      `/admin/app_settings/${encodeURIComponent(key)}`,
      {},
      "DELETE",
    ),

  // Account
  account: (accountId?: number): Promise<Account> =>
    fetchAPI<Account>(`/account${accountId ? `?account_id=${accountId}` : ""}`),
  accountDetail: (id: number): Promise<Account> =>
    fetchAPI<Account>(`/accounts/${id}`),
  updateAccount: (
    data: {
      first_name: string | null;
      last_name: string | null;
      email: string | null;
      phone: string | null;
      date_of_birth: string | null;
      address: {
        street_address: string | null;
        city: string | null;
        state: string | null;
        postal_code: string | null;
        country: string | null;
      };
    },
    accountId?: number,
  ): Promise<Account> =>
    postJSON<Account>(
      `/account${accountId ? `?account_id=${accountId}` : ""}`,
      data,
      "PATCH",
    ),
  updatePassword: (data: {
    current_password: string;
    password: string;
    password_confirmation: string;
  }): Promise<{ message: string }> =>
    postJSON<{ message: string }>("/account/password", data, "PATCH"),
  // ===== Tournament API Methods =====
  tournaments: (filters?: TournamentFilters, request?: { signal?: AbortSignal }) => {
    const params = new URLSearchParams();
    if (filters?.search) params.set("search", filters.search);
    if (filters?.scope) params.set("scope", filters.scope);
    if (filters?.organisation_ids?.length) {
      filters.organisation_ids.forEach((id) => params.append("organisation_ids[]", id));
    } else if (filters?.organisation_id) {
      params.set("organisation_id", filters.organisation_id);
    }
    if (filters?.division_scheme) params.set("division_scheme", filters.division_scheme);
    filters?.letter_levels?.forEach((level) => params.append("letter_levels[]", level));
    filters?.division_numbers?.forEach((number) => params.append("division_numbers[]", String(number)));
    if (filters?.location) params.set("location", filters.location);
    if (filters?.temporal_status) params.set("temporal_status", filters.temporal_status);
    if (filters?.mine !== undefined) params.set("mine", filters.mine ? "1" : "0");
    filters?.relationship?.forEach((kind) => params.append("relationship[]", kind));
    if (filters?.following_organisations) params.set("following_organisations", "1");
    if (filters?.publication_state) params.set("publication_state", filters.publication_state);
    if (filters?.starts_at) params.set("starts_at", filters.starts_at);
    if (filters?.ends_at) params.set("ends_at", filters.ends_at);
    if (filters?.latitude !== undefined) params.set("latitude", String(filters.latitude));
    if (filters?.longitude !== undefined) params.set("longitude", String(filters.longitude));
    if (filters?.radius_km !== undefined) params.set("radius_km", String(filters.radius_km));
    if (filters?.page !== undefined) params.set("page", String(filters.page));
    if (filters?.per_page !== undefined) params.set("per_page", String(filters.per_page));
    const query = params.toString();
    return fetchAPI<TournamentListResponse>(
      `/tournaments${query ? `?${query}` : ""}`,
      request,
    ).then(({ tournaments, meta }) => ({ data: tournaments, meta }));
  },
  tournamentOptions: () => fetchAPI<TournamentOptions>("/tournaments/options"),
  tournament: (id: number | string) => fetchAPI<Tournament>(`/tournaments/${encodeURIComponent(String(id))}`),
  createTournament: (
    data: TournamentInput,
  ) =>
    postJSON<Tournament>("/tournaments", {
      tournament: data,
      // The controller authorises against a top-level organisation_id before
      // it reads the nested tournament attributes, so mirror it here.
      organisation_id: data.organisation_id,
    }),
  updateTournament: (
    id: number | string,
    data: Partial<TournamentInput>,
  ) =>
    postJSON<Tournament>(
      `/tournaments/${encodeURIComponent(String(id))}`,
      { tournament: data },
      "PATCH"
    ),
  archiveTournament: (id: number | string) =>
    postJSON<Tournament>(`/tournaments/${encodeURIComponent(String(id))}/archive`, {}),
  publishTournament: (id: number | string) =>
    postJSON<Tournament>(`/tournaments/${encodeURIComponent(String(id))}/publish`, {}),
  participateTournament: (tournamentId: number | string, params: { role: ParticipationRole; division_ids: number[] }) =>
    postJSON<Participation>(
      `/tournaments/${encodeURIComponent(String(tournamentId))}/participate`,
      { participation: params }
    ),
  leaveTournament: (tournamentId: number | string) =>
    postJSON<void>(`/tournaments/${encodeURIComponent(String(tournamentId))}/participate`, {}, "DELETE"),
  /** The watching-list bookmark. Both directions are idempotent server-side. */
  followTournament: (tournamentId: number | string) =>
    postJSON<Tournament>(
      `/tournaments/${encodeURIComponent(String(tournamentId))}/follow`,
      {}
    ),
  unfollowTournament: (tournamentId: number | string) =>
    postJSON<void>(
      `/tournaments/${encodeURIComponent(String(tournamentId))}/follow`,
      {},
      "DELETE"
    ),
  createDivision: (
    tournamentId: number | string,
    data: { letter_level?: string | null; division_number?: number | null },
  ) =>
    postJSON<Division>(
      `/tournaments/${encodeURIComponent(String(tournamentId))}/divisions`,
      { division: data },
    ),
  updateDivision: (
    tournamentId: number | string,
    divisionId: number,
    data: {
      letter_level?: string | null;
      division_number?: number | null;
      active?: boolean;
    },
  ) =>
    postJSON<Division>(
      `/tournaments/${encodeURIComponent(String(tournamentId))}/divisions/${divisionId}`,
      { division: data },
      "PATCH",
    ),
  deleteDivision: (tournamentId: number | string, divisionId: number) =>
    postJSON<Division | null>(
      `/tournaments/${encodeURIComponent(String(tournamentId))}/divisions/${divisionId}`,
      {},
      "DELETE",
    ),
  createWatchLink: (
    tournamentId: number | string,
    data: {
      name: string;
      url: string;
      provider: string;
      description?: string | null;
      starts_at?: string;
    },
  ) =>
    postJSON<WatchLink>(
      `/tournaments/${encodeURIComponent(String(tournamentId))}/watch_links`,
      { watch_link: data },
    ),
  updateWatchLink: (
    tournamentId: number | string,
    linkId: number,
    data: {
      name?: string;
      url?: string;
      provider?: string;
      description?: string | null;
      starts_at?: string;
      position?: number;
    },
  ) =>
    postJSON<WatchLink>(
      `/tournaments/${encodeURIComponent(String(tournamentId))}/watch_links/${linkId}`,
      { watch_link: data },
      "PATCH",
    ),
  deleteWatchLink: (tournamentId: number | string, linkId: number) =>
    postJSON<void>(
      `/tournaments/${encodeURIComponent(String(tournamentId))}/watch_links/${linkId}`,
      {},
      "DELETE",
    ),
  cancelTournament: (id: number | string) =>
    postJSON<Tournament>(`/tournaments/${encodeURIComponent(String(id))}/cancel`, {}),
  restoreTournament: (id: number | string) =>
    postJSON<Tournament>(`/tournaments/${encodeURIComponent(String(id))}/restore`, {}),
  deleteTournament: (id: number | string) =>
    postJSON<void>(`/tournaments/${encodeURIComponent(String(id))}`, {}, "DELETE"),
  // ===== End Tournament API Methods =====

  // ===== Analysis API Methods (Issue #242) =====

  analyses: (params?: {
    status?: AnalysisStatus;
    organisation_id?: number;
    group_id?: number;
    q?: string;
    page?: number;
    per_page?: number;
    sort?: "created_at" | "updated_at" | "title";
    direction?: "asc" | "desc";
  }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set("status", params.status);
    if (params?.organisation_id) qs.set("organisation_id", String(params.organisation_id));
    if (params?.group_id) qs.set("group_id", String(params.group_id));
    if (params?.q) qs.set("q", params.q);
    if (params?.page) qs.set("page", String(params.page));
    if (params?.per_page) qs.set("per_page", String(params.per_page));
    if (params?.sort) qs.set("sort", params.sort);
    if (params?.direction) qs.set("direction", params.direction);
    const query = qs.toString();
    return fetchAPI<{ data: AnalysisSummary[]; meta: { page: number; per_page: number; total_count: number } }>(
      `/analyses${query ? `?${query}` : ""}`,
    );
  },

  analysis: (id: number) => fetchAPI<{ analysis: AnalysisDetail }>(`/analyses/${id}`),

  createAnalysis: (data: AnalysisInput) =>
    postJSON<{ analysis: AnalysisDetail }>("/analyses", { analysis: data }),

  updateAnalysis: (id: number, data: Partial<AnalysisInput>) =>
    postJSON<{ analysis: AnalysisDetail }>(`/analyses/${id}`, { analysis: data }, "PATCH"),

  deleteAnalysis: (id: number) => postJSON<void>(`/analyses/${id}`, {}, "DELETE"),

  publishAnalysis: (id: number) =>
    postJSON<{ analysis: AnalysisDetail }>(`/analyses/${id}/publish`, {}),

  archiveAnalysis: (id: number) =>
    postJSON<{ analysis: AnalysisDetail }>(`/analyses/${id}/archive`, {}),

  linkAssessmentSession: (analysisId: number, assessmentSessionId: number) =>
    postJSON<{ analysis: AnalysisDetail }>(
      `/analyses/${analysisId}/link_assessment_session`,
      { assessment_session_id: assessmentSessionId },
    ),

  unlinkAssessmentSession: (analysisId: number, assessmentSessionId: number) =>
    postJSON<void>(
      `/analyses/${analysisId}/assessment_sessions/${assessmentSessionId}`,
      {},
      "DELETE",
    ),

  createAnalysisVideo: (analysisId: number, data: { file?: File; source_url?: string; title?: string; description?: string; position?: number }) => {
    const formData = new FormData();
    if (data.file) formData.append("file", data.file);
    if (data.title) formData.append("title", data.title);
    if (data.description) formData.append("description", data.description ?? "");
    if (data.position !== undefined) formData.append("position", String(data.position));
    if (data.source_url) formData.append("source_url", data.source_url);
    return fetchAPI<{ analysis_video_id: number }>(
      `/analyses/${analysisId}/videos`,
      {
        method: "POST",
        body: formData,
      },
    );
  },

  deleteAnalysisVideo: (analysisId: number, videoId: number) =>
    postJSON<void>(`/analyses/${analysisId}/videos/${videoId}`, {}, "DELETE"),

  createAnalysisAnnotation: (analysisVideoId: number, data: { timestamp_seconds: number; body: string; player_profile_id?: number }) =>
    postJSON<{ id: number }>(
      `/analysis_videos/${analysisVideoId}/annotations`,
      { annotation: data },
    ),

  updateAnalysisAnnotation: (analysisVideoId: number, annotationId: number, data: Partial<{ timestamp_seconds: number; body: string; player_profile_id?: number }>) =>
    postJSON<{ id: number }>(
      `/analysis_videos/${analysisVideoId}/annotations/${annotationId}`,
      { annotation: data },
      "PATCH",
    ),

  deleteAnalysisAnnotation: (analysisVideoId: number, annotationId: number) =>
    postJSON<void>(
      `/analysis_videos/${analysisVideoId}/annotations/${annotationId}`,
      {},
      "DELETE",
    ),

  createAnalysisComment: (analysisId: number, data: { body: string; parent_id?: number }) =>
    postJSON<{ id: number }>(
      `/analyses/${analysisId}/comments`,
      { comment: data },
    ),

  deleteAnalysisComment: (analysisId: number, commentId: number) =>
    postJSON<void>(
      `/analyses/${analysisId}/comments/${commentId}`,
      {},
      "DELETE",
    ),

  // ===== End Analysis API Methods =====

  // ===== Notifications (IDENTITY-249) =====
  notifications: (params: { page?: number; per_page?: number;
    sort?: "created_at" | "updated_at" | "title";
    direction?: "asc" | "desc"; unread?: boolean; event_type?: string } = {}) => {
    const query = new URLSearchParams();
    if (params.page) query.set("page", String(params.page));
    if (params.per_page) query.set("per_page", String(params.per_page));
    if (params.unread) query.set("unread", "true");
    if (params.event_type) query.set("event_type", params.event_type);
    const suffix = query.toString() ? `?${query.toString()}` : "";
    return fetchAPI<PaginatedResponse<AppNotification>>(`/notifications${suffix}`);
  },
  unreadBadges: () =>
    fetchAPI<{ unread_count: number; unread_messages_total: number }>(
      "/notifications/unread_count",
    ),
  markNotificationRead: (id: number) =>
    postJSON<AppNotification>(`/notifications/${id}/mark_read`, {}, "PATCH"),
  markAllNotificationsRead: () =>
    postJSON<{ marked: number }>("/notifications/mark_all_read", {}, "PATCH"),
  notificationPreferences: () =>
    fetchAPI<NotificationPreference>("/notification_preferences"),
  updateNotificationPreferences: (data: Partial<NotificationPreference>) =>
    postJSON<NotificationPreference>(
      "/notification_preferences",
      { notification_preference: data },
      "PATCH",
    ),
  weatherAdvisorPreference: () =>
    fetchAPI<WeatherAdvisorPreference>("/weather_advisor_preference"),
  updateWeatherAdvisorPreference: (data: WeatherAdvisorPreference) =>
    postJSON<WeatherAdvisorPreference>(
      "/weather_advisor_preference",
      { weather_advisor_preference: data },
      "PATCH",
    ),
  resetWeatherAdvisorPreference: () =>
    postJSON<WeatherAdvisorPreference>(
      "/weather_advisor_preference",
      {},
      "DELETE",
    ),

  weatherShare: {
    create: (data: WeatherShareCreateRequest) =>
      postJSON<WeatherShareCreateResponse>("/weather_shares", data, "POST"),
    metadata: (publicToken: string) =>
      fetchAPI<WeatherShareMetadata>(`/weather_shares/${encodeURIComponent(publicToken)}/metadata`),
    revoke: (publicToken: string) =>
      postJSON<unknown>(
        `/weather_shares/${encodeURIComponent(publicToken)}`,
        {},
        "DELETE",
      ),
  },

  // ===== Subscriptions and Stripe billing (IDENTITY-116) =====
  // The catalogue is public. Everything else is owner-scoped and authenticated.
  subscriptions: () => fetchAPI<SubscriptionCatalogueResponse>("/subscriptions"),
  billingStatus: (params: BillingOwnerParams = {}) =>
    fetchAPI<BillingStatus>(`/billing/status${billingOwnerQuery(params)}`),
  billingHistory: (params: BillingOwnerParams = {}) =>
    fetchAPI<BillingHistoryResponse>(`/billing/history${billingOwnerQuery(params)}`),
  createCheckout: (params: BillingOwnerParams & { plan_slug: string }) =>
    postJSON<CheckoutResponse>("/billing/checkout", {
      plan_slug: params.plan_slug,
      ...billingOwnerBody(params),
    }),
  createBillingPortal: (params: BillingOwnerParams = {}) =>
    postJSON<PortalResponse>("/billing/portal", billingOwnerBody(params)),
  changeSubscription: (
    params: BillingOwnerParams & {
      action: "change" | "cancel" | "resume";
      plan_slug?: string;
    },
  ) =>
    postJSON<PlanChangeResponse>("/billing/change_subscription", {
      action: params.action,
      plan_slug: params.plan_slug,
      ...billingOwnerBody(params),
    }),

  // Admin catalogue management. Plan/feature payloads are wrapped in the model
  // key the Rails controllers require.
  adminSubscriptions: () =>
    fetchAPI<{ data: SubscriptionPlan[] }>("/admin/subscriptions"),
  adminCreateSubscription: (data: Partial<SubscriptionPlan>) =>
    postJSON<{ subscription: SubscriptionPlan }>("/admin/subscriptions", {
      subscription: data,
    }),
  adminUpdateSubscription: (id: number, data: Partial<SubscriptionPlan>) =>
    postJSON<{ subscription: SubscriptionPlan }>(
      `/admin/subscriptions/${id}`,
      { subscription: data },
      "PATCH",
    ),
  adminDeleteSubscription: (id: number) =>
    postJSON<{ deactivated?: boolean }>(`/admin/subscriptions/${id}`, {}, "DELETE"),
  adminSetSubscriptionFeatures: (id: number, featureIds: number[]) =>
    postJSON<{ subscription: SubscriptionPlan }>(
      `/admin/subscriptions/${id}/features`,
      { feature_ids: featureIds },
      "PUT",
    ),
  adminSubscriptionFeatures: () =>
    fetchAPI<{ data: SubscriptionFeature[] }>("/admin/subscription_features"),
  adminCreateSubscriptionFeature: (data: Partial<SubscriptionFeature>) =>
    postJSON<{ feature: SubscriptionFeature }>(
      "/admin/subscription_features",
      { subscription_feature: data },
    ),
  adminUpdateSubscriptionFeature: (id: number, data: Partial<SubscriptionFeature>) =>
    postJSON<{ feature: SubscriptionFeature }>(
      `/admin/subscription_features/${id}`,
      { subscription_feature: data },
      "PATCH",
    ),
  adminDeleteSubscriptionFeature: (id: number) =>
    postJSON<{ deactivated?: boolean }>(
      `/admin/subscription_features/${id}`,
      {},
      "DELETE",
    ),
  adminAssignSubscription: (data: {
    owner_type: "Account" | "Organisation";
    owner_id: number;
    plan_slug: string;
    reason: string;
  }) => postJSON<{ billing_subscription: unknown }>("/admin/billing/assignments", data),
  adminBillingSubscriptions: (
    params: { page?: number; per_page?: number;
    sort?: "created_at" | "updated_at" | "title";
    direction?: "asc" | "desc"; status?: string } = {},
  ) => {
    const query = new URLSearchParams();
    if (params.page) query.set("page", String(params.page));
    if (params.per_page) query.set("per_page", String(params.per_page));
    if (params.status) query.set("status", params.status);
    const suffix = query.toString() ? `?${query.toString()}` : "";
    return fetchAPI<PaginatedResponse<AdminBillingRecord>>(
      `/admin/billing/subscriptions${suffix}`,
    );
  },
  adminBillingEvents: (
    params: { page?: number; per_page?: number;
    sort?: "created_at" | "updated_at" | "title";
    direction?: "asc" | "desc"; status?: string; event_type?: string } = {},
  ) => {
    const query = new URLSearchParams();
    if (params.page) query.set("page", String(params.page));
    if (params.per_page) query.set("per_page", String(params.per_page));
    if (params.status) query.set("status", params.status);
    if (params.event_type) query.set("event_type", params.event_type);
    const suffix = query.toString() ? `?${query.toString()}` : "";
    return fetchAPI<PaginatedResponse<AdminBillingEvent>>(
      `/admin/billing/events${suffix}`,
    );
  },
  adminBillingDiagnostics: () =>
    fetchAPI<AdminBillingDiagnostics>("/admin/billing/diagnostics"),

  // ---------- Contact messages (IDENTITY-259) ----------

  /**
   * The server's contact-category allowlist. The Contact page falls back to the
   * bundled list if this cannot be loaded, but the API validates every
   * submission against its own copy regardless.
   */
  contactMessageOptions: () =>
    fetchAPI<{ contact_types: ContactTypeOption[] }>("/contact_messages/options"),

  /** Public submission. No session required. */
  submitContactMessage: (data: ContactMessageInput) =>
    postJSON<{ message: string }>("/contact_messages", { contact_message: data }),

  /** Protected inbox list (platform admin/curator only — the API enforces it). */
  adminContactMessages: (filters: ContactMessageFilters = {}) => {
    const query = new URLSearchParams();
    if (filters.status && filters.status !== "all") query.set("status", filters.status);
    if (filters.contact_type) query.set("contact_type", filters.contact_type);
    if (filters.search) query.set("search", filters.search);
    if (filters.page) query.set("page", String(filters.page));
    if (filters.per_page) query.set("per_page", String(filters.per_page));
    if (filters.sort) query.set("sort", filters.sort);
    if (filters.direction) query.set("direction", filters.direction);
    const suffix = query.toString() ? `?${query.toString()}` : "";
    return fetchAPI<ContactMessageInbox>(`/admin/contact_messages${suffix}`);
  },

  adminContactMessage: (id: number) =>
    fetchAPI<{ data: ContactMessageDetail }>(`/admin/contact_messages/${id}`),

  adminContactMessageUnreadCount: () =>
    fetchAPI<{ unread_count: number }>("/admin/contact_messages/unread_count"),

  /** Only the status is writable; the API rejects anything else. */
  adminUpdateContactMessage: (id: number, status: ContactMessageStatus) =>
    postJSON<{ data: ContactMessageDetail }>(
      `/admin/contact_messages/${id}`,
      { contact_message: { status } },
      "PATCH",
    ),

  /** Multipart form upload (for file uploads). */
  postFormData: async <T>(endpoint: string, form: FormData): Promise<T> => {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      method: "POST",
      headers: authHeaders(),
      body: form,
    });
    if (!response.ok) {
      const data = await response.json().catch(() => null);
      throw throwApiError(response.status, data, `API Error: ${response.status}`);
    }
    if (response.status === 204) return undefined as T;
    return response.json();
  },

  /** Active Storage direct upload with live progress (hire-analysis videos). */
  directUploadVideo: (
    file: File,
    onProgress?: (percent: number) => void,
  ): Promise<{ signedId: string }> => directUploadFile(file, onProgress),

  /** Multipart upload with progress (fallback when direct upload is blocked). */
  postFormDataWithProgress: <T>(
    endpoint: string,
    form: FormData,
    onProgress?: (percent: number) => void,
  ): Promise<T> => postFormDataWithProgress<T>(endpoint, form, onProgress),

  // ---------- Analysis Packages (IDENTITY-265) ----------
  /** Public pricing page. No authentication required. */
  getAnalysisPackages: () =>
    fetchAPI<{ data: AnalysisPackage[] }>("/analysis_packages"),

  /** Admin: list all packages (including inactive). */
  getAdminAnalysisPackages: () =>
    fetchAPI<{ data: AnalysisPackage[] }>("/analysis_packages/admin_index"),

  /** Admin: get one package by id. */
  getAnalysisPackage: (id: number) =>
    fetchAPI<{ package: AnalysisPackage }>(`/analysis_packages/${id}`),

  /** Admin: create a new package. */
  createAnalysisPackage: (data: Partial<AnalysisPackage>) =>
    postJSON<{ package: AnalysisPackage }>("/analysis_packages", { analysis_package: data }),

  /** Admin: update a package. */
  updateAnalysisPackage: (id: number, data: Partial<AnalysisPackage>) =>
    postJSON<{ package: AnalysisPackage }>(`/analysis_packages/${id}`, { analysis_package: data }, "PATCH"),

  /** Admin: delete a package. */
  deleteAnalysisPackage: (id: number) =>
    postJSON<void>(`/analysis_packages/${id}`, {}, "DELETE"),

  /**
   * Secure guest view of one request. The token, not the reference, is the
   * credential; an unknown token is a 404.
   */
  guestAnalysisRequest: (token: string) =>
    fetchAPI<{ analysis_request: GuestAnalysisRequest }>(
      `/analysis_requests/guest_access/${encodeURIComponent(token)}`,
    ),

  // ---------- Analysis requests (IDENTITY-265) ----------

  /** The caller's own requests; staff see every request instead. */
  analysisRequests: (filters: {
    status?: string;
    payment_status?: string;
    coach_id?: number;
    page?: number;
    per?: number;
  } = {}) => {
    const query = new URLSearchParams();
    if (filters.status) query.set("status", filters.status);
    if (filters.payment_status) query.set("payment_status", filters.payment_status);
    if (filters.coach_id) query.set("coach_id", String(filters.coach_id));
    if (filters.page) query.set("page", String(filters.page));
    if (filters.per) query.set("per", String(filters.per));
    const suffix = query.toString() ? `?${query.toString()}` : "";
    return fetchAPI<{ data: AnalysisRequestRecord[]; meta: AnalysisRequestListMeta }>(
      `/analysis_requests${suffix}`,
    );
  },

  /** Staff triage list (admin/curator). `q` matches the reference. */
  adminAnalysisRequests: (filters: {
    status?: string;
    payment_status?: string;
    coach_id?: number;
    q?: string;
    page?: number;
    per?: number;
  } = {}) => {
    const query = new URLSearchParams();
    if (filters.status) query.set("status", filters.status);
    if (filters.payment_status) query.set("payment_status", filters.payment_status);
    if (filters.coach_id) query.set("coach_id", String(filters.coach_id));
    if (filters.q) query.set("q", filters.q);
    if (filters.page) query.set("page", String(filters.page));
    if (filters.per) query.set("per", String(filters.per));
    const suffix = query.toString() ? `?${query.toString()}` : "";
    return fetchAPI<{ data: AnalysisRequestRecord[]; meta: AnalysisRequestListMeta }>(
      `/admin/analysis_requests${suffix}`,
    );
  },

  analysisRequest: (id: number) =>
    fetchAPI<{ analysis_request: AnalysisRequestRecord }>(`/analysis_requests/${id}`),

  acceptAnalysisRequest: (id: number, price_cents?: number) =>
    postJSON<{ analysis_request: AnalysisRequestRecord }>(
      `/analysis_requests/${id}/accept`,
      { price_cents },
    ),

  rejectAnalysisRequest: (id: number, reason: string) =>
    postJSON<{ analysis_request: AnalysisRequestRecord }>(
      `/analysis_requests/${id}/reject`,
      { reason },
    ),

  quoteAnalysisRequest: (id: number, price_cents: number) =>
    postJSON<{ analysis_request: AnalysisRequestRecord }>(
      `/analysis_requests/${id}/quote`,
      { price_cents },
    ),

  assignAnalysisRequestCoach: (id: number, coach_profile_id: number) =>
    postJSON<{ analysis_request: AnalysisRequestRecord }>(
      `/analysis_requests/${id}/assign_coach`,
      { coach_profile_id },
    ),

  markAnalysisRequestInvoiceSent: (id: number, external_reference?: string) =>
    postJSON<{ analysis_request: AnalysisRequestRecord }>(
      `/analysis_requests/${id}/mark_invoice_sent`,
      { external_reference },
    ),

  markAnalysisRequestPaid: (id: number) =>
    postJSON<{ analysis_request: AnalysisRequestRecord }>(
      `/analysis_requests/${id}/mark_paid`,
      {},
    ),

  startAnalysisRequestWork: (id: number) =>
    postJSON<{ analysis_request: AnalysisRequestRecord }>(
      `/analysis_requests/${id}/start_work`,
      {},
    ),

  completeAnalysisRequest: (id: number) =>
    postJSON<{ analysis_request: AnalysisRequestRecord }>(
      `/analysis_requests/${id}/complete`,
      {},
    ),

  cancelAnalysisRequest: (id: number) =>
    postJSON<{ analysis_request: AnalysisRequestRecord }>(
      `/analysis_requests/${id}/cancel`,
      {},
    ),

  addAnalysisRequestInternalNote: (id: number, body: string) =>
    postJSON<{ internal_note: { id: number; body: string } }>(
      `/analysis_requests/${id}/internal_notes`,
      { body },
    ),

  /** Staff: email the latest invoice (created if missing) as a PDF. */
  emailAnalysisRequestInvoice: (id: number) =>
    postJSON<{ queued: boolean; invoice: AnalysisRequestInvoiceRecord }>(
      `/analysis_requests/${id}/email_invoice`,
      {},
    ),

  /** Staff: link an assessment session; it becomes a submitter deliverable. */
  linkRequestAssessmentSession: (id: number, assessmentSessionId: number) =>
    postJSON<{ analysis_request: AnalysisRequestRecord }>(
      `/analysis_requests/${id}/link_assessment_session`,
      { assessment_session_id: assessmentSessionId },
    ),

  /** Staff: unlink an assessment session from the request's deliverables. */
  unlinkRequestAssessmentSession: (id: number, assessmentSessionId: number) =>
    postJSON<{ analysis_request: AnalysisRequestRecord }>(
      `/analysis_requests/${id}/assessment_sessions/${assessmentSessionId}`,
      {},
      "DELETE",
    ),

  /** Send a message on a request (owner, assigned coach or staff). */
  createAnalysisRequestMessage: (id: number, body: string) =>
    postJSON<{ message: AnalysisRequestMessageRecord }>(
      `/analysis_requests/${id}/messages`,
      { body },
    ),

  /** Guest reply via the secure token (no session). */
  createGuestAnalysisRequestMessage: (token: string, body: string) =>
    postJSON<{ message: AnalysisRequestMessageRecord }>(
      `/analysis_requests/guest_access/${encodeURIComponent(token)}/messages`,
      { body },
    ),

  /** Staff/coach: create the linked analysis and start production. */
  startAnalysisRequest: (id: number) =>
    postJSON<{ analysis_request: AnalysisRequestRecord }>(
      `/analysis_requests/${id}/start_analysis`,
      {},
    ),

  // ---------- Invoice ledger (IDENTITY-265) ----------

  /** Admin/curator invoice list with filters + filtered totals. */
  adminInvoices: (filters: InvoiceFilters = {}) => {
    const query = new URLSearchParams();
    if (filters.status && filters.status !== "all") query.set("status", filters.status);
    if (filters.q) query.set("q", filters.q);
    if (filters.from) query.set("from", filters.from);
    if (filters.to) query.set("to", filters.to);
    if (filters.overdueOnly) query.set("overdue", "1");
    if (filters.page) query.set("page", String(filters.page));
    if (filters.per_page) query.set("per_page", String(filters.per_page));
    const suffix = query.toString() ? `?${query.toString()}` : "";
    return fetchAPI<InvoiceLedger>(`/admin/invoices${suffix}`);
  },

    /** Staff: email one specific invoice (re-sending is allowed). */
  emailAdminInvoice: (id: number) =>
    postJSON<{ queued: boolean; invoice: AnalysisRequestInvoiceRecord }>(
      `/admin/invoices/${id}/email`,
      {},
    ),

  /**
   * Published sources (sessions, consolidations) available for calculating a
   * player's official skill level.
   *
   * GET /api/v1/players/:id/skill_level_sources
   */
  skillLevelSources: (playerId: number) =>
    fetchAPI<SkillLevelSources>(`/players/${playerId}/skill_level_sources`),

  /**
   * Calculate a player's official skill level from a published source.
   *
   * POST /api/v1/players/:id/calculate_skill_level
   * Body: { source_type: "AssessmentSession" | "RankingConsolidation", source_id: number }
   */
  calculateSkillLevel: (
    playerId: number,
    sourceType: "AssessmentSession" | "RankingConsolidation",
    sourceId: number,
  ) =>
    postJSON<{
      official_skill_level: string;
      official_skill_level_score: number;
      official_skill_level_calculated_at: string;
    }>(`/players/${playerId}/calculate_skill_level`, {
      source_type: sourceType,
      source_id: sourceId,
    }),
  // ---------- Public profiles ----------
  publicProfile: (slug: string) =>
    fetchAPI<ProfileResponse>(`/profiles/${encodeURIComponent(slug)}`),
  publicPlayerPortfolio: (slug: string) =>
    fetchAPI<{ player: PortfolioEntry[] }>(`/profiles/${encodeURIComponent(slug)}/player`),
  publicCoachPortfolio: (slug: string) =>
    fetchAPI<{ coach: PortfolioEntry[] }>(`/profiles/${encodeURIComponent(slug)}/coach`),
  publicProfileDashboard: (slug: string) =>
    fetchAPI<{ dashboard: PublicProfileDashboard }>(`/profiles/${encodeURIComponent(slug)}/dashboard`),
  publicProfilePhotos: (slug: string) =>
    fetchAPI<{ photos: ProfilePhoto[] }>(`/profiles/${encodeURIComponent(slug)}/photos`),
  publicProfileVideos: (slug: string) =>
    fetchAPI<{ videos: VideoReference[] }>(`/profiles/${encodeURIComponent(slug)}/videos`),
  myPublicProfile: () => fetchAPI<ProfileResponse>("/me/public_profile"),
  updateMyPublicProfile: (body: PublicProfileUpdate) =>
    postJSON<{ profile: PublicProfileData; tabs?: TabMeta[] }>(
      "/me/public_profile", { profile: body }, "PATCH",
    ),
  previewMyPublicProfile: () =>
    fetchAPI<ProfileResponse & { preview: boolean }>("/me/public_profile/preview"),
  uploadMyProfileAvatar: (file: File) => {
    const form = new FormData(); form.append("avatar", file);
    return postFormData<{ profile: PublicProfileData }>("/me/public_profile/avatar", form);
  },
  deleteMyProfileAvatar: () =>
    postJSON<void>("/me/public_profile/avatar", {}, "DELETE"),
  uploadMyProfileCover: (file: File) => {
    const form = new FormData(); form.append("cover_image", file);
    return postFormData<{ profile: PublicProfileData }>("/me/public_profile/cover_image", form);
  },
  deleteMyProfileCover: () =>
    postJSON<void>("/me/public_profile/cover_image", {}, "DELETE"),
  myProfileHistory: () =>
    fetchAPI<{ profile_history_entries: PortfolioEntry[] }>("/me/public_profile/history_entries"),
  
  // ---------- Countries ----------
  getCountries: () =>
    fetchAPI<{ countries: CountryOption[] }>("/countries"),

  // ---------- Admin Countries ----------
  adminGetCountries: (params?: {
    q?: string;
    is_bvb_country?: boolean;
    has_organisations?: boolean;
    has_locations?: boolean;
    sort?: "name" | "code" | "continent";
    order?: "asc" | "desc";
    page?: number;
    per_page?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.q) qs.set("q", params.q);
    if (params?.is_bvb_country) qs.set("is_bvb_country", "true");
    if (params?.has_organisations) qs.set("has_organisations", "true");
    if (params?.has_locations) qs.set("has_locations", "true");
    if (params?.sort) qs.set("sort", params.sort);
    if (params?.order) qs.set("order", params.order);
    if (params?.page) qs.set("page", String(params.page));
    if (params?.per_page) qs.set("per_page", String(params.per_page));
    const query = qs.toString();
    return fetchAPI<{
      countries: CountryOption[];
      meta: { page: number; per_page: number; total: number; total_pages: number };
    }>(`/admin/countries${query ? `?${query}` : ""}`);
  },

  adminCreateCountry: (data: CountryInput) =>
    postJSON<{ country: CountryOption }>("/admin/countries", { country: data }),

  adminUpdateCountry: (id: number, data: Partial<CountryInput>) =>
    postJSON<{ country: CountryOption }>(
      `/admin/countries/${encodeURIComponent(String(id))}`,
      { country: data },
      "PATCH",
    ),

  adminDeleteCountry: (id: number) =>
    postJSON<void>(
      `/admin/countries/${encodeURIComponent(String(id))}`,
      {},
      "DELETE",
    ),
  
  createProfileHistory: (body: ProfileHistoryInput) =>
    postJSON<{ profile_history_entry: PortfolioEntry }>(
      "/me/public_profile/history_entries", { profile_history_entry: body },
    ),
  updateProfileHistory: (id: number, body: Partial<ProfileHistoryInput>) =>
    postJSON<{ profile_history_entry: PortfolioEntry }>(
      `/me/public_profile/history_entries/${id}`, { profile_history_entry: body }, "PATCH",
    ),
  deleteProfileHistory: (id: number) =>
    postJSON<void>(`/me/public_profile/history_entries/${id}`, {}, "DELETE"),
  myProfilePhotos: () => fetchAPI<{ photos: ProfilePhoto[] }>("/me/public_profile/photos"),
  uploadProfilePhoto: (file: File, body: ProfilePhotoInput) => {
    const form = new FormData(); form.append("image", file);
    Object.entries(body).forEach(([key, value]) => {
      if (value !== undefined && value !== null) form.append(`profile_photo[${key}]`, String(value));
    });
    return postFormData<{ photo: ProfilePhoto }>("/me/public_profile/photos", form);
  },
  updateProfilePhoto: (id: number, body: Partial<ProfilePhotoInput>) =>
    postJSON<{ photo: ProfilePhoto }>(`/me/public_profile/photos/${id}`, { profile_photo: body }, "PATCH"),
  deleteProfilePhoto: (id: number) =>
    postJSON<void>(`/me/public_profile/photos/${id}`, {}, "DELETE"),
  reorderProfilePhotos: (ids: number[]) =>
    postJSON<{ photos: ProfilePhoto[] }>("/me/public_profile/photos/reorder", { ids }, "PATCH"),
  myProfileVideos: () => fetchAPI<{ videos: VideoReference[] }>("/me/public_profile/videos"),
  createProfileVideo: (body: ProfileVideoInput) =>
    postJSON<{ video: VideoReference }>("/me/public_profile/videos", body),
  updateProfileVideo: (id: number, body: Partial<ProfileVideoInput>) =>
    postJSON<{ video: VideoReference }>(`/me/public_profile/videos/${id}`, body, "PATCH"),
  deleteProfileVideo: (id: number) =>
    postJSON<void>(`/me/public_profile/videos/${id}`, {}, "DELETE"),

  // ---------- Social: Friendships ----------
  createFriendshipRequest: (accountId: number) =>
    postJSON<FriendshipActionResponse>("/friendships", { recipient_account_id: accountId }),
  getFriendships: (params?: { page?: number; per_page?: number }) => {
    const qs = new URLSearchParams();
    if (params?.page) qs.set("page", String(params.page));
    if (params?.per_page) qs.set("per_page", String(params.per_page));
    return fetchAPI<FriendshipListResponse>(`/friendships${qs.toString() ? `?${qs.toString()}` : ""}`);
  },
  getReceivedFriendRequests: (params?: { page?: number; per_page?: number }) => {
    const qs = new URLSearchParams();
    if (params?.page) qs.set("page", String(params.page));
    if (params?.per_page) qs.set("per_page", String(params.per_page));
    return fetchAPI<FriendshipListResponse>(`/friendship_requests/received${qs.toString() ? `?${qs.toString()}` : ""}`);
  },
  getSentFriendRequests: (params?: { page?: number; per_page?: number }) => {
    const qs = new URLSearchParams();
    if (params?.page) qs.set("page", String(params.page));
    if (params?.per_page) qs.set("per_page", String(params.per_page));
    return fetchAPI<FriendshipListResponse>(`/friendship_requests/sent${qs.toString() ? `?${qs.toString()}` : ""}`);
  },
  getPendingFriendRequestCount: () =>
    fetchAPI<{ count: number }>("/friendship_requests/count"),
  acceptFriendshipRequest: (id: number) =>
    postJSON<FriendshipActionResponse>(`/friendships/${id}/accept`, {}),
  declineFriendshipRequest: (id: number) =>
    postJSON<FriendshipActionResponse>(`/friendships/${id}/decline`, {}),
  cancelFriendshipRequest: (id: number) =>
    postJSON<FriendshipActionResponse>(`/friendships/${id}/cancel`, {}),
  endFriendship: (id: number) =>
    postJSON<FriendshipActionResponse>(`/friendships/${id}`, {}, "DELETE"),

  // ---------- Social: Account Follows ----------
  followAccount: (accountId: number) =>
    postJSON<FollowResponse>("/account/follows", { followed_account_id: accountId }),
  getFollowers: (params?: { page?: number; per_page?: number }) => {
    const qs = new URLSearchParams();
    if (params?.page) qs.set("page", String(params.page));
    if (params?.per_page) qs.set("per_page", String(params.per_page));
    return fetchAPI<FollowListResponse>(`/account/follows/followers${qs.toString() ? `?${qs.toString()}` : ""}`);
  },
  getFollowing: (params?: { page?: number; per_page?: number }) => {
    const qs = new URLSearchParams();
    if (params?.page) qs.set("page", String(params.page));
    if (params?.per_page) qs.set("per_page", String(params.per_page));
    return fetchAPI<FollowListResponse>(`/account/follows/following${qs.toString() ? `?${qs.toString()}` : ""}`);
  },
  unfollowAccount: (followedAccountId: number) =>
    postJSON<void>(`/account/follows/${followedAccountId}`, {}, "DELETE"),
  silenceFollower: (followerAccountId: number) =>
    postJSON<FollowResponse>(`/account/follows/${followerAccountId}/silence`, {}),
  unsilenceFollower: (followerAccountId: number) =>
    postJSON<FollowResponse>(`/account/follows/${followerAccountId}/unsilence`, {}),

  // ---------- Social: Account Blocks ----------
  blockAccount: (accountId: number) =>
    postJSON<{ blocked: boolean }>("/account/blocks", { blocked_account_id: accountId }),
  getBlockedAccounts: (params?: { page?: number; per_page?: number }) => {
    const qs = new URLSearchParams();
    if (params?.page) qs.set("page", String(params.page));
    if (params?.per_page) qs.set("per_page", String(params.per_page));
    return fetchAPI<BlockListResponse>(`/account/blocks${qs.toString() ? `?${qs.toString()}` : ""}`);
  },
  unblockAccount: (blockedAccountId: number) =>
    postJSON<void>(`/account/blocks/${blockedAccountId}`, {}, "DELETE"),

  // ---------- Messaging (IDENTITY-291) ----------
  // Private one-to-one conversations and owner-published group announcements.
  // Text-only by design: the API has no attachment endpoints and this client
  // must not grow any.
  getConversations: (params?: { page?: number; per_page?: number }) => {
    const qs = new URLSearchParams();
    if (params?.page) qs.set("page", String(params.page));
    if (params?.per_page) qs.set("per_page", String(params.per_page));
    const query = qs.toString();
    return fetchAPI<ConversationListResponse>(`/conversations${query ? `?${query}` : ""}`);
  },
  startConversation: (recipientAccountId: number) =>
    postJSON<{ conversation: ConversationPayload }>(
      "/conversations",
      { recipient_account_id: recipientAccountId },
    ),
  getConversation: (conversationId: number) =>
    fetchAPI<{ conversation: ConversationPayload }>(`/conversations/${conversationId}`),
  getConversationBySlug: (slug: string) =>
    fetchAPI<{ conversation: ConversationPayload }>(`/conversations/by_slug/${slug}`),
  markConversationRead: (conversationId: number) =>
    postJSON<{ conversation: ConversationPayload }>(`/conversations/${conversationId}/mark_read`, {}, "PATCH"),
  getConversationMessages: (conversationId: number, params?: { page?: number; per_page?: number }) => {
    const qs = new URLSearchParams();
    if (params?.page) qs.set("page", String(params.page));
    if (params?.per_page) qs.set("per_page", String(params.per_page));
    const query = qs.toString();
    return fetchAPI<MessageListResponse>(`/conversations/${conversationId}/messages${query ? `?${query}` : ""}`);
  },
  sendMessage: (conversationId: number, body: string) =>
    postJSON<{ message: MessagePayload }>(`/conversations/${conversationId}/messages`, { body }),
  editMessage: (messageId: number, body: string) =>
    postJSON<{ message: MessagePayload }>(`/messages/${messageId}`, { body }, "PATCH"),
  deleteMessage: (messageId: number) =>
    postJSON<{ message: MessagePayload }>(`/messages/${messageId}`, {}, "DELETE"),

  getGroupAnnouncements: (groupId: number | string, params?: { page?: number; per_page?: number }) => {
    const qs = new URLSearchParams();
    if (params?.page) qs.set("page", String(params.page));
    if (params?.per_page) qs.set("per_page", String(params.per_page));
    const query = qs.toString();
    return fetchAPI<AnnouncementListResponse>(`/groups/${groupId}/announcements${query ? `?${query}` : ""}`);
  },
  publishGroupAnnouncement: (groupId: number | string, body: string) =>
    postJSON<{ announcement: AnnouncementPayload }>(`/groups/${groupId}/announcements`, { body }),
  editGroupAnnouncement: (announcementId: number, body: string) =>
    postJSON<{ announcement: AnnouncementPayload }>(`/group_announcements/${announcementId}`, { body }, "PATCH"),
  deleteGroupAnnouncement: (announcementId: number) =>
    postJSON<{ announcement: AnnouncementPayload }>(`/group_announcements/${announcementId}`, {}, "DELETE"),

  // ---------- Social: Relationship State ----------
  getRelationship: (accountId: number) =>
    fetchAPI<{ relationship: RelationshipState }>(`/accounts/${accountId}/relationship`),

  // ---------- People Discovery (Phase 2) ----------
  // Friends-of-Friends Recommendations
  getPeopleSuggestions: (params?: { page?: number; per_page?: number; role?: string }) => {
    const qs = new URLSearchParams();
    if (params?.page) qs.set("page", String(params.page));
    if (params?.per_page) qs.set("per_page", String(params.per_page));
    if (params?.role) qs.set("role", params.role);
    return fetchAPI<PeopleSuggestionResponse>(`/accounts/suggestions?${qs.toString()}`);
  },
  searchPeople: (params?: { q?: string; role?: string; page?: number; per_page?: number; friend_only?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.q) qs.set("q", params.q);
    if (params?.role) qs.set("role", params.role);
    if (params?.friend_only) qs.set("friend_only", "true");
    if (params?.page) qs.set("page", String(params.page));
    if (params?.per_page) qs.set("per_page", String(params.per_page));
    const query = qs.toString();
    return fetchAPI<PeopleSearchResponse>(`/accounts/member_search?${query}`);
  },

  fetchProfileMedia: async (path: string): Promise<Blob> => {
    // ActiveStorage URLs (from People search, friendships, follows) are served directly
    // from Rails at /rails/active_storage/... and don't need API_BASE_URL or auth headers
    // (they're signed representation URLs). Public profile endpoints (/profiles/:slug/avatar)
    // need API_BASE_URL and auth headers.
    // url_for in Rails returns absolute URLs in development (http://127.0.0.1:3001/rails/...)
    // and relative paths in production. Handle both.
    const isActiveStorage =
      path.startsWith("/rails/active_storage/") ||
      path.includes("/rails/active_storage/");

    let url: string;
    let headers: HeadersInit;
    if (isActiveStorage) {
      // Convert absolute ActiveStorage URLs to relative paths so they go through
      // the Vite proxy (/rails/* -> http://127.0.0.1:3001). This avoids CORS issues
      // with 127.0.0.1 vs localhost in development.
      try {
        const parsed = new URL(path);
        if (parsed.pathname.startsWith("/rails/active_storage/")) {
          url = parsed.pathname + parsed.search;
        } else {
          url = path;
        }
      } catch {
        // Not a valid absolute URL, use as-is (relative path)
        url = path;
      }
      headers = {};
    } else {
      url = `${API_BASE_URL}${path}`;
      headers = authHeaders();
    }

    const response = await fetch(url, { headers });
    if (!response.ok) throw new Error(response.status === 404 ? "Media not found" : `Media error: ${response.status}`);
    return response.blob();
  },
};

// ---------- Public Profile Types ----------
export type PublicProfileVisibility = "public" | "private";
export interface TabMeta { key: string; label: string; available: boolean }
export interface PublicRoleProfile {
  id: number; slug: string | null; display_name: string; is_primary?: boolean | null;
  // Player-specific fields (present when the role profile is a player)
  preferred_position?: string | null;
  preferred_function?: string | null;
  self_reported_level?: string | null;
  official_skill_level?: string | null;
  official_skill_level_score?: number | null;
  // Coach-specific fields (present when the role profile is a coach)
  coaching_level?: string | null;
  qualifications?: string | null;
}
export interface PublicAccountLocation {
  id: number; role: "origin" | "base" | "current"; visibility: "public";
  location: {
    id: number; name: string; slug: string; location_type: string;
    locality: string | null; administrative_area: string | null; country_code: string | null;
    country?: CountryRef | null;
  };
}
export interface CountryRef {
  id: number;
  code: string;
  name: string;
  flag_emoji?: string | null;
  /** Continent name (e.g. "Oceania"). Present on admin list payloads. */
  continent?: string | null;
  /** True for beach-volleyball-producing nations. Present on admin list payloads. */
  is_bvb_country?: boolean;
  /** Number of organisations representing this country. Present on admin list payloads. */
  organisation_count?: number;
  /** Number of locations in this country. Present on admin list payloads. */
  location_count?: number;
}

/** Input for creating/updating a country (admin only) */
export interface CountryInput {
  name: string;
  code: string;
  continent: string;
  flag_emoji?: string | null;
  is_bvb_country: boolean;
}

/** Alias for country select options */
export type CountryOption = CountryRef;

export interface PublicProfileData {
  account_id: number;
  slug?: string | null;
  display_name: string;
  bio?: string | null;
  // nationality can be a CountryRef object (new format) or string (legacy)
  nationality?: CountryRef | string | null;
  languages?: string | null;
  years_experience?: number | null;
  website?: string | null;
  social_links?: Record<string, string> | null;
  profile_visibility?: PublicProfileVisibility;
  avatar_url?: string | null;
  cover_image_url?: string | null;
  section_visibility?: Record<string, PublicProfileVisibility>;
  player_profiles?: PublicRoleProfile[];
  coach_profiles?: PublicRoleProfile[];
  locations?: PublicAccountLocation[];
  // Viewer-specific relationship state (from /api/v1/accounts/:id/relationship)
  viewer_relationship?: {
    is_following: boolean;
    is_followed_by: boolean;
    is_friend: boolean;
    friendship_status: "pending" | "accepted" | "declined" | "cancelled" | "ended" | null;
    pending_friendship: { id: number; direction: "sent" | "received" } | null;
    is_blocked: boolean;
    has_blocked_viewer: boolean;
    can_send_friend_request: boolean;
    friendship_cooldown_until: string | null;
  };
}

// ---------- Social: Friendships ----------

export interface FriendshipSummary {
  id: number;
  status: "pending" | "accepted" | "declined" | "cancelled" | "ended";
  requested_at: string;
  responded_at: string | null;
  ended_at: string | null;
  requester: AccountSummary;
  recipient: AccountSummary;
  viewer_is_requester: boolean;
  viewer_is_recipient: boolean;
}

export interface AccountSummary {
  id: number;
  slug: string | null;
  display_name: string;
  avatar_url: string | null;
}

export interface RelationshipState {
  is_friend: boolean;
  friendship_status: string | null;
  pending_friendship: { id: number; direction: "sent" | "received" } | null;
  is_following: boolean;
  is_followed_by: boolean;
  is_blocked: boolean;
  has_blocked_viewer: boolean;
  can_send_friend_request: boolean;
  friendship_cooldown_until?: string | null;
}

export interface PeopleAccountSummary extends AccountSummary {
  roles: ("player" | "coach")[];
  location: {
    id: number;
    name: string;
    locality: string | null;
    administrative_area: string | null;
    country_code: string | null;
  } | null;
  mutual_friends_count?: number;
  relationship_state?: RelationshipState;
}

export interface PeopleSearchResponse {
  data: PeopleAccountSummary[];
  meta: {
    page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
}

export interface PeopleSuggestionResponse {
  data: (PeopleAccountSummary & { mutual_friends_count: number; relationship_state: RelationshipState })[];
  meta: {
    page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
}

export interface FriendshipRequestResponse {
  friendship: FriendshipSummary;
}

export interface FriendshipListResponse {
  data: FriendshipSummary[];
  meta: {
    page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
}

export interface FriendshipActionResponse {
  friendship: FriendshipSummary;
}

// ---------- Social: Account Follows ----------

export interface FollowSummary {
  id: number;
  follower: AccountSummary;
  followed: AccountSummary;
  silenced_at: string | null;
  created_at: string;
  viewer_is_follower: boolean;
  viewer_is_followed: boolean;
}

export interface FollowResponse {
  follow: FollowSummary;
}

export interface FollowListResponse {
  data: FollowSummary[];
  meta: {
    page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
}

// ---------- Social: Account Blocks ----------

export interface BlockSummary {
  id: number;
  blocker: AccountSummary;
  blocked: AccountSummary;
  created_at: string;
}

export interface BlockListResponse {
  data: BlockSummary[];
  meta: {
    page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
}

// ---------- People Discovery (Phase 2) ----------

// Re-export the new types defined above (PeopleAccountSummary, PeopleSearchResponse, PeopleSuggestionResponse, RelationshipState)
// These replace the old PeopleSuggestion types with more comprehensive data

// ---------- Social: Relationship State ----------
export interface ProfileResponse {
  profile: PublicProfileData;
  tabs: TabMeta[];
  viewer?: { is_owner: boolean; can_edit: boolean };
}
export interface PublicProfileUpdate {
  profile_visibility?: PublicProfileVisibility;
  display_name?: string | null;
  bio?: string | null;
  // nationality as string (legacy) or nationality_id as number (new)
  nationality?: string | null;
  nationality_id?: number | null;
  languages?: string | null;
  years_experience?: number | null;
  website?: string | null;
  social_links?: Record<string, string> | null;
  section_visibility?: Record<string, PublicProfileVisibility>;
}
export interface PortfolioEntry {
  id: number | string;
  kind: string;
  source: "official" | "self_reported";
  title: string;
  role?: string | null;
  result?: string | null;
  division_label?: string | null;
  starts_on?: string | null;
  ends_on?: string | null;
  position?: number;
  notes?: string | null;
  visibility?: PublicProfileVisibility;
  status?: string;
  current?: boolean;
  player_profile_id?: number | null;
  coach_profile_id?: number | null;
  profile_name?: string | null;
  organisation_name?: string | null;
}
export interface ProfileHistoryInput {
  kind: string; title: string; visibility: PublicProfileVisibility;
  player_profile_id?: number | null; coach_profile_id?: number | null;
  partner_name?: string | null; result?: string | null; division_label?: string | null;
  starts_on?: string | null; ends_on?: string | null; position?: number;
  notes?: string | null; organisation_id?: number | null;
}
export interface DashboardStats {
  total: number; official: number; self_reported: number;
  by_kind: Record<string, number>; by_source: Record<string, number>;
  activity_by_year: Record<string, number>;
  earliest_year: number | null; latest_year: number | null; upcoming: number;
  skill_levels?: {
    player_profile_id: number; display_name: string; level: string; score: number | null;
    calculated_at: string | null; source_name: string | null;
  }[];
}
export interface PublicProfileDashboard {
  roles: string[];
  player: DashboardStats | null;
  coach: DashboardStats | null;
  totals: DashboardStats;
  public_locations_count: number;
}
export interface ProfilePhoto {
  id: number; caption: string | null; taken_on: string | null;
  visibility: PublicProfileVisibility; position: number; featured: boolean; image_path: string;
}
export interface ProfilePhotoInput {
  caption?: string | null; taken_on?: string | null; visibility?: PublicProfileVisibility;
  position?: number; featured?: boolean;
}
export interface ProfileVideoInput {
  video: { source_url?: string; title?: string; description?: string; visibility?: PublicProfileVisibility };
  reference: {
    title?: string; description?: string; position?: number;
    start_seconds?: number | null; end_seconds?: number | null;
  };
}

// ---------- Messaging (IDENTITY-291) ----------
// Text-only by design: none of these shapes carry an attachment field, and the
// API exposes none. A soft-deleted message serializes as a tombstone (body:
// null, deleted: true) so history stays explicable in place.

export interface MessagingAccountSummary {
  id: number;
  slug: string | null;
  display_name: string;
  avatar_url: string | null;
}

export interface MessagePayload {
  id: number;
  conversation_id: number;
  sender: MessagingAccountSummary | null;
  body: string | null;
  deleted: boolean;
  edited: boolean;
  edited_at: string | null;
  created_at: string;
}

export interface ConversationPayload {
  id: number;
  participants: MessagingAccountSummary[];
  other_participant: MessagingAccountSummary | null;
  last_message_at: string;
  last_read_at: string | null;
  archived_at: string | null;
  muted_at: string | null;
  created_at: string;
}

export interface ConversationSummary extends ConversationPayload {
  unread_count: number;
  last_message: {
    id: number;
    body: string;
    sender_id: number;
    created_at: string;
  } | null;
}

export interface PaginatedMeta {
  page: number;
  per_page: number;
  total: number;
  total_pages: number;
}

export interface ConversationListResponse {
  data: ConversationSummary[];
  meta: PaginatedMeta;
}

export interface MessageListResponse {
  data: MessagePayload[];
  meta: PaginatedMeta;
}

export interface AnnouncementPayload {
  id: number;
  group_id: number;
  author: MessagingAccountSummary | null;
  body: string | null;
  deleted: boolean;
  edited: boolean;
  edited_at: string | null;
  created_at: string;
}

export interface AnnouncementListResponse {
  data: AnnouncementPayload[];
  meta: PaginatedMeta;
}

// ---------- Playing Availability Timetable (IDENTITY-293) ----------

export type PlayingScheduleStatus = "open" | "closed";

export interface PlayingScheduleOwner {
  id: number;
  name: string;
  slug: string | null;
}

export interface PlayingScheduleSummary {
  id: number;
  title: string;
  description: string | null;
  status: PlayingScheduleStatus;
  status_label: string;
  owner_type: "group" | "organisation";
  owner: PlayingScheduleOwner | null;
  starts_on: string;
  open_until_date: string | null;
  timezone: string;
  slot_minutes: number;
  window: { starts: string; ends: string };
  max_participants: number | null;
  participants_count: number;
  is_full: boolean;
  can_edit: boolean;
  is_participant: boolean;
  created_by: { account_id: number; name: string };
  created_at: string;
  updated_at: string;
}

export interface PlayingScheduleSlot {
  slot_date: string;
  starts_at: string;
  ends_at: string;
  /** Local wall-clock start label ("18:00"), computed server-side. */
  time_label: string;
  end_label: string;
  count: number;
  mine: boolean;
  available: { account_id: number; name: string }[];
}

export interface PlayingScheduleWeekPayload extends PlayingScheduleSummary {
  week: { start: string; end: string };
  slots: PlayingScheduleSlot[];
}

export interface PlayingScheduleInput {
  title: string;
  description?: string | null;
  starts_on: string;
  slot_minutes?: number;
  window_starts_at?: string;
  window_ends_at?: string;
  timezone?: string;
  open_until_date?: string | null;
  max_participants?: number | null;
}

export const playingAvailabilityApi = {
  listForGroup: (groupIdOrSlug: number | string) =>
    fetchAPI<{ playing_schedules: PlayingScheduleSummary[] }>(
      `/groups/${groupIdOrSlug}/playing_schedules`,
    ).then((response) => response.playing_schedules),

  listForOrganisation: (organisationIdOrSlug: number | string) =>
    fetchAPI<{ playing_schedules: PlayingScheduleSummary[] }>(
      `/organisations/${organisationIdOrSlug}/playing_schedules`,
    ).then((response) => response.playing_schedules),

  createForGroup: (groupIdOrSlug: number | string, input: PlayingScheduleInput) =>
    postJSON<{ playing_schedule: PlayingScheduleSummary }>(
      `/groups/${groupIdOrSlug}/playing_schedules`,
      { playing_schedule: input },
    ).then((response) => response.playing_schedule),

  createForOrganisation: (organisationIdOrSlug: number | string, input: PlayingScheduleInput) =>
    postJSON<{ playing_schedule: PlayingScheduleSummary }>(
      `/organisations/${organisationIdOrSlug}/playing_schedules`,
      { playing_schedule: input },
    ).then((response) => response.playing_schedule),

  week: (scheduleId: number, week?: string) => {
    const query = week ? `?week=${encodeURIComponent(week)}` : "";
    return fetchAPI<{ playing_schedule: PlayingScheduleWeekPayload }>(
      `/playing_schedules/${scheduleId}${query}`,
    ).then((response) => response.playing_schedule);
  },

  update: (scheduleId: number, input: Partial<PlayingScheduleInput>) =>
    postJSON<{ playing_schedule: PlayingScheduleSummary }>(
      `/playing_schedules/${scheduleId}`,
      { playing_schedule: input },
      "PATCH",
    ).then((response) => response.playing_schedule),

  close: (scheduleId: number) =>
    postJSON<{ playing_schedule: PlayingScheduleSummary }>(
      `/playing_schedules/${scheduleId}/close`,
      {},
    ).then((response) => response.playing_schedule),

  reopen: (scheduleId: number) =>
    postJSON<{ playing_schedule: PlayingScheduleSummary }>(
      `/playing_schedules/${scheduleId}/reopen`,
      {},
    ).then((response) => response.playing_schedule),

  /**
   * Replaces the caller's availability for one week. Repeated calls are
   * idempotent. A full schedule rejects a NEW participant with the
   * `schedule_full` error code; an existing participant can always edit.
   */
  setAvailability: (
    scheduleId: number,
    week: string,
    slots: { slot_date: string; starts_at: string }[],
  ) =>
    postJSON<{ playing_schedule: PlayingScheduleWeekPayload }>(
      `/playing_schedules/${scheduleId}/availability`,
      { week, slots },
      "PUT",
    ).then((response) => response.playing_schedule),

  /** Withdraws the caller's availability for one week; frees a place immediately. */
  withdrawAvailability: (scheduleId: number, week: string) =>
    postJSON<{ playing_schedule: PlayingScheduleWeekPayload }>(
      `/playing_schedules/${scheduleId}/availability?week=${encodeURIComponent(week)}`,
      {},
      "DELETE",
    ).then((response) => response.playing_schedule),
};

// ---------- Playing Proposals (Phase 2: the Doodle-style "who's in?") ----------
// A proposal names ONE concrete date/time; members answer can_play / maybe /
// cant_play. "Not responded" is the absence of a row. The cap is enforced by
// the API (error_code "proposal_full") — the frontend only mirrors it.
export type PlayingProposalStatus = "open" | "cancelled";
export type PlayingProposalResponseValue = "can_play" | "maybe" | "cant_play";

export interface PlayingProposalRosterEntry {
  account_id: number;
  name: string;
}

export interface PlayingProposal {
  id: number;
  title: string;
  description: string | null;
  location_text: string | null;
  starts_at: string;
  ends_at: string;
  status: PlayingProposalStatus;
  status_label: string;
  owner_type: "group" | "organisation";
  max_players: number | null;
  can_play_count: number;
  maybe_count: number;
  cant_play_count: number;
  is_full: boolean;
  my_response: PlayingProposalResponseValue | null;
  can_edit: boolean;
  rosters: {
    can_play: PlayingProposalRosterEntry[];
    maybe: PlayingProposalRosterEntry[];
    cant_play: PlayingProposalRosterEntry[];
  };
  created_by: { account_id: number; name: string };
}

export interface PlayingProposalInput {
  title: string;
  description?: string | null;
  location_text?: string | null;
  starts_at: string;
  ends_at: string;
  max_players?: number | null;
}

export const playingProposalsApi = {
  listForGroup: (groupIdOrSlug: number | string) =>
    fetchAPI<{ playing_proposals: PlayingProposal[] }>(
      `/groups/${groupIdOrSlug}/playing_proposals`,
    ).then((response) => response.playing_proposals),

  listForOrganisation: (organisationIdOrSlug: number | string) =>
    fetchAPI<{ playing_proposals: PlayingProposal[] }>(
      `/organisations/${organisationIdOrSlug}/playing_proposals`,
    ).then((response) => response.playing_proposals),

  createForGroup: (groupIdOrSlug: number | string, input: PlayingProposalInput) =>
    postJSON<{ playing_proposal: PlayingProposal }>(
      `/groups/${groupIdOrSlug}/playing_proposals`,
      { playing_proposal: input },
    ).then((response) => response.playing_proposal),

  createForOrganisation: (organisationIdOrSlug: number | string, input: PlayingProposalInput) =>
    postJSON<{ playing_proposal: PlayingProposal }>(
      `/organisations/${organisationIdOrSlug}/playing_proposals`,
      { playing_proposal: input },
    ).then((response) => response.playing_proposal),

  cancel: (proposalId: number) =>
    postJSON<{ playing_proposal: PlayingProposal }>(
      `/playing_proposals/${proposalId}/cancel`,
      {},
    ).then((response) => response.playing_proposal),

  setResponse: (proposalId: number, response: PlayingProposalResponseValue) =>
    postJSON<{ playing_proposal: PlayingProposal }>(
      `/playing_proposals/${proposalId}/response`,
      { playing_proposal_response: { response } },
      "PUT",
    ).then((response) => response.playing_proposal),

  /** Withdraws the caller's response; frees a capped place immediately. */
  withdrawResponse: (proposalId: number) =>
    postJSON<{ playing_proposal: PlayingProposal }>(
      `/playing_proposals/${proposalId}/response`,
      {},
      "DELETE",
    ).then((response) => response.playing_proposal),
};
