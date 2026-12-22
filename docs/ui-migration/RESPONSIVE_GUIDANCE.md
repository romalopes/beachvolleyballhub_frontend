# Responsive Guidance

**Status:** Current as of 2026-12-21
**Measured from:** `src/App.css`, `src/index.css`, `src/hire-analysis.css`, `src/pages/*.css`
**Related:** `TOKEN_REFERENCE.md`, `13-responsive-accessibility.md`, `COMPONENT_USAGE.md`

---

## 1. The breakpoints in use

The design spec defines four tokens — `--breakpoint-sm: 640px`, `-md: 768px`,
`-lg: 1024px`, `-xl: 1280px`. The stylesheet actually uses **30 distinct widths**:

| Width | Uses | Meaning |
|---|---|---|
| **640px** | 35 | the de-facto primary mobile breakpoint |
| **900px** | 27 | shell breakpoint — sidebar becomes an off-canvas drawer |
| **720px** | 6 | hire-analysis narrow layout |
| **400px** | 5 | very small phones |
| **420px** | 4 | small phones |
| **560px** | 4 | narrow tablet |
| **480px** | 3 | small phones |
| **760px**, **1200px** | 3 each | calendar, wide content |
| **180px**, **520px** | 2 each | component-local |
| 140, 260, 320, 360, 380, 440, 460, 540, 620, 650, 680, 700, 710, 820, 880, 1023, 1080, 1120, 1360 | 1–2 each | component-local |

**The two that matter** are 640px (mobile) and 900px (shell). Anything else is a
component choosing its own threshold.

### Two things to know before reaching for a token

1. **`--breakpoint-*` cannot work.** CSS custom properties are not available
   inside media queries, so `@media (max-width: var(--breakpoint-md))` is
   invalid. Those tokens are **documentary only** — see the unused-token audit in
   `16-cleanup-documentation.md`. Use a literal width.
2. **The spec's four breakpoints are not what ships.** 640 matches `-sm`, and
   1024/1200 are close to `-lg`/`-xl`, but 900px — the shell breakpoint with 27
   uses — is in no token. If a fifth breakpoint is wanted, it is 900.

---

## 2. The shell

| Width | Layout |
|---|---|
| > 900px | fixed sidebar (`--sidebar-width`), `.main` offset by it |
| ≤ 900px | sidebar is an off-canvas drawer; `.mobile-header` is fixed at the top and `.mobile-bottom-nav` at the bottom; `.main` gets `margin-top: var(--header-height)` and `padding-bottom: 5.25rem` so content clears both |
| > 901px | `.app.sidebar-collapsed` shrinks the sidebar to `--sidebar-collapsed-width` and hides labels |

Below 900px the drawer open/close is managed by `useDrawerFocus` (open, trap,
Escape, restore focus). `.sidebar-user`, `.sidebar-footer`, `.sidebar-test-access`
and `.sidebar-impersonation` explicitly stay `flex: 0 0 auto` so the nav scrolls
between them rather than squeezing them out.

---

## 3. Verifying responsive behaviour

**CSS cannot answer "does this overflow at 375px".** Only a layout engine can.
`e2e/responsive.spec.ts` drives six widths — 375, 430, 768, 1024, 1280, 1920 —
across `/`, `/login`, `/skills`, `/drills`, and reports any element whose right
edge escapes the viewport or whose content is wider than its own box with
`overflow-x: visible`.

```sh
E2E_TEST_ACCESS_PASSWORD=… npm run test:e2e -- responsive.spec.ts
```

A tolerance of 8px is applied: an icon 2px wider than its button is sub-pixel
rounding in the glyph box, not a layout defect, and reporting it drowns the real
findings.

### Known overflow, measured and left open

Recorded in `KNOWN_OVERFLOW` in the spec rather than swallowed by a blanket skip:

- **Fixed-dark weather panel** — `.weather-now` wants `minmax(180px, 1fr)` and
  `.weather-day-strip` `3 × minmax(68px, 1fr)`; both exceed the column given at
  constrained widths and `.weather-box` clips them.
- **`.drill-stats` on `/drills`** — 304px of content in a 291px track.

Changing these means retuning a panel that stays dark in both themes, so they
need their own pass with a visual check at each width.

---

## 4. Rules that came out of the migration

- **Use `minmax(0, 1fr)`, never bare `1fr`, in a grid that must fit a narrow
  parent.** `1fr` is `minmax(auto, 1fr)` and refuses to shrink below content.
  `.appearance-toggle-options` used `repeat(4, 1fr)`; in the ~231px sidebar the
  four options needed 273px and the fourth was clipped by `.sidebar { overflow:
  hidden }` — present in the accessibility tree, unreachable by pointer.
- **Tables scroll, they do not shrink text.** `.session-score-table` sits in an
  `overflow-x: auto` wrapper with `min-width: 640px`.
- **Dialogs are `min(…, 100%)`** with their own padding, so they never exceed the
  viewport on a phone.
- **Respect `prefers-reduced-motion` globally** — see `COMPONENT_USAGE.md` §3 and
  the baseline in `index.css`.

---

## 5. Not covered

- Authenticated screens have no e2e width sweep (they need credentials).
- The three `--breakpoint`-adjacent rules at 1023/1080/1120 are one-off
  component choices that have never been reconciled with the spec's set.
