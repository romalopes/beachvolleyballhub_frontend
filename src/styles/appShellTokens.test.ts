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

  it("never hard-codes charcoal as text colour (unreadable in Night)", () => {
    // Regression guard: text must go through --text-primary/--text-secondary,
    // which resolve to light values in Night. Raw --charcoal stays black.
    // Exception: the pwa-update-banner is a fixed dark surface in both themes
    // (its white primary button legitimately keeps dark text), so that region
    // is excised before the assertion.
    const start = css.indexOf("/* --primary was never defined");
    const end = css.indexOf("Subscriptions & billing", start);
    const withoutFixedDarkBanner =
      start === -1 || end === -1 ? css : css.slice(0, start) + css.slice(end);
    expect(withoutFixedDarkBanner).not.toMatch(/color:\s*var\(--charcoal\)/);
    expect(withoutFixedDarkBanner).not.toMatch(/color:\s*var\(--ink\)/);
  });

  it("never hard-codes white as a surface background (unreadable in Night)", () => {
    // Regression guard: light surfaces must use --bg-secondary/--bg-primary so
    // Night swaps them for raised navy. Literal `white` share graphics are the
    // documented exception and are not matched by this guard.
    expect(css).not.toMatch(/background(-color)?:\s*var\(--white\)/);
  });

  it("gives every hero variant a dark Night gradient with light text", () => {
    // Regression guard: heroes were light tinted gradients (light yellow /
    // light green) while the heading became near-white in Night — unreadable.
    // Every variant must define a dark Night gradient via html[data-theme].
    const heroSection = css.slice(css.indexOf("Night heroes"));
    for (const hue of ["amber", "blue", "purple", "teal", "slate", "green"]) {
      expect(heroSection).toMatch(
        new RegExp(`html\\[data-theme="night"\\][\\s\\S]*?--hero-gradient[\\s\\S]*?var\\(--${hue}-950\\)`),
      );
    }
    // The two standalone heroes are covered too.
    expect(heroSection).toMatch(/organisations-library-hero[\s\S]*?--teal-950/);
    expect(heroSection).toMatch(/analysis-library-hero[\s\S]*?--amber-950/);
  });

  it("re-pins Day tokens inside the fixed-white share cards", () => {
    // The exported WhatsApp card keeps white background + dark text in both
    // themes; its scope must override the Night token values.
    const shareCardScope = css.slice(
      css.indexOf('html[data-theme="night"] .weather-share-card'),
      css.indexOf("/* Light neutral panels become raised dark surfaces. */"),
    );
    expect(shareCardScope).toMatch(/--text-primary:\s*var\(--charcoal\)/);
    expect(shareCardScope).toMatch(/--bg-secondary:\s*var\(--white\)/);
    expect(shareCardScope).toMatch(/--accent:\s*var\(--amber-600\)/);
  });
});
