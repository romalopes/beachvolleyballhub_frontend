import { describe, expect, it } from "vitest";
import type { WeatherAdvisorPreference } from "../api";
import {
  DEFAULT_WEATHER_ADVISOR_PREFERENCE,
  WEATHER_WEIGHT_KEYS,
  rebalanceWeatherWeights,
} from "./weatherAdvisorPreferences";

/**
 * The preference object also carries `conditions` and
 * `wind_direction_preferences`, which weight rebalancing must preserve
 * untouched. These helpers read only the five weight keys so a rebalance is
 * compared on what it actually owns.
 */
function weightsOf(preference: WeatherAdvisorPreference) {
  return Object.fromEntries(
    WEATHER_WEIGHT_KEYS.map((key) => [key, preference[key]]),
  );
}

describe("rebalanceWeatherWeights", () => {
  it("redistributes proportionally with deterministic largest-remainder rounding", () => {
    const next = rebalanceWeatherWeights(
      DEFAULT_WEATHER_ADVISOR_PREFERENCE,
      "wind_weight",
      33,
    );

    expect(weightsOf(next)).toEqual({
      wind_weight: 33,
      temperature_weight: 22,
      rain_weight: 28,
      uv_weight: 6,
      humidity_weight: 11,
    });
    // The non-weight sections must survive a rebalance unchanged.
    expect(next.conditions).toEqual(DEFAULT_WEATHER_ADVISOR_PREFERENCE.conditions);
    expect(next.wind_direction_preferences).toEqual(
      DEFAULT_WEATHER_ADVISOR_PREFERENCE.wind_direction_preferences,
    );
  });

  it("supports zero and one hundred percent", () => {
    const allWind = rebalanceWeatherWeights(
      DEFAULT_WEATHER_ADVISOR_PREFERENCE,
      "wind_weight",
      100,
    );
    expect(weightsOf(allWind)).toEqual({
      wind_weight: 100,
      temperature_weight: 0,
      rain_weight: 0,
      uv_weight: 0,
      humidity_weight: 0,
    });

    expect(
      weightsOf(rebalanceWeatherWeights(allWind, "wind_weight", 20)),
    ).toEqual({
      wind_weight: 20,
      temperature_weight: 20,
      rain_weight: 20,
      uv_weight: 20,
      humidity_weight: 20,
    });
  });

  it("keeps every repeated edit within range and totaling one hundred", () => {
    let weights = DEFAULT_WEATHER_ADVISOR_PREFERENCE;
    for (const value of [0, 73, 17, 100, 46, 3]) {
      weights = rebalanceWeatherWeights(weights, "rain_weight", value);
      const weightValues = WEATHER_WEIGHT_KEYS.map((key) => weights[key]);
      expect(weightValues.reduce((sum, weight) => sum + weight, 0)).toBe(100);
      weightValues.forEach((weight) => {
        expect(weight).toBeGreaterThanOrEqual(0);
        expect(weight).toBeLessThanOrEqual(100);
        expect(Number.isInteger(weight)).toBe(true);
      });
    }
  });

  it("clamps malformed requested values", () => {
    expect(
      rebalanceWeatherWeights(DEFAULT_WEATHER_ADVISOR_PREFERENCE, "uv_weight", 140)
        .uv_weight,
    ).toBe(100);
    expect(
      rebalanceWeatherWeights(DEFAULT_WEATHER_ADVISOR_PREFERENCE, "uv_weight", -4)
        .uv_weight,
    ).toBe(0);
  });
});