import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "./ThemeProvider";
import { useTheme } from "./ThemeContext";
import {
  APPEARANCE_ALLOWED_CHANGED_EVENT,
  APPEARANCE_ALLOWED_STORAGE_KEY,
  APPEARANCE_STORAGE_KEY,
} from "./appearance";
import { writeAppearanceLocation } from "./appearanceLocation";

vi.mock("../api", () => ({
  api: {
    appearanceOptions: vi.fn(),
  },
}));

import { api } from "../api";

const ALL = ["light", "dark", "system", "automatic"];

type Listener = (event: { matches: boolean }) => void;

/** Controllable matchMedia mock so tests can flip OS dark mode. */
function installMatchMedia(initialDark: boolean) {
  let dark = initialDark;
  const listeners = new Set<Listener>();
  const mql = {
    get matches() {
      return dark;
    },
    media: "(prefers-color-scheme: dark)",
    addEventListener: (_: string, cb: Listener) => listeners.add(cb),
    removeEventListener: (_: string, cb: Listener) => listeners.delete(cb),
    addListener: (cb: Listener) => listeners.add(cb),
    removeListener: (cb: Listener) => listeners.delete(cb),
  };
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockReturnValue(mql),
  );
  return {
    setDark(next: boolean) {
      dark = next;
      listeners.forEach((cb) => cb({ matches: dark }));
    },
  };
}

function Probe() {
  const { preference, resolvedTheme, setPreference, automaticFellBackToSystem } =
    useTheme();
  return (
    <div>
      <span data-testid="pref">{preference}</span>
      <span data-testid="theme">{resolvedTheme}</span>
      <span data-testid="fallback">{String(automaticFellBackToSystem)}</span>
      <button type="button" onClick={() => setPreference("light")}>
        set-light
      </button>
      <button type="button" onClick={() => setPreference("dark")}>
        set-dark
      </button>
      <button type="button" onClick={() => setPreference("system")}>
        set-system
      </button>
      <button type="button" onClick={() => setPreference("automatic")}>
        set-automatic
      </button>
    </div>
  );
}

function renderProvider(props: { automaticLocation?: { lat: number; lon: number } | null } = {}) {
  return render(
    <ThemeProvider automaticLocation={props.automaticLocation}>
      <Probe />
    </ThemeProvider>,
  );
}

describe("ThemeProvider", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute("data-theme");
    vi.mocked(api.appearanceOptions).mockResolvedValue({ allowed: ALL });
  });
  afterEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute("data-theme");
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("applies data-theme=night on <html> when resolved theme is night", () => {
    installMatchMedia(true);
    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, "dark");
    renderProvider();
    expect(screen.getByTestId("theme").textContent).toBe("night");
    expect(document.documentElement.getAttribute("data-theme")).toBe("night");
  });

  it("removes data-theme when resolved theme is day", () => {
    installMatchMedia(false);
    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, "light");
    renderProvider();
    expect(screen.getByTestId("theme").textContent).toBe("day");
    expect(document.documentElement.getAttribute("data-theme")).toBeNull();
  });

  it("System mode follows OS changes live", async () => {
    const media = installMatchMedia(false);
    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, "system");
    renderProvider();
    expect(screen.getByTestId("theme").textContent).toBe("day");
    act(() => media.setDark(true));
    expect(screen.getByTestId("theme").textContent).toBe("night");
    expect(document.documentElement.getAttribute("data-theme")).toBe("night");
  });

  it("changing preference persists the raw value and re-resolves", async () => {
    installMatchMedia(true);
    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, "system");
    renderProvider();
    // system + OS dark → night
    expect(screen.getByTestId("theme").textContent).toBe("night");
    await userEvent.click(screen.getByText("set-light"));
    expect(screen.getByTestId("pref").textContent).toBe("light");
    expect(screen.getByTestId("theme").textContent).toBe("day");
    expect(window.localStorage.getItem(APPEARANCE_STORAGE_KEY)).toBe("light");
  });

  it("Automatic with location uses sunrise/sunset (flags no fallback)", () => {
    installMatchMedia(false);
    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, "automatic");
    // Location is irrelevant to the theme at this instant except that providing
    // it means Automatic does NOT fall back to System.
    renderProvider({ automaticLocation: { lat: -33.9207, lon: 151.2552 } });
    expect(screen.getByTestId("fallback").textContent).toBe("false");
  });

  it("Automatic without any location falls back to System and flags it", () => {
    installMatchMedia(true);
    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, "automatic");
    renderProvider({ automaticLocation: null });
    expect(screen.getByTestId("fallback").textContent).toBe("true");
    // System fallback with OS dark → night
    expect(screen.getByTestId("theme").textContent).toBe("night");
  });

  it("reacts to a location published to the shared store", () => {
    installMatchMedia(false);
    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, "automatic");
    renderProvider();
    expect(screen.getByTestId("fallback").textContent).toBe("true");
    act(() => writeAppearanceLocation({ lat: -33.9207, lon: 151.2552 }));
    expect(screen.getByTestId("fallback").textContent).toBe("false");
  });

  it("restricts the theme to the admin-allowed preferences", async () => {
    installMatchMedia(false);
    vi.mocked(api.appearanceOptions).mockResolvedValue({ allowed: ["light"] });
    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, "dark");
    renderProvider();
    // Stored "dark" is not allowed → falls back to the first allowed ("light").
    await waitFor(() =>
      expect(screen.getByTestId("theme").textContent).toBe("day"),
    );
    expect(screen.getByTestId("pref").textContent).toBe("light");
  });

  it("ignores selecting a preference the admin has not allowed", async () => {
    installMatchMedia(false);
    vi.mocked(api.appearanceOptions).mockResolvedValue({ allowed: ["light"] });
    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, "dark");
    renderProvider();
    await waitFor(() =>
      expect(screen.getByTestId("pref").textContent).toBe("light"),
    );
    await userEvent.click(screen.getByText("set-dark"));
    expect(screen.getByTestId("pref").textContent).toBe("light");
  });

  it("caches the allowed list and refetches when the admin changes it", async () => {
    installMatchMedia(false);
    vi.mocked(api.appearanceOptions).mockResolvedValue({
      allowed: ["light", "dark"],
    });
    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, "dark");
    renderProvider();
    await waitFor(() =>
      expect(window.localStorage.getItem(APPEARANCE_ALLOWED_STORAGE_KEY)).toBe(
        JSON.stringify(["light", "dark"]),
      ),
    );
    expect(screen.getByTestId("theme").textContent).toBe("night");

    // Admin narrows the allowed set to light only → event → refetch → day.
    vi.mocked(api.appearanceOptions).mockResolvedValue({ allowed: ["light"] });
    act(() => {
      window.dispatchEvent(new CustomEvent(APPEARANCE_ALLOWED_CHANGED_EVENT));
    });
    await waitFor(() =>
      expect(screen.getByTestId("theme").textContent).toBe("day"),
    );
  });
});
