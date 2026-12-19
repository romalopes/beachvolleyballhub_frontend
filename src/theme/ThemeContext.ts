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

export const ThemeContext = createContext<ThemeContextValue | undefined>(
  undefined,
);

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
