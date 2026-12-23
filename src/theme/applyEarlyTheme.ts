/**
 * Apply the resolved theme to `<html data-theme>` as early as possible, before
 * React mounts, to avoid a visible flash of the wrong theme on startup. Uses
 * only the stored preference + cached allowed list + OS preference because
 * location is not known this early; Automatic therefore resolves via the
 * System fallback here and is corrected by the ThemeProvider once React has
 * the location (if any).
 */
import {
  effectiveAppearancePreference,
  readCachedAllowedAppearances,
  readStoredPreference,
  resolveTheme,
} from "./appearance";

export function applyEarlyTheme(): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  let osPrefersDark: boolean;
  try {
    osPrefersDark =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
  } catch {
    osPrefersDark = false;
  }
  const preference = effectiveAppearancePreference(
    readStoredPreference(),
    readCachedAllowedAppearances(),
  );
  const theme = resolveTheme({ preference, osPrefersDark, location: null });
  if (theme === "night") {
    document.documentElement.setAttribute("data-theme", "night");
  } else {
    document.documentElement.removeAttribute("data-theme");
  }
}
