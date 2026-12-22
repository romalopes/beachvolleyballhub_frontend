import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { WeatherShareCard } from "./WeatherShareCard";

/**
 * `WeatherShareCard` had no test file, which is how a card created for current
 * conditions came to print the literal words "Current conditions" where the
 * weather advisor on the page shows an actual moment.
 */

function snapshot(overrides: Record<string, unknown> = {}) {
  return {
    location_name: "Coogee Beach",
    forecast_target_time: null,
    timezone: "Australia/Sydney",
    created_at: null,
    current: {
      temperature_c: 24,
      feels_like_c: 26,
      condition: "Sunny",
      icon_url: null,
      wind_kph: 12,
      wind_gust_kph: 18,
      wind_direction: "NE",
      humidity_percent: 55,
      uv_index: 7,
      precipitation_mm: 0,
      rain_chance_percent: 10,
    },
    forecast: [],
    volleyball: {
      score: 78,
      label: "Good",
      advice: [],
      warnings: [],
      safety_override: false,
      outside_comfort_range: false,
      comfort_range_violations: [],
    },
    public_url: "https://beachvolleyballhub.app/weather/abc",
    ...overrides,
  } as Parameters<typeof WeatherShareCard>[0]["snapshot"];
}

describe("WeatherShareCard", () => {
  it("shows the forecast moment when the share targets a time", () => {
    render(
      <WeatherShareCard
        snapshot={snapshot({ forecast_target_time: "2026-10-27T04:00:00Z" })}
      />,
    );

    // formatForecastMoment: "Tue, 27 Oct · 3:00 PM" in the snapshot timezone.
    expect(screen.getAllByText(/Oct 27|27 Oct/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Current conditions/i)).not.toBeInTheDocument();
  });

  it("shows an actual moment instead of 'Current conditions' when targeting now", () => {
    // The reported bug: no forecast_target_time -> the heading read
    // "Current conditions". With created_at available it must state the moment.
    render(
      <WeatherShareCard
        snapshot={snapshot({ created_at: "2026-10-27T04:00:00Z" })}
      />,
    );

    expect(screen.queryByText(/Current conditions/i)).not.toBeInTheDocument();
    expect(screen.getAllByText(/Oct 27|27 Oct/).length).toBeGreaterThan(0);
  });
});