import { defineConfig, devices } from "@playwright/test";

/**
 * Phase 15 visual/regression harness (and the browser backing Phase 13's
 * responsive and overflow criteria — CSS cannot answer those questions).
 *
 * The suite drives the real Vite dev server, which proxies `/api` to the Rails
 * API on 127.0.0.1:3001. Both must already be running:
 *
 *   npm run dev          # SPA on :5174
 *   (Rails on :3001)     # started separately, as usual
 *
 * The test-access gate is configured with TEST_ACCESS_PASSWORD in the API's
 * .env.development; `helpers.ts` buys a token once per worker rather than
 * hard-coding the password in assertions.
 */
const PORT = Number(process.env.E2E_PORT ?? 5174);
const BASE_URL = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  // Screenshots are the point of the suite, so keep runs serial enough that
  // artefacts are attributable.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: [["list"]],
  timeout: 45_000,
  expect: { timeout: 10_000 },

  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },

  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],

  webServer: {
    command: `npm run dev -- --port ${PORT} --strictPort`,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});