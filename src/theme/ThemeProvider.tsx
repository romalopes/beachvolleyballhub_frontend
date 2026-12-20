import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  APPEARANCE_ALLOWED_CHANGED_EVENT,
  APPEARANCE_CHANGED_EVENT,
  effectiveAppearancePreference,
  normalizeAllowedAppearances,
  readCachedAllowedAppearances,
  readStoredPreference,
  resolveTheme,
  writeCachedAllowedAppearances,
  writeStoredPreference,
  type AppearancePreference,
  type ResolvedTheme,
} from "./appearance";
import { ThemeContext, type ThemeContextValue } from "./ThemeContext";
import {
  APPEARANCE_LOCATION_CHANGED_EVENT,
  readAppearanceLocation,
} from "./appearanceLocation";
import { api } from "../api";
import type { GeoPoint } from "./sunTimes";

function getSystemPrefersDark(): boolean {
  try {
    return (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches
    );
  } catch {
    return false;
  }
}

function applyThemeToDocument(theme: ResolvedTheme) {
  const root = document.documentElement;
  // `data-theme="night"` activates the Night token overrides in index.css.
  // Day is the :root default, so in Day we remove the attribute.
  if (theme === "night") {
    root.setAttribute("data-theme", "night");
  } else {
    root.removeAttribute("data-theme");
  }
}

interface ThemeProviderProps {
  children: ReactNode;
  /**
   * Coordinates used by the Automatic preference. Supplied from the existing
   * location mechanism the app already resolves — the provider never asks for
   * geolocation permission itself. When null, Automatic falls back to System.
   */
  automaticLocation?: GeoPoint | null;
}

/**
 * Holds the appearance preference for the whole app and applies the resolved
 * `day | night` theme to `<html data-theme>`. All theme logic delegates to the
 * single `resolveTheme` function — nothing else computes a theme.
 */
export function ThemeProvider({ children, automaticLocation = null }: ThemeProviderProps) {
  const [preference, setPreferenceState] = useState<AppearancePreference>(() =>
    readStoredPreference(),
  );
  const [osPrefersDark, setOsPrefersDark] = useState<boolean>(getSystemPrefersDark);
  // Admin-controlled allowed preferences. Seeded from the local cache (for
  // offline startup) then refreshed from the public API.
  const [allowedPreferences, setAllowedPreferences] = useState<
    AppearancePreference[]
  >(() => readCachedAllowedAppearances());
  // Location used for Automatic: explicit prop wins; otherwise the shared
  // store that other features (e.g. Home) publish once they resolve one.
  const [storedLocation, setStoredLocation] = useState<GeoPoint | null>(() =>
    automaticLocation ? null : readAppearanceLocation(),
  );
  useEffect(() => {
    if (automaticLocation) return;
    const onChange = () => setStoredLocation(readAppearanceLocation());
    window.addEventListener(APPEARANCE_LOCATION_CHANGED_EVENT, onChange);
    return () =>
      window.removeEventListener(APPEARANCE_LOCATION_CHANGED_EVENT, onChange);
  }, [automaticLocation]);
  const effectiveLocation = automaticLocation ?? storedLocation;
  // A monotonically increasing tick that forces a re-resolve when time passes
  // (date change / app resume) without changing the preference.
  const [tick, setTick] = useState(0);
  const bump = useCallback(() => setTick((t) => t + 1), []);

  // React to OS/browser colour-scheme changes while in System (and as the
  // Automatic fallback) mode.
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => setOsPrefersDark(media.matches);
    // Older Safari exposes addListener instead of addEventListener.
    if (typeof media.addEventListener === "function") {
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    }
    media.addListener?.(onChange);
    return () => media.removeListener?.(onChange);
  }, []);

  // Fetch the admin-allowed preferences from the public API and cache them.
  // Any failure (offline, blocked) keeps the cached/default list, so the app
  // never blocks rendering.
  useEffect(() => {
    let cancelled = false;
    const load = () => {
      Promise.resolve()
        .then(() => api.appearanceOptions())
        .then((res) => {
          if (cancelled) return;
          const normalized = normalizeAllowedAppearances(res?.allowed);
          setAllowedPreferences(normalized);
          writeCachedAllowedAppearances(normalized);
        })
        .catch(() => {
          // Keep the cached or default allowed list.
        });
    };
    load();
    window.addEventListener(APPEARANCE_ALLOWED_CHANGED_EVENT, load);
    return () => {
      cancelled = true;
      window.removeEventListener(APPEARANCE_ALLOWED_CHANGED_EVENT, load);
    };
  }, []);

  // Recalculate when the local date changes (midnight rollover) and when the
  // application resumes. The provider listens to the existing app-resume
  // signals — `bvb-app-foreground` from Capacitor and `visibilitychange` on
  // web — so no new platform integration is introduced here.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "visible") bump();
    };
    const onOnline = () => bump();
    window.addEventListener("bvb-app-foreground", bump as EventListener);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);

    // A one-minute pulse catches the midnight rollover and keeps Automatic
    // accurate without a long-running timeout per theme switch.
    const interval = window.setInterval(bump, 60_000);

    return () => {
      window.removeEventListener("bvb-app-foreground", bump as EventListener);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
      window.clearInterval(interval);
    };
  }, [bump]);

  // React to preference changes written by another consumer/tab.
  useEffect(() => {
    const onChanged = () => setPreferenceState(readStoredPreference());
    window.addEventListener(APPEARANCE_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(APPEARANCE_CHANGED_EVENT, onChanged);
  }, []);

  // The preference in effect: the stored one when allowed, else the first
  // allowed preference (admin-controlled restriction).
  const effectivePreference = effectiveAppearancePreference(
    preference,
    allowedPreferences,
  );

  const automaticFellBackToSystem =
    effectivePreference === "automatic" && !effectiveLocation;

  const resolvedTheme = useMemo<ResolvedTheme>(
    () =>
      resolveTheme({
        preference: effectivePreference,
        osPrefersDark,
        now: new Date(),
        location:
          effectivePreference === "automatic" ? effectiveLocation : null,
      }),
    // `tick` is intentionally in the dependency list so time-driven changes
    // re-resolve even though it is not read directly here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [effectivePreference, osPrefersDark, effectiveLocation, tick],
  );

  // Apply to the document whenever the resolved theme changes.
  useEffect(() => {
    applyThemeToDocument(resolvedTheme);
  }, [resolvedTheme]);

  const setPreference = useCallback(
    (next: AppearancePreference) => {
      // Ignore preferences the admin has not allowed.
      if (!allowedPreferences.includes(next)) return;
      setPreferenceState(next);
      writeStoredPreference(next);
      // Notify other consumers/tabs (and our own listener) without relying on an
      // immediately re-read value.
      try {
        window.dispatchEvent(
          new CustomEvent(APPEARANCE_CHANGED_EVENT, { detail: next }),
        );
      } catch {
        // CustomEvent construction is always available in supported browsers;
        // a failure here is non-fatal.
      }
    },
    [allowedPreferences],
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      preference: effectivePreference,
      allowedPreferences,
      resolvedTheme,
      setPreference,
      automaticFellBackToSystem,
    }),
    [
      effectivePreference,
      allowedPreferences,
      resolvedTheme,
      setPreference,
      automaticFellBackToSystem,
    ],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
