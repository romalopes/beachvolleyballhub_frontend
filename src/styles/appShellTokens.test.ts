import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Guards the shell + Home/weather shared CSS in `App.css` so theme-aware
 * surfaces do not regress back to Day-only primitives (`--white`, `--charcoal`,
 * `--amber-*`) that break in the Night theme.
 */
const css = readFileSync(resolve(process.cwd(), "src/App.css"), "utf8");

/** The CSS block body that follows a selector line containing `fragment`. */
function selectorBody(fragment: string): string {
  const idx = css.indexOf(fragment);
  if (idx === -1) throw new Error(`Could not find ${fragment} in App.css`);
  const open = css.indexOf("{", idx);
  const close = css.indexOf("}", open);
  return css.slice(open + 1, close);
}

describe("App.css — shell & Home/weather token usage", () => {
  it("shell sidebar active state uses accent tokens, not day-only amber", () => {
    const block = selectorBody(".sidebar-link.active");
    expect(block).toMatch(/--accent-soft/);
    expect(block).toMatch(/--accent\b/);
    expect(block).not.toMatch(/--amber-50/);
  });

  it("home agenda item uses a theme surface, not hardcoded white", () => {
    const block = selectorBody(".home-agenda-item");
    expect(block).toMatch(/--bg-secondary/);
    expect(block).not.toMatch(/var\(--white\)/);
  });

  it("home section icon/link use accent tokens", () => {
    expect(selectorBody(".home-section-card-icon")).toMatch(/--accent/);
    expect(selectorBody(".home-section-link")).toMatch(/--accent\b/);
  });

  it("places-to-play and nearby headers use accent + text-primary", () => {
    expect(selectorBody(".places-to-play-header")).toMatch(/--accent/);
    expect(selectorBody(".places-to-play-header h2")).toMatch(/--text-primary/);
    expect(selectorBody(".nearby-locations-header")).toMatch(/--accent/);
    expect(selectorBody(".nearby-locations-header h2")).toMatch(
      /--text-primary/,
    );
  });

  it("weather card text uses text-primary, not charcoal", () => {
    const block = selectorBody(".home-weather-card strong");
    expect(block).toMatch(/--text-primary/);
    expect(block).not.toMatch(/--charcoal/);
  });

  it("location + weather headings/labels use semantic text tokens", () => {
    expect(selectorBody(".home-location-header h2")).toMatch(/--text-primary/);
    expect(selectorBody(".home-location-search label")).toMatch(/--text-primary/);
    expect(selectorBody(".home-weather-header h3")).toMatch(/--text-primary/);
    expect(selectorBody(".weather-current-summary")).toMatch(/--text-primary/);
    expect(selectorBody(".weather-metrics dd")).toMatch(/--text-primary/);
    expect(selectorBody(".weather-hourly-card strong")).toMatch(/--text-primary/);
  });

  it("weather interactive/advisor accents use accent tokens", () => {
    expect(selectorBody(".home-weather-attribution a")).toMatch(/--accent/);
    expect(selectorBody(".weather-time-picker select:focus-visible")).toMatch(
      /--focus-ring/,
    );
    expect(selectorBody(".weather-advisor")).toMatch(/--accent/);
  });
});
