import type { WeatherComfortRangeViolation } from "../api";

const FACTOR_LABELS: Record<string, string> = {
  temperature: "Temperature",
  wind: "Wind",
  rain: "Rain",
  uv: "UV index",
  humidity: "Humidity",
};

const MEASUREMENT_LABELS: Record<string, string> = {
  feels_like: "feels like",
  air_temperature: "air temperature",
  rain_chance: "rain chance",
  precipitation_estimate: "precipitation estimate",
};

/** Human-readable label for a comfort range factor. */
export function comfortFactorName(factor: string): string {
  return FACTOR_LABELS[factor] ?? factor;
}

/** Human-readable label for how a value was resolved, or an empty string. */
export function comfortMeasurementLabel(measurement?: string): string {
  return measurement ? MEASUREMENT_LABELS[measurement] ?? measurement : "";
}

/** Render a single violation's measured value with its unit. */
export function formatViolationValue(v: WeatherComfortRangeViolation): string {
  return `${v.value}${v.unit}`;
}

/** Render a single violation's breached limit with its unit. */
export function formatViolationLimit(v: WeatherComfortRangeViolation): string {
  return `${v.limit}${v.unit}`;
}
