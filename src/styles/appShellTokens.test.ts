import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Guards the shell + Home/weather shared CSS in `App.css` so theme-aware
 * surfaces do not regress back to Day-only primitives (`--white`, `--charcoal`,
 * `--amber-*`) that break in the Night theme.
 */
const css = readFileSync(resolve(process.cwd(), "src/App.css"), "utf8");
const tokens = readFileSync(resolve(process.cwd(), "src/index.css"), "utf8");
const testAccessCss = readFileSync(
  resolve(process.cwd(), "src/pages/TestAccess.css"),
  "utf8",
);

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
    // `(?<![-\w])` so this only matches the `color` property and not
    // `border-color`/`outline-color`, which are not text colours.
    expect(withoutFixedDarkBanner).not.toMatch(
      /(?<![-\w])color:\s*var\(--charcoal\)/,
    );
    expect(withoutFixedDarkBanner).not.toMatch(
      /(?<![-\w])color:\s*var\(--ink\)/,
    );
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

  it("gives the share cards theme-aware surfaces (no fixed-white scope)", () => {
    // The share cards follow the active theme now: their surfaces use
    // --bg-secondary, so Night swaps white for raised navy automatically.
    // Regression guard: no Night scope may re-pin Day values inside them
    // (that used to force the cards white in Night).
    expect(css).not.toMatch(
      /html\[data-theme="night"\][^{]*\.weather-share-card\s*[^{]*\{[^}]*--bg-secondary/,
    );
    const cardRule = css.slice(
      css.indexOf(".weather-share-card {"),
      css.indexOf(".weather-share-card__header"),
    );
    expect(cardRule).toMatch(/background:\s*var\(--bg-secondary\)/);
    const dialogCardRule = css.slice(
      css.indexOf(".weather-share-dialog__card {"),
      css.indexOf(".weather-share-dialog__card-header"),
    );
    expect(dialogCardRule).toMatch(/background:\s*var\(--bg-secondary\)/);
  });

  it("uses semantic surfaces (not light primitives) for the public profile header", () => {
    // Regression guard: the header kept a light sand panel via a fallback
    // syntax var(--sand-50, #fafaf9) that the primitive sweeps did not match,
    // leaving white text on a light panel in Night ("white + gray" report).
    const headerBlock = css.slice(
      css.indexOf(".public-profile-header {"),
      css.indexOf(".public-profile-cover"),
    );
    expect(headerBlock).toMatch(/background:\s*var\(--bg-primary\)/);
    expect(headerBlock).not.toMatch(/var\(--sand-/);
    // Avatar placeholder icon and the experience line must follow text tokens.
    const avatarBlock = css.slice(
      css.indexOf(".public-profile-avatar {"),
      css.indexOf(".public-profile-header__identity"),
    );
    expect(avatarBlock).toMatch(/color:\s*var\(--text-secondary\)/);
    // Avatar chip must use a semantic neutral surface, not a light sand tone.
    expect(avatarBlock).toMatch(/background:\s*var\(--bg-tertiary\)/);
    expect(avatarBlock).not.toMatch(/var\(--sand-/);
  });

  it("keeps the PWA banner button dark-on-white in both themes", () => {
    // Regression guard: the sweep must not retoken the banner's white button
    // label — it is a fixed dark surface, so the label stays charcoal.
    const bannerBlock = css.slice(
      css.indexOf(".pwa-update-banner__btn--primary"),
      css.indexOf(".pwa-update-banner__btn--primary:hover"),
    );
    expect(bannerBlock).toMatch(/color:\s*var\(--charcoal\)/);
    expect(bannerBlock).not.toMatch(/--text-primary/);
  });

  it("never references an undefined custom property", () => {
    // Regression guard: fallback syntax var(--x, fallback) and undefined
    // legacy names (--bg-subtle, --error-600, --option-bg, --danger, ...)
    // previously hid light surfaces and state colours from both the token
    // sweeps and the browser (declarations silently dropped).
    const defined = new Set(
      Array.from(tokens.matchAll(/(--[a-z0-9-]+)\s*:/g)).map((m) => m[1]),
    );
    // Locally scoped custom properties defined inside App.css itself.
    const local = new Set(
      Array.from(css.matchAll(/^\s*(--[a-z0-9-]+)\s*:/gm)).map((m) => m[1]),
    );
    // Strip comments first: a `var(--x)` written inside an explanatory comment
    // is not a live reference and must not count as one.
    const code = css.replace(/\/\*[\s\S]*?\*\//g, "");
    const referenced = Array.from(
      code.matchAll(/var\((--[a-z0-9-]+)[,)]/g),
    ).map((m) => m[1]);
    const undefinedRefs = [
      ...new Set(referenced.filter((t) => !defined.has(t) && !local.has(t))),
    ];
    // No whitelist. An undefined custom property is not a cosmetic nit: the
    // whole declaration is invalid, so the browser silently drops it — that is
    // how `.form-group input:focus` lost its focus halo entirely (WCAG 2.4.7).
    // It was previously parked here as "documented pre-existing".
    expect(undefinedRefs).toEqual([]);
  });

  it("keeps the unified tab strip free of primitive and per-page colours", () => {
    // Regression guard: the two tab strips (public-profile page + editor)
    // share one visual language; neither may regress to light primitives
    // (sand-200 line) or page-specific hues (amber-500/blue-500 indicators).
    const sharedStart = css.indexOf("Unified section tab strip");
    const sharedEnd = css.indexOf(".profile-lightbox button:focus-visible");
    const shared = css.slice(sharedStart, sharedEnd);
    expect(shared).not.toMatch(/var\(--(sand|blue|amber)-/);
    for (const token of ["--border-light", "--accent", "--focus-ring"]) {
      expect(shared).toContain(`var(${token})`);
    }
  });
  it("styles the locations view switcher with the shared tab language", () => {
    // Regression guard (locations menu): the `.admin-toolbar` tablist had no
    // CSS definition, so the location view tabs rendered as plain unstyled
    // buttons with the teal `admin-btn-add` chip masquerading as the active
    // state. It must use the same accent-underline strip language, scoped to
    // the role="tablist" toolbar (the second toolbar is the search bar).
    const toolbarStart = css.indexOf('.admin-toolbar[role="tablist"]');
    const toolbarEnd = css.indexOf(
      ".admin-btn-add {",
      css.indexOf(".admin-btn:focus-visible", toolbarStart),
    );
    const strip = css.slice(toolbarStart, toolbarEnd);
    expect(strip).toMatch(/border-bottom:\s*2px solid var\(--border-light\)/);
    expect(strip).toMatch(/border-bottom-color:\s*var\(--accent\)/);
    expect(strip).toMatch(/outline:\s*2px solid var\(--focus-ring\)/);
    expect(strip).toMatch(/color:\s*var\(--text-secondary\)/);
    // The active tab must not fall back to the teal chip.
    expect(strip).not.toMatch(/var\(--teal-/);
  });

  it("keeps the assessment score grid theme-safe and non-colour-dependent", () => {
    // Regression guard (Phase 11): the score grid is the high-risk data-entry
    // surface. The focus halo used the light --amber-100 primitive (flared on
    // the navy Night surface) and the invalid state was colour-only.
    const focus = selectorBody(".score-cell-input:focus");
    expect(focus).toMatch(/border-color:\s*var\(--focus-ring\)/);
    expect(focus).not.toMatch(/var\(--amber-/);

    // Invalid needs a shape cue that survives monochrome, on top of colour.
    const invalid = selectorBody(".score-cell-input.invalid");
    expect(invalid).toMatch(/border-style:\s*dashed/);
    expect(invalid).not.toMatch(/var\(--(slate|sand)-/);

    // The grid must stay readable: semantic surfaces, sticky header, and
    // intentional horizontal scrolling rather than shrunken text.
    const wrapper = selectorBody(".session-score-table-wrapper");
    expect(wrapper).toMatch(/overflow-x:\s*auto/);
    const th = selectorBody(".session-score-table th");
    expect(th).toMatch(/position:\s*sticky/);
    expect(th).toMatch(/background:\s*var\(--bg-tertiary\)/);
    // `selectorBody` would find the `-wrapper` rule first, so match the exact
    // table rule: scrolling is intentional rather than shrinking the text.
    expect(css).toMatch(/\.session-score-table\s*\{[^}]*min-width:\s*640px/);
  });

  it("keeps calendar selection states on theme-aware accent tokens", () => {
    // Regression guard (tournaments agenda): the selected date fill was the
    // fixed light primitive --amber-100, which stayed light in Night while
    // --text-primary became near-white — the day name and date number
    // disappeared into the yellow. Selection/hover fills must use --accent-soft
    // (warm in Day, raised navy in Night) so the inherited text stays legible.
    // These calendar rules live in index.css, not App.css.
    const indexBody = (fragment: string): string => {
      const idx = tokens.indexOf(fragment);
      if (idx === -1) throw new Error(`Could not find ${fragment} in index.css`);
      const open = tokens.indexOf("{", idx);
      const close = tokens.indexOf("}", open);
      return tokens.slice(open + 1, close);
    };

    // Selectors can appear in a shared rule before their accent-specific one
    // (and may carry `:not(...)` suffixes), so scan every rule that names the
    // selector instead of trusting the first match.
    const rulesFor = (sel: string): string[] => {
      const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(`${esc}[^{]*\\{[^}]*\\}`, "g");
      return Array.from(tokens.matchAll(re)).map((m) => m[0]);
    };

    for (const sel of [
      ".compact-day.selected",
      ".compact-day.today",
      ".agenda-day-group.selected",
      ".agenda-view-all-btn",
      ".home-analysis-view-btn",
    ]) {
      const rules = rulesFor(sel);
      expect(rules.length, sel).toBeGreaterThan(0);
      // No rule for this selector may keep the fixed light amber fill...
      for (const rule of rules) {
        expect(rule, sel).not.toMatch(/var\(--amber-(100|200|300)\)/);
      }
      // ...and at least one must carry a theme-aware accent token.
      expect(
        rules.some((rule) => /var\(--accent-(soft|border|strong)\)/.test(rule)),
        sel,
      ).toBe(true);
    }

    // Hover states must stay distinct from selection: they use the interactive
    // --surface-hover token, never the pale --accent-soft (amber-50 in Day is
    // near-white on the white card) nor a fixed amber primitive.
    for (const sel of [".compact-day:hover", ".agenda-event-row:hover"]) {
      const rules = rulesFor(sel);
      expect(rules.length, sel).toBeGreaterThan(0);
      for (const rule of rules) {
        expect(rule, sel).not.toMatch(/var\(--amber-/);
        expect(rule, sel).not.toMatch(/var\(--accent-soft\)/);
      }
      expect(
        rules.some((rule) => /var\(--surface-hover\)/.test(rule)),
        sel,
      ).toBe(true);
    }

    // The selected day keeps a shape cue, so selection is not hue-only.
    expect(indexBody(".agenda-day-group.selected")).toMatch(
      /border-left:\s*3px solid var\(--accent\)/,
    );
    // Outside-month dates were a fixed light grey that vanished on the Day
    // surface; --text-secondary clears AA in both themes.
    expect(indexBody(".compact-day.outside-month")).toMatch(
      /color:\s*var\(--text-secondary\)/,
    );
    // The global focus halo was the same light primitive.
    expect(
      indexBody("input:focus, textarea:focus, select:focus"),
    ).toMatch(/box-shadow:\s*0 0 0 3px var\(--accent-soft\)/);
  });

  it("uses semantic neutral surfaces for skills/video/analysis panels", () => {
    // Regression guard (Phase 8): neutral surface panels in the skills/drills/
    // video/analysis area were `--slate-100`/`--slate-50` (light in Night)
    // while their paired text becomes light too — unreadable. They must use
    // the semantic bg tokens so Day is preserved and Night adapts.
    // Match the rule block whose selector line is the target and that also
    // carries the expected semantic background.
    const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const ruleWith = (sel: string, bg: string) =>
      new RegExp(
        `(^|\\n)\\s*${esc(sel)}\\s*\\{[^}]*?background(?:-color)?:\\s*var\\(${bg}\\)`,
      );
    for (const [sel, bg] of [
      [".video-thumb-placeholder", "--bg-tertiary"],
      [".videos-thumbnail", "--bg-tertiary"],
      [".analysis-packages-key", "--bg-tertiary"],
      [".analysis-packages-include.off", "--bg-tertiary"],
      [".analysis-packages-status-off", "--bg-tertiary"],
      [".drill-btn:hover:not(:disabled)", "--surface-hover"],
    ] as const) {
      const m = css.match(ruleWith(sel, bg));
      expect(m).not.toBeNull();
      const blockStart = m?.index ?? -1;
      const block = css.slice(blockStart, css.indexOf("}", blockStart) + 1);
      expect(block).not.toMatch(/background(?:-color)?:\s*var\(--(slate|sand|white)\)/);
    }
  });

  it("keeps status/identity tints self-consistent (readable in Night)", () => {
    // Regression guard (Phase 8): intentional status/identity chips pair a
    // light tint with a matching dark hue (teal-50 / teal-600, etc.) so they
    // stay readable as-is on a dark background. They must NOT be forced onto
    // the neutral bg tokens.
    for (const sel of [
      ".tag-teal",
      ".analysis-status-badge.status-published",
      ".analysis-readiness.is-ready",
      ".analysis-packages-include.on",
      ".video-list-selector button.active",
      ".video-form-mode button.active",
    ]) {
      const body = selectorBody(sel);
      expect(body).toMatch(/var\(--teal-/);
    }
  });

  it("keeps unstyled buttons on the ambient text colour, never UA black", () => {
    // Regression guard (calendar "Today" button): the global button reset set
    // `background: none` but no colour, so Firefox/Safari applied the UA
    // `ButtonText` (black) instead of inheriting — black text on the dark blue
    // Night surface. `.admin-btn` must also declare its own colour rather than
    // relying on inheritance.
    // The global reset lives in index.css (read as `tokens`), not App.css.
    expect(tokens).toMatch(/^button \{[^}]*color:\s*inherit/m);
    // Anchor to the base rule: `.admin-btn` is also a substring of scoped rules
    // such as `.home-location-search-controls .admin-btn`.
    expect(css).toMatch(
      /^\.admin-btn \{[^}]*color:\s*var\(--text-primary\)/m,
    );
    // Every variant must keep overriding the base with its own semantic colour.
    for (const variant of [
      ".admin-btn-add",
      ".admin-btn-remove",
      ".admin-btn-approve",
      ".admin-btn-danger",
      ".admin-btn-success",
    ]) {
      expect(selectorBody(variant), variant).toMatch(/color:\s*var\(--/);
    }
  });
  it("gives the sidebar Exit Test Mode control theme-aware text", () => {
    // This rule lived in src/pages/TestAccess.css with
    // `color: rgba(255, 255, 255, 0.55)`. That reads fine over the fixed-dark
    // test-access card, but Sidebar.tsx is the only consumer and the Day
    // sidebar is `--bg-secondary` (white) — so the control was white-on-white
    // and invisible in Light mode.
    const body = selectorBody(".test-access-exit {");
    expect(body).toMatch(/color:\s*var\(--text-(secondary|muted)\)/);
    expect(body).not.toMatch(/rgba\(\s*255,\s*255,\s*255/);

    // It must not be re-declared in the page stylesheet either, or whichever
    // file wins the cascade silently reverts the fix.
    expect(testAccessCss).not.toMatch(/\.test-access-exit\s*\{/);
  });

  it("styles the assessment share report with theme-aware tokens", () => {
    // The page had no CSS at all: its 32 classes were undefined and the
    // inclusion chips emitted Tailwind utility names (text-green-700) that
    // mean nothing here. Guard the block and the chips now resolve.
    expect(selectorBody(".assessment-share-report {")).toMatch(/--bg-primary/);
    expect(selectorBody(".assessment-share-report__header {")).toMatch(/--bg-secondary/);
    expect(selectorBody(".assessment-share-report__participant-card {")).toMatch(/--bg-card/);
    expect(selectorBody(".assessment-share-report__action-btn {")).toMatch(/--border\)/);

    for (const variant of [
      ".assessment-share-report__inclusion--included",
      ".assessment-share-report__inclusion--incomplete",
      ".assessment-share-report__inclusion--excluded",
      ".assessment-share-report__inclusion--default",
    ]) {
      expect(selectorBody(variant), variant).toMatch(/color:/);
    }

    const page = readFileSync(
      resolve(process.cwd(), "src/pages/AssessmentSessionSharePage.tsx"),
      "utf8",
    );
    // No Tailwind utility strings: the project has no Tailwind.
    expect(page).not.toMatch(/text-(green|amber|red|gray)-[0-9]+/);
    expect(page).toMatch(/assessment-share-report__inclusion--included/);
  });

  it("styles the incomplete-disciplines badge", () => {
    const body = selectorBody(".incomplete-disciplines-badge {");
    expect(body).toMatch(/--accent-soft/);
    expect(body).toMatch(/--radius-full/);
  });

  it("styles every assessment visibility badge variant", () => {
    expect(selectorBody(".visibility-badge {")).toMatch(/--radius-full/);
    for (const variant of ["public", "unlisted", "internal", "private"]) {
      expect(selectorBody(".visibility-badge--" + variant + " {"), variant).toMatch(/color:/);
    }
  });
});
