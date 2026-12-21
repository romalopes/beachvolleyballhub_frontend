import { expect, test } from "@playwright/test";
import { buyTestAccessToken, overflowingElements, startApp } from "./helpers";

/**
 * Phase 13 — responsive verification.
 *
 * CSS cannot answer "does this overflow at 375px"; only a layout engine can.
 * These widths come from the project's own breakpoints (--breakpoint-sm 640,
 * -md 768, -lg 1024, -xl 1280) plus the two device extremes the plan calls
 * for, and the shell breakpoint at 900px where the sidebar becomes a drawer.
 */

const WIDTHS: Array<[string, number]> = [
  ["mobile-375", 375],
  ["mobile-large-430", 430],
  ["tablet-portrait-768", 768],
  ["tablet-landscape-1024", 1024],
  ["desktop-1280", 1280],
  ["wide-1920", 1920],
];

const ROUTES = ["/", "/login", "/skills", "/drills"];

/**
 * Overflow measured before this harness existed, and deliberately not fixed as
 * part of the migration — Phase 13 asks for pre-existing issues to be reported
 * with reproduction steps rather than silently absorbed. Each entry names the
 * component and why it is still open, so a *new* offender fails loudly while
 * these stay visible as a backlog instead of being papered over.
 */
const KNOWN_OVERFLOW: Array<[RegExp, string]> = [
  // Fixed-dark weather panel: `.weather-now` wants minmax(180px, 1fr) and
  // `.weather-day-strip` 3x minmax(68px, 1fr); both exceed the column they are
  // given at constrained widths, and `.weather-box` then clips them. Retuning
  // means changing a panel that stays dark in both themes.
  [/weather/, "fixed-dark weather panel min track sizes"],
  // 304px of content in a 291px track on /drills. Pre-existing.
  [/drill-stats/, "13px over its track on /drills"],
];

for (const [name, width] of WIDTHS) {
  for (const path of ROUTES) {
    test(`${name}: ${path} has no unintended overflow`, async ({
      page,
      baseURL,
    }) => {
      const token = await buyTestAccessToken(baseURL!);
      await page.setViewportSize({ width, height: 900 });
      await startApp(page, { theme: "day", token, path });

      // Allow the page to settle past route-level fadeIn and data loading.
      await page.waitForLoadState("networkidle").catch(() => {});

      const offenders = await overflowingElements(page);
      const unknown = offenders.filter(
        (o) => !KNOWN_OVERFLOW.some(([re]) => re.test(o.selector)),
      );

      expect(
        unknown,
        `${path} @ ${name} overflowed: ${JSON.stringify(unknown)}`,
      ).toEqual([]);
    });
  }
}

test.describe("reduced motion", () => {
  test("collapses animation when the OS asks for less motion", async ({
    page,
    baseURL,
  }) => {
    const token = await buyTestAccessToken(baseURL!);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await startApp(page, { theme: "day", token, path: "/" });

    // The baseline caps every animation at 0.01ms; read one back to prove the
    // media query is actually reaching the element rather than merely existing.
    const duration = await page.evaluate(() => {
      const el = document.querySelector(".page");
      if (!el) return null;
      return getComputedStyle(el).animationDuration;
    });

    expect(duration, ".page should be rendered").not.toBeNull();
    expect(parseFloat(duration!)).toBeLessThanOrEqual(0.01);
  });
});

test.describe("keyboard focus", () => {
  test("focus is visible on the login form", async ({ page, baseURL }) => {
    const token = await buyTestAccessToken(baseURL!);
    await startApp(page, { theme: "night", token, path: "/login" });

    const field = page.locator('input:not([type="hidden"])').first();
    // The auth screens can redirect once their boot check settles; wait for the
    // field to be stable before focusing, or the evaluate lands on a context
    // that navigation has already torn down.
    await expect(field).toBeVisible();
    await page.waitForLoadState("domcontentloaded");
    await field.focus();

    const ring = await field.evaluate((el) => {
      const s = getComputedStyle(el);
      return {
        outlineStyle: s.outlineStyle,
        outlineWidth: s.outlineWidth,
        boxShadow: s.boxShadow,
      };
    });

    const hasIndicator =
      (ring.outlineStyle !== "none" && parseFloat(ring.outlineWidth) > 0) ||
      (ring.boxShadow !== "none" && ring.boxShadow !== "");
    expect(hasIndicator, JSON.stringify(ring)).toBe(true);
  });
});