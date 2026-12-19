import { createContext, useContext } from "react";
import type { AppearancePreference, ResolvedTheme } from "./appearance";

export interface ThemeContextValue {
  /** The raw stored preference (`light | dark | system | automatic`). */
  preference: AppearancePreference;
  /** The resolved theme currently applied to the document. */
  resolvedTheme: ResolvedTheme;
  /** Update and persist the raw preference. */
  setPreference: (preference: AppearancePreference) => void;
  /**
   * Whether Automatic is currently unable to resolve from a location and is
   * falling back to System — surfaced so the UI can explain the behaviour.
   */
  automaticFellBackToSystem: boolean;
}

/**
 * A safe default so components that call `useTheme()` render correctly even
 * when mounted outside a `ThemeProvider` (e.g. isolated component tests, or a
 * shell rendered before the provider attaches). The provider always overrides
 * this in the running app.
 */
const DEFAULT_THEME_CONTEXT: ThemeContextValue = {
  preference: "automatic",
  resolvedTheme: "day",
  setPreference: () => {},
  automaticFellBackToSystem: true,
};

export const ThemeContext = createContext<ThemeContextValue>(
  DEFAULT_THEME_CONTEXT,
);

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
