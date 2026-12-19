import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  APPEARANCE_CHANGED_EVENT,
  readStoredPreference,
  resolveTheme,
  writeStoredPreference,
  type AppearancePreference,
  type ResolvedTheme,
} from "./appearance";
import { ThemeContext, type ThemeContextValue } from "./ThemeContext";
import {
  APPEARANCE_LOCATION_CHANGED_EVENT,
  readAppearanceLocation,
} from "./appearanceLocation";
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

  const automaticFellBackToSystem =
    preference === "automatic" && !effectiveLocation;

  const resolvedTheme = useMemo<ResolvedTheme>(
    () =>
      resolveTheme({
        preference,
        osPrefersDark,
        now: new Date(),
        location: preference === "automatic" ? effectiveLocation : null,
      }),
    // `tick` is intentionally in the dependency list so time-driven changes
    // re-resolve even though it is not read directly here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [preference, osPrefersDark, effectiveLocation, tick],
  );

  // Apply to the document whenever the resolved theme changes.
  useEffect(() => {
    applyThemeToDocument(resolvedTheme);
  }, [resolvedTheme]);

  const setPreference = useCallback((next: AppearancePreference) => {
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
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      preference,
      resolvedTheme,
      setPreference,
      automaticFellBackToSystem,
    }),
    [preference, resolvedTheme, setPreference, automaticFellBackToSystem],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
