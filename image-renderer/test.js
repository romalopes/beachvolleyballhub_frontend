import test from "node:test";
import assert from "node:assert/strict";
import { generateHTML, escapeHtml } from "./index.js";

function baseSnapshot(overrides = {}) {
  return {
    location_name: "Bondi Beach",
    forecast_target_time: null,
    timezone: null,
    current: {},
    forecast: [
      {
        date: "2026-11-12",
        max_temp_c: 25,
        min_temp_c: 15,
        average_temp_c: 20,
        condition: "Sunny",
        icon_url: "https://example.com/icon.png",
        rain_chance_percent: 10,
        max_wind_kph: 12,
        max_wind_direction: "SE",
      },
    ],
    volleyball: {
      score: 84,
      label: "Excellent",
      advice: ["Use sunscreen"],
      warnings: [],
      safety_override: false,
      outside_comfort_range: false,
      comfort_range_violations: [],
    },
    public_url: "http://example.com/share/token",
    ...overrides,
  };
}

test("generateHTML returns an HTML string", () => {
  const html = generateHTML(baseSnapshot());
  assert.strictEqual(typeof html, "string");
  assert.ok(html.includes("<!DOCTYPE html>"));
  assert.ok(html.includes("BeachVolleyballHub"));
});

test("renders the advisor label and score", () => {
  const html = generateHTML(baseSnapshot());
  assert.ok(html.includes("Excellent"));
  assert.ok(html.includes("84/100 for beach volleyball"));
});

test("renders Challenging styling when outside the comfort range", () => {
  const html = generateHTML(
    baseSnapshot({
      volleyball: {
        score: 84,
        label: "Challenging",
        advice: [],
        warnings: [],
        safety_override: false,
        outside_comfort_range: true,
        comfort_range_violations: [
          {
            factor: "temperature",
            value: 42,
            unit: "°C",
            limit_type: "maximum",
            limit: 40,
            measurement: "air_temperature",
          },
        ],
      },
    }),
  );

  assert.ok(html.includes("weather-advisor--challenging"));
  assert.ok(html.includes("weather-share-card__advisor-label--challenging"));
  assert.ok(html.includes("Outside comfort range:"));
  assert.ok(html.includes("Temperature 42°C exceeds maximum of 40°C"));
});

test("renders multiple comfort range violations", () => {
  const html = generateHTML(
    baseSnapshot({
      volleyball: {
        score: 84,
        label: "Challenging",
        advice: [],
        warnings: [],
        safety_override: false,
        outside_comfort_range: true,
        comfort_range_violations: [
          {
            factor: "temperature",
            value: 42,
            unit: "°C",
            limit_type: "maximum",
            limit: 40,
            measurement: "air_temperature",
          },
          {
            factor: "wind",
            value: 25,
            unit: "km/h",
            limit_type: "maximum",
            limit: 20,
            measurement: undefined,
          },
        ],
      },
    }),
  );

  assert.ok(html.includes("Temperature 42°C exceeds maximum of 40°C"));
  assert.ok(html.includes("Wind 25km/h exceeds maximum of 20km/h"));
});

test("does not render a comfort range section for legacy snapshots", () => {
  const html = generateHTML(
    baseSnapshot({
      volleyball: {
        score: 84,
        label: "Excellent",
        advice: [],
        warnings: [],
        safety_override: false,
      },
    }),
  );

  assert.ok(!html.includes("Outside comfort range:"));
  assert.ok(!html.includes("exceeds"));
});

test("escapeHtml escapes dangerous markup", () => {
  assert.strictEqual(escapeHtml('<script>alert("x")</script>'), "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
  assert.strictEqual(escapeHtml("a & b"), "a &amp; b");
  assert.strictEqual(escapeHtml(null), "");
  assert.strictEqual(escapeHtml(undefined), "");
});

test("day theme renders without the night class", () => {
  const html = generateHTML(baseSnapshot());
  assert.ok(!html.includes('class="theme-night"'));
  assert.ok(html.includes("--sc-text-primary: #1e293b"));
});

test("night theme renders with the night class and dark palette", () => {
  const html = generateHTML(baseSnapshot(), "night");
  assert.ok(html.includes('class="theme-night"'));
  assert.ok(html.includes("--sc-text-primary: #f1f5f9"));
});

test("unknown theme falls back to day", () => {
  const html = generateHTML(baseSnapshot(), "banana");
  assert.ok(!html.includes('class="theme-night"'));
  assert.ok(html.includes("--sc-text-primary: #1e293b"));
});
