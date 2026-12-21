import { expect, test } from "@playwright/test";
import {
  buyTestAccessToken,
  resolvedTheme,
  startApp,
} from "./helpers";

/**
 * Phase 15 smoke journeys.
 *
 * Scope note: these cover the surface reachable **without a user account**.
 * Signing in needs real credentials that must not live in the repo, so
 * authenticated journeys (assessments, admin, billing) are listed in
 * `docs/ui-migration/15-regression.md` as manual steps instead of being
 * silently skipped here.
 */

const THEMES = ["day", "night"] as const;

test.describe("app shell", () => {
  test("boots and applies the requested theme", async ({ page, baseURL }) => {
    const token = await buyTestAccessToken(baseURL!);

    // The contract is asymmetric on purpose, and the unit suite pins it
    // ("removes data-theme when resolved theme is day"): Day IS the `:root`
    // default, so only Night sets the attribute. Asserting "day" here would be
    // asserting a bug.
    const expected: Record<(typeof THEMES)[number], string | null> = {
      day: null,
      night: "night",
    };

    for (const theme of THEMES) {
      await startApp(page, { theme, token });
      // Wait for the provider to settle. Reading the attribute immediately
      // after `goto` races React's effect that applies it: the day case then
      // passes vacuously (attribute absent either way) and the night case fails
      // intermittently, which is exactly how it behaved when this ran after
      // other tests rather than alone.
      await expect
        .poll(() => resolvedTheme(page), { timeout: 10_000 })
        .toBe(expected[theme]);
    }
  });

  test("exposes the appearance control", async ({ page, baseURL }) => {
    const token = await buyTestAccessToken(baseURL!);
    await startApp(page, { theme: "day", token });

    // `AppearanceToggle` is a radiogroup of radio buttons, not a single button.
    const group = page.getByRole("radiogroup", { name: /appearance/i });
    await expect(group).toBeVisible();
    await expect(group.getByRole("radio")).not.toHaveCount(0);
  });
});

test.describe("auth screens", () => {
  // Public routes, so they need no account — and they are the Phase 12 auth
  // surfaces, exercised in both themes.
  const ROUTES: Array<[string, RegExp]> = [
    // Matched against the actual headings in each page, not a guess.
    ["/login", /sign in/i],
    ["/signup", /sign ?up|create/i],
    ["/forgot-password", /password/i],
  ];

  for (const [path, heading] of ROUTES) {
    for (const theme of THEMES) {
      test(`${path} renders in ${theme}`, async ({ page, baseURL }) => {
        const token = await buyTestAccessToken(baseURL!);
        await startApp(page, { theme, token, path });

        await expect(
          page.getByRole("heading", { name: heading }).first(),
        ).toBeVisible();
      });
    }
  }
});

test.describe("private test-access gate", () => {
  test("shows the password form when the gate is enabled and no token is held", async ({
    page,
    baseURL,
  }) => {
    // Deliberately no token: the gate must interrupt.
    if (!process.env.E2E_TEST_ACCESS_PASSWORD) test.skip();

    await page.goto("/");
    await page.evaluate(() => window.sessionStorage.clear());
    await page.goto("/");

    // The gate engages two ways: `fetchAPI` hard-redirects to
    // `/test-access?expired=1` on the 401, and the provider separately renders
    // the gate in place. Waiting on either means this test is not racing the
    // redirect — an earlier version polled for the heading alone and caught the
    // app shell mid-navigation instead.
    await Promise.race([
      page.waitForURL(/\/test-access/, { timeout: 15_000 }),
      page.waitForSelector(".test-access-page", { timeout: 15_000 }),
    ]);

    await expect(
      page.getByRole("heading", { name: /test access/i }),
    ).toBeVisible();
    // And the app shell must NOT be present — the gate replaces it.
    await expect(page.locator(".sidebar")).toHaveCount(0);
  });

  test("hides Exit Test Mode when no gate session exists", async ({
    page,
    baseURL,
  }) => {
    // Regression guard for the ungated control: with the gate off (or simply
    // no stored token) the sidebar must not offer an exit that clears nothing.
    const token = await buyTestAccessToken(baseURL!);
    await startApp(page, { theme: "day", token: null });

    await expect(
      page.getByRole("button", { name: /exit test mode/i }),
    ).toHaveCount(0);
    expect(token).not.toBeNull(); // sanity: the gate really is enabled
  });
});