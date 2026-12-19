import { describe, expect, it } from "vitest";
import { getSunTimes, isDaylight, type GeoPoint } from "./sunTimes";

// Coogee Beach, Sydney — the app's documented fallback venue.
const SYDNEY: GeoPoint = { lat: -33.9207, lon: 151.2552 };
// Reykjavik — high latitude, exercises polar behaviour.
const REYKJAVIK: GeoPoint = { lat: 64.1466, lon: -21.9426 };

function utc(iso: string): Date {
  return new Date(iso);
}

describe("getSunTimes", () => {
  it("returns numeric sunrise/sunset UTC instants for a normal day in Sydney", () => {
    // 2026-12-19 — southern summer, sunrise ~18:40 UTC (05:40 local AEDT),
    // sunset ~09:03 UTC (20:03 local AEDT).
    const times = getSunTimes(utc("2026-12-19T00:00:00Z"), SYDNEY);
    expect(times.kind).toBe("normal");
    if (times.kind !== "normal") return;
    expect(Number.isFinite(times.sunrise.getTime())).toBe(true);
    expect(Number.isFinite(times.sunset.getTime())).toBe(true);
    // Sunrise precedes sunset.
    expect(times.sunrise.getTime()).toBeLessThan(times.sunset.getTime());
    // Roughly 14 hours of daylight in Sydney at summer solstice (±1h).
    const daylightHours =
      (times.sunset.getTime() - times.sunrise.getTime()) / 3_600_000;
    expect(daylightHours).toBeGreaterThan(13);
    expect(daylightHours).toBeLessThan(15);
  });

  it("reports polar-day at mid-summer in Reykjavik and polar-night at mid-winter", () => {
    // Reykjavik (64°N) is not inside the Arctic Circle, so it never reaches
    // true polar day/night; it should still return normal times with a very
    // short winter day amd a very long summer day.
    const summer = getSunTimes(utc("2026-06-21T00:00:00Z"), REYKJAVIK);
    const winter = getSunTimes(utc("2026-12-21T00:00:00Z"), REYKJAVIK);
    expect(summer.kind).toBe("normal");
    expect(winter.kind).toBe("normal");
    if (summer.kind === "normal" && winter.kind === "normal") {
      const summerHours =
        (summer.sunset.getTime() - summer.sunrise.getTime()) / 3_600_000;
      const winterHours =
        (winter.sunset.getTime() - winter.sunrise.getTime()) / 3_600_000;
      expect(summerHours).toBeGreaterThan(winterHours);
    }
  });

  it("reports polar-day and polar-night for a point truly inside the Arctic Circle", () => {
    const syss: GeoPoint = { lat: 78.2314, lon: 15.6305 }; // Longyearbyen
    expect(getSunTimes(utc("2026-06-21T00:00:00Z"), syss).kind).toBe(
      "polar-day",
    );
    expect(getSunTimes(utc("2026-12-21T00:00:00Z"), syss).kind).toBe(
      "polar-night",
    );
  });
});

describe("isDaylight", () => {
  it("is daylight at local midday and night at local midnight in Sydney (Dec)", () => {
    // Local midday in Sydney on 2026-12-19 is ~01:00 UTC (AEDT = UTC+11).
    expect(isDaylight(utc("2026-12-19T01:00:00Z"), SYDNEY)).toBe(true);
    // Local midnight is ~13:00 UTC.
    expect(isDaylight(utc("2026-12-19T13:00:00Z"), SYDNEY)).toBe(false);
  });

  it("treats polar day as daylight and polar night as night regardless of time", () => {
    const syss: GeoPoint = { lat: 78.2314, lon: 15.6305 };
    expect(isDaylight(utc("2026-06-21T23:00:00Z"), syss)).toBe(true);
    expect(isDaylight(utc("2026-12-21T12:00:00Z"), syss)).toBe(false);
  });
});
