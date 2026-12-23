import { Page, request } from "@playwright/test";

/**
 * Shared helpers for the e2e suite.
 *
 * Nothing here asserts product behaviour — it only gets a browser past the
 * private test-access gate and sets a theme, so the specs stay readable.
 */

/** Mirrors `TEST_ACCESS_TOKEN_KEY` in src/api.ts (sessionStorage). */
export const TEST_ACCESS_TOKEN_KEY = "bvb_test_access_token";
/** Mirrors `APPEARANCE_STORAGE_KEY` in src/theme/appearance.ts. */
export const APPEARANCE_STORAGE_KEY = "bvb.appearance.preference";

/**
 * Buys a test-access token from the API and returns it, or null when the
 * server-side gate is disabled (TEST_ACCESS_PASSWORD unset).
 *
 * The password is read from the environment rather than written into the
 * suite, so the tests keep working when it is rotated.
 *
 * Cached at module scope. Workers are single-process here, and buying a token
 * per test both wastes round trips and — more importantly — made the suite
 * intermittently fail when a later request came back empty, which then looked
 * like a product failure in whatever test happened to be running.
 */
let cachedToken: string | null | undefined;

export async function buyTestAccessToken(
  baseURL: string,
): Promise<string | null> {
  if (cachedToken !== undefined) return cachedToken;

  const password = process.env.E2E_TEST_ACCESS_PASSWORD;
  if (!password) {
    cachedToken = null;
    return cachedToken;
  }

  const api = await request.newContext({ baseURL });
  try {
    const res = await api.post("/api/v1/test_access", {
      data: { password },
      headers: { "Content-Type": "application/json" },
    });
    if (!res.ok()) {
      // Do not cache a failure — a transient empty response should not poison
      // every subsequent test.
      return null;
    }
    const body = (await res.json()) as { token?: string };
    cachedToken = body.token ?? null;
    return cachedToken;
  } finally {
    await api.dispose();
  }
}

/**
 * Puts the browser in a given theme and installs the token, then reloads so
 * the app boots with both already in place (the boot probe reads them on
 * mount, so setting them after navigation is too late).
 */
export async function startApp(
  page: Page,
  options: { theme?: "day" | "night"; token?: string | null; path?: string } = {},
) {
  const { theme = "day", token = null, path = "/" } = options;

  // Seed storage from a neutral, offline page first.
  //
  // Previously this did `goto(path)`, then set storage, then reloaded. That
  // meant the FIRST app boot ran without the token, so its API calls hit the
  // gate, `fetchAPI` fired `location.assign("/test-access?expired=1")`, and on
  // routes that fetch on mount (e.g. /login) the page bounced through the gate
  // and back — which is what made those responsive tests hang for 45s.
  await page.goto("about:blank");
  // `about:blank` has no origin, so storage is unreachable; navigate to a
  // same-origin document that does not run the SPA.
  await page.goto("/favicon.svg").catch(() => {});
  await page.evaluate(
    ([tokenKey, appearanceKey, value, testToken]) => {
      window.localStorage.setItem(appearanceKey, value);
      if (testToken) window.sessionStorage.setItem(tokenKey, testToken);
    },
    [TEST_ACCESS_TOKEN_KEY, APPEARANCE_STORAGE_KEY, theme === "night" ? "dark" : "light", token] as const,
  );
  await page.goto(path);
}

/** Reads the resolved theme the app actually applied to <html>. */
export async function resolvedTheme(page: Page): Promise<string | null> {
  return page.evaluate(() =>
    document.documentElement.getAttribute("data-theme"),
  );
}

/**
 * Horizontal overflow detector. Returns elements whose right edge escapes the
 * viewport — the single most common responsive defect, and one CSS alone
 * cannot answer.
 *
 * Sub-pixel and near-miss differences are ignored: an icon 2px wider than its
 * button is sub-pixel rounding in the glyph box, not a layout defect, and
 * reporting it drowns the real findings. 8px is comfortably below anything a
 * person would read as "cut off".
 */
const TOLERANCE_PX = 8;

export async function overflowingElements(
  page: Page,
): Promise<Array<{ selector: string; scrollWidth: number; clientWidth: number }>> {
  return page.evaluate((tolerance) => {
    const viewport = document.documentElement.clientWidth;
    const out: Array<{
      selector: string;
      scrollWidth: number;
      clientWidth: number;
    }> = [];

    const label = (el: Element): string => {
      const describe = (node: Element): string => {
        const id = node.id ? `#${node.id}` : "";
        const cls =
          typeof node.className === "string" && node.className.trim()
            ? "." + node.className.trim().split(/\s+/).slice(0, 2).join(".")
            : "";
        return `${node.tagName.toLowerCase()}${id}${cls}`;
      };
      // Bare <div>/<dt>/<span> inside a panel say nothing on their own, and an
      // allowlist keyed on class names could never match them. Walk up to the
      // nearest classed ancestor so a finding names the component it belongs to.
      let node: Element = el;
      while (node && node !== document.body) {
        if (typeof node.className === "string" && node.className.trim()) {
          const own = describe(node);
          // Keep the offending element itself for precision, plus its context.
          return own === node.tagName.toLowerCase()
            ? `${own} in ${describe(node)}`
            : own;
        }
        node = node.parentElement;
      }
      return describe(el);
    };

    // A document-level scrollbar is normal; only flag elements that are wider
    // than their own box, or that sit outside the viewport.
    for (const el of Array.from(document.querySelectorAll<HTMLElement>("body *"))) {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      const style = getComputedStyle(el);
      if (style.visibility === "hidden" || style.display === "none") continue;

      const escapes = rect.right > viewport + 1 && rect.left >= 0;
      const clipped =
        el.scrollWidth > el.clientWidth + tolerance &&
        style.overflowX === "visible";

      if (escapes || clipped) {
        out.push({
          selector: label(el),
          scrollWidth: el.scrollWidth,
          clientWidth: el.clientWidth,
        });
      }
    }
    return out.slice(0, 12);
  }, TOLERANCE_PX);
}