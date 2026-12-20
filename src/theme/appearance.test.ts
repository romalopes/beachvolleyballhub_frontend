import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  APPEARANCE_ALLOWED_CHANGED_EVENT,
  APPEARANCE_ALLOWED_STORAGE_KEY,
  APPEARANCE_CHANGED_EVENT,
  APPEARANCE_STORAGE_KEY,
  DEFAULT_APPEARANCE_PREFERENCE,
  effectiveAppearancePreference,
  isAppearancePreference,
  normalizeAllowedAppearances,
  readCachedAllowedAppearances,
  readStoredPreference,
  resolveTheme,
  writeCachedAllowedAppearances,
  writeStoredPreference,
  type AppearancePreference,
} from "./appearance";
import type { GeoPoint } from "./sunTimes";

// Sydney (Coogee) — southern summer: daylight around local midday, night at
// local midnight.
const SYDNEY: GeoPoint = { lat: -33.9207, lon: 151.2552 };
// Local midday in Sydney on 2026-12-19 ≈ 01:00 UTC (AEDT = UTC+11).
const SYDNEY_MIDDAY = new Date("2026-12-19T01:00:00Z");
// Local midnight in Sydney on 2026-12-19 ≈ 13:00 UTC.
const SYDNEY_MIDNIGHT = new Date("2026-12-19T13:00:00Z");

describe("appearance preference parsing", () => {
  it("accepts only the four known preferences", () => {
    expect(isAppearancePreference("light")).toBe(true);
    expect(isAppearancePreference("dark")).toBe(true);
    expect(isAppearancePreference("system")).toBe(true);
    expect(isAppearancePreference("automatic")).toBe(true);
    expect(isAppearancePreference("dim")).toBe(false);
    expect(isAppearancePreference(null)).toBe(false);
    expect(isAppearancePreference("")).toBe(false);
  });
});

describe("resolveTheme — scenario matrix (Phase 4 §5)", () => {
  it("Light/Dark selected are fixed regardless of OS", () => {
    for (const osPrefersDark of [true, false]) {
      expect(resolveTheme({ preference: "light", osPrefersDark })).toBe("day");
      expect(resolveTheme({ preference: "dark", osPrefersDark })).toBe("night");
    }
  });

  it("System follows the OS preference (light and dark)", () => {
    expect(resolveTheme({ preference: "system", osPrefersDark: false })).toBe(
      "day",
    );
    expect(resolveTheme({ preference: "system", osPrefersDark: true })).toBe(
      "night",
    );
  });

  it("Automatic is Day after sunrise and Night before sunrise (southern summer)", () => {
    expect(
      resolveTheme({
        preference: "automatic",
        osPrefersDark: false,
        now: SYDNEY_MIDDAY,
        location: SYDNEY,
      }),
    ).toBe("day");
    expect(
      resolveTheme({
        preference: "automatic",
        osPrefersDark: false,
        now: SYDNEY_MIDNIGHT,
        location: SYDNEY,
      }),
    ).toBe("night");
  });

  it("Automatic data unavailable falls back to System (documented)", () => {
    expect(
      resolveTheme({
        preference: "automatic",
        osPrefersDark: true,
        now: SYDNEY_MIDDAY,
        location: null,
      }),
    ).toBe("night");
    expect(
      resolveTheme({
        preference: "automatic",
        osPrefersDark: false,
        now: SYDNEY_MIDNIGHT,
        location: null,
      }),
    ).toBe("day");
  });

  it("Automatic with an invalid location falls back to System", () => {
    expect(
      resolveTheme({
        preference: "automatic",
        osPrefersDark: false,
        location: { lat: 999, lon: 0 },
      }),
    ).toBe("day");
    expect(
      resolveTheme({
        preference: "automatic",
        osPrefersDark: true,
        location: { lat: NaN, lon: NaN },
      }),
    ).toBe("night");
  });

  it("Invalid stored value resolves safely (System behaviour)", () => {
    const bogus = "neon" as unknown as AppearancePreference;
    expect(resolveTheme({ preference: bogus, osPrefersDark: false })).toBe(
      "day",
    );
    expect(resolveTheme({ preference: bogus, osPrefersDark: true })).toBe(
      "night",
    );
  });

  it("Recalculates when the date changes (midday vs midnight produce different themes)", () => {
    const base = {
      preference: "automatic" as const,
      osPrefersDark: false,
      location: SYDNEY,
    };
    expect(resolveTheme({ ...base, now: SYDNEY_MIDDAY })).toBe("day");
    expect(resolveTheme({ ...base, now: SYDNEY_MIDNIGHT })).toBe("night");
  });

  it("Recalculates when the location changes (same instant, opposite side of the world)", () => {
    // Sydney at its local midnight is night.
    expect(
      resolveTheme({
        preference: "automatic",
        osPrefersDark: false,
        now: SYDNEY_MIDNIGHT,
        location: SYDNEY,
      }),
    ).toBe("night");
    // London at that same instant (13:00 UTC) is daytime.
    const london: GeoPoint = { lat: 51.5074, lon: -0.1278 };
    expect(
      resolveTheme({
        preference: "automatic",
        osPrefersDark: false,
        now: SYDNEY_MIDNIGHT,
        location: london,
      }),
    ).toBe("day");
  });
});

