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
