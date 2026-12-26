import { useEffect, useState } from "react";

/**
 * True while the viewport matches the given media query (default: the app's
 * narrow breakpoint). Drives the timetable's day-view mode.
 *
 * Defensive on purpose: jsdom has no `matchMedia`, so tests that render the
 * page directly get the desktop ("week") view, and the hook simply reports
 * false instead of throwing. Mirrors the `typeof window.matchMedia ===
 * "function"` guards the codebase already uses in ThemeProvider/OfflineStatus.
 *
 * `setState` happens only in the media-query change callback (never in the
 * effect body), matching the repo's react-hooks lint rules.
 */
export function useIsNarrowViewport(query = "(max-width: 760px)"): boolean {
  const [narrow, setNarrow] = useState<boolean>(
    () =>
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia(query).matches,
  );

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mediaQueryList = window.matchMedia(query);
    const handleChange = (event: MediaQueryListEvent) => setNarrow(event.matches);
    mediaQueryList.addEventListener("change", handleChange);
    return () => mediaQueryList.removeEventListener("change", handleChange);
  }, [query]);

  return narrow;
}