describe("appearance preference storage", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });
  afterEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it("defaults to Automatic when nothing is stored", () => {
    expect(DEFAULT_APPEARANCE_PREFERENCE).toBe("automatic");
    expect(readStoredPreference()).toBe("automatic");
  });

  it("persists and reads the raw preference (not the resolved theme)", () => {
    expect(writeStoredPreference("dark")).toBe(true);
    expect(window.localStorage.getItem(APPEARANCE_STORAGE_KEY)).toBe("dark");
    expect(readStoredPreference()).toBe("dark");
  });

  it("offline reload: a stored preference applies on the next read", () => {
    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, "light");
    // Simulate a fresh read after reload — no network involved.
    expect(readStoredPreference()).toBe("light");
  });

  it("malformed stored value falls back to the default", () => {
    window.localStorage.setItem(
      APPEARANCE_STORAGE_KEY,
      JSON.stringify({ oops: true }),
    );
    expect(readStoredPreference()).toBe("automatic");
  });

  it("storage access failure never throws and falls back to the default", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("storage blocked");
    });
    expect(readStoredPreference()).toBe("automatic");
  });

  it("write returns false when storage is blocked", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota exceeded");
    });
    expect(writeStoredPreference("dark")).toBe(false);
  });

  it("exposes a stable change event name", () => {
    expect(APPEARANCE_CHANGED_EVENT).toBe("bvb:appearance-preference-changed");
  });
});

describe("admin-allowed appearance preferences", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });
  afterEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it("normalizes arrays, comma strings and junk into a canonical subset", () => {
    expect(normalizeAllowedAppearances(["dark", "light"])).toEqual([
      "light",
      "dark",
    ]);
    expect(normalizeAllowedAppearances("system,light")).toEqual([
      "light",
      "system",
    ]);
    expect(normalizeAllowedAppearances(["light", "light"])).toEqual(["light"]);
    expect(normalizeAllowedAppearances(["neon"])).toEqual([
      "light",
      "dark",
      "system",
      "automatic",
    ]);
    expect(normalizeAllowedAppearances(null)).toEqual([
      "light",
      "dark",
      "system",
      "automatic",
    ]);
  });

  it("effective preference uses the stored value when allowed", () => {
    expect(effectiveAppearancePreference("dark", ["light", "dark"])).toBe(
      "dark",
    );
  });

  it("effective preference falls back to the first allowed when stored is disallowed", () => {
    expect(effectiveAppearancePreference("dark", ["light"])).toBe("light");
    expect(effectiveAppearancePreference("automatic", ["dark", "system"])).toBe(
      "dark",
    );
  });

  it("caches and reads the allowed list, falling back to all when invalid", () => {
    writeCachedAllowedAppearances(["light"]);
    expect(window.localStorage.getItem(APPEARANCE_ALLOWED_STORAGE_KEY)).toBe(
      JSON.stringify(["light"]),
    );
    expect(readCachedAllowedAppearances()).toEqual(["light"]);

    window.localStorage.setItem(APPEARANCE_ALLOWED_STORAGE_KEY, "not json");
    expect(readCachedAllowedAppearances()).toEqual([
      "light",
      "dark",
      "system",
      "automatic",
    ]);
  });

  it("exposes a stable allowed-changed event name", () => {
    expect(APPEARANCE_ALLOWED_CHANGED_EVENT).toBe(
      "bvb:appearance-allowed-changed",
    );
  });
});
