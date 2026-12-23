/**
 * A tiny, side-effect-free handoff for the coordinates the app has *already*
 * resolved for other features (e.g. Home's existing browser/IP location
 * detection). The Automatic appearance preference may read these coordinates
 * to compute sunrise/sunset — but the theming code never initiates a
 * geolocation request of its own.
 *
 * Persisted in localStorage so Automatic keeps working on an offline reload
 * once a location has been resolved at least once.
 */
import type { GeoPoint } from "./sunTimes";

export const APPEARANCE_LOCATION_KEY = "bvb.appearance.location";

/** Event dispatched when the shared location coordinates change. */
export const APPEARANCE_LOCATION_CHANGED_EVENT = "bvb:appearance-location-changed";

function isValidPoint(point: GeoPoint): boolean {
  return (
    Number.isFinite(point.lat) &&
    Number.isFinite(point.lon) &&
    Math.abs(point.lat) <= 90 &&
    Math.abs(point.lon) <= 180
  );
}

export function readAppearanceLocation(): GeoPoint | null {
  try {
    const raw = window.localStorage.getItem(APPEARANCE_LOCATION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GeoPoint>;
    if (
      typeof parsed.lat === "number" &&
      typeof parsed.lon === "number" &&
      isValidPoint({ lat: parsed.lat, lon: parsed.lon })
    ) {
      return { lat: parsed.lat, lon: parsed.lon };
    }
    return null;
  } catch {
    return null;
  }
}

export function writeAppearanceLocation(point: GeoPoint | null): void {
  try {
    if (!point || !isValidPoint(point)) {
      window.localStorage.removeItem(APPEARANCE_LOCATION_KEY);
    } else {
      window.localStorage.setItem(
        APPEARANCE_LOCATION_KEY,
        JSON.stringify({ lat: point.lat, lon: point.lon }),
      );
    }
    window.dispatchEvent(new CustomEvent(APPEARANCE_LOCATION_CHANGED_EVENT));
  } catch {
    // Storing a convenience location is never a requirement.
  }
}
