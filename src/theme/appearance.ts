/**
 * Appearance preference model and the single central theme resolver (Phase 4).
 *
 * The raw *preference* (`light | dark | system | automatic`) is deliberately
 * kept separate from the resolved *theme* (`day | night`). Components consume
 * semantic tokens and this resolver — never the other way round, and never an
 * independent theme calculation.
 */
import { isDaylight, type GeoPoint } from "./sunTimes";

export const APPEARANCE_PREFERENCES = [
  "light",
  "dark",
  "system",
  "automatic",
] as const;

export type AppearancePreference = (typeof APPEARANCE_PREFERENCES)[number];

/** The resolved theme applied to the document (`data-theme`). */
export type ResolvedTheme = "day" | "night";

/** Recommended default per the migration plan (subject to owner approval). */
export const DEFAULT_APPEARANCE_PREFERENCE: AppearancePreference = "automatic";

/**
 * localStorage key. Matches the `bvb.` namespace used by the sidebar collapse
 * preference (`bvb.sidebar.collapsed`) and the nav groups key.
 */
export const APPEARANCE_STORAGE_KEY = "bvb.appearance.preference";

/** Event dispatched on the window whenever the stored preference changes. */
export const APPEARANCE_CHANGED_EVENT = "bvb:appearance-preference-changed";

export function isAppearancePreference(
  value: unknown,
): value is AppearancePreference {
  return (
    typeof value === "string" &&
    (APPEARANCE_PREFERENCES as readonly string[]).includes(value)
  );
}

/**
 * Read the stored raw preference. Any failure (storage blocked, malformed or
 * obsolete value) falls back to the default so the app always renders.
 */
export function readStoredPreference(): AppearancePreference {
  try {
    const raw = window.localStorage.getItem(APPEARANCE_STORAGE_KEY);
    if (isAppearancePreference(raw)) return raw;
    return DEFAULT_APPEARANCE_PREFERENCE;
  } catch {
    return DEFAULT_APPEARANCE_PREFERENCE;
  }
}

/**
 * Persist the raw preference (never the resolved theme). Returns false if the
 * write failed, e.g. storage is blocked in a private window.
 */
export function writeStoredPreference(preference: AppearancePreference): boolean {
  try {
    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, preference);
    return true;
  } catch {
    return false;
  }
}

/**
 * Admin-controlled allowed preferences cache. The authoritative value comes
 * from the API (`/appearance`), but the last known value is cached locally so
 * offline startup and the pre-paint early apply can honour the restriction.
 */
export const APPEARANCE_ALLOWED_STORAGE_KEY = "bvb.appearance.allowed";

/** Event dispatched when the admin changes the allowed set, to refetch. */
export const APPEARANCE_ALLOWED_CHANGED_EVENT = "bvb:appearance-allowed-changed";

/**
 * Normalise an untrusted allowed-list (array, comma string, or anything else)
 * into a de-duplicated subset of the known preferences in canonical order.
 * An empty/invalid input yields all preferences so there is always something
 * the user can pick.
 */
export function normalizeAllowedAppearances(raw: unknown): AppearancePreference[] {
  let candidates: unknown[];
  if (Array.isArray(raw)) {
    candidates = raw;
  } else if (typeof raw === "string") {
    candidates = raw.split(",");
  } else {
    candidates = [];
  }
  const wanted = new Set(
    candidates
      .filter((v): v is string => typeof v === "string")
      .map((v) => v.trim()),
  );
  const filtered = APPEARANCE_PREFERENCES.filter((pref) => wanted.has(pref));
  return filtered.length > 0 ? filtered : [...APPEARANCE_PREFERENCES];
}

/**
 * The preference actually in effect: the stored preference when the admin
 * allows it, otherwise the first allowed preference in canonical order.
 */
export function effectiveAppearancePreference(
  stored: AppearancePreference,
  allowed: readonly AppearancePreference[],
): AppearancePreference {
  const allowedList =
    allowed.length > 0 ? allowed : APPEARANCE_PREFERENCES;
  return allowedList.includes(stored) ? stored : allowedList[0];
}

export function readCachedAllowedAppearances(): AppearancePreference[] {
  try {
    const raw = window.localStorage.getItem(APPEARANCE_ALLOWED_STORAGE_KEY);
    if (!raw) return [...APPEARANCE_PREFERENCES];
    return normalizeAllowedAppearances(JSON.parse(raw));
  } catch {
    return [...APPEARANCE_PREFERENCES];
  }
}

export function writeCachedAllowedAppearances(
  allowed: readonly AppearancePreference[],
): void {
  try {
    window.localStorage.setItem(
      APPEARANCE_ALLOWED_STORAGE_KEY,
      JSON.stringify([...allowed]),
    );
  } catch {
    // Caching the allowed list is a convenience, not a requirement.
  }
}

export interface ResolveThemeInput {
  /** The raw preference. */
  preference: AppearancePreference;
  /** Whether the OS/browser currently prefers dark (`prefers-color-scheme`). */
  osPrefersDark: boolean;
  /** The instant to resolve for; defaults to now. */
  now?: Date;
  /**
   * Location used only by `automatic`. When absent (or the sun calculation is
   * unavailable), `automatic` falls back to `system` — the documented
   * behaviour.
   */
  location?: GeoPoint | null;
}

/**
 * The single central resolver. Maps a raw preference plus environment input to
 * the resolved `day | night` theme. No side effects, no storage access, no DOM
 * access — so it is trivially unit-testable across the scenario matrix.
 */
export function resolveTheme({
  preference,
  osPrefersDark,
  now = new Date(),
  location = null,
}: ResolveThemeInput): ResolvedTheme {
  switch (preference) {
    case "light":
      // Fixed light always overrides other signals.
      return "day";
    case "dark":
      // Fixed dark always overrides other signals.
      return "night";
    case "system":
      return osPrefersDark ? "night" : "day";
    case "automatic": {
      // Automatic needs a usable location for sunrise/sunset; without one it
      // falls back to the System behaviour.
      if (
        !location ||
        !Number.isFinite(location.lat) ||
        !Number.isFinite(location.lon) ||
        Math.abs(location.lat) > 90 ||
        Math.abs(location.lon) > 180
      ) {
        return osPrefersDark ? "night" : "day";
      }
      return isDaylight(now, location) ? "day" : "night";
    }
    default:
      // Defensive: an unknown value behaves like the default (System-ish via
      // osPrefersDark) so the UI still renders.
      return osPrefersDark ? "night" : "day";
  }
}
