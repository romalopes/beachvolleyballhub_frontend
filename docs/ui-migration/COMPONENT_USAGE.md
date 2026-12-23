# Component Usage Guide

**Status:** Current as of 2026-12-21
**Scope:** the shared contracts that cross feature boundaries. Feature components stay near their feature — see `05-shared-components.md` §2.
**Related:** `TOKEN_REFERENCE.md`, `05-shared-components.md`, `13-responsive-accessibility.md`

Phase 5 asked for a contract per shared pattern: purpose, variants, semantic
markup, accessibility, theme behaviour, states, tests and examples. This
document records the ones that already exist and are actually in use.

Nothing here invents a new abstraction. There are **17** feature-scoped component
directories under `src/components/` and no generic `buttons/`, `forms/`, `cards/`
or `ui/` layer — and that is deliberate. `05-shared-components.md` §2 warns
against "universal components with dozens of flags", and with **99 files** using
`.admin-btn`, retrofitting a `<Button>` would be a wide, low-value refactor.
The contracts below are what the CSS already guarantees.

---

## 1. Buttons

Two families exist. They are not interchangeable — pick by surface, not taste.

### `.btn` — page-level actions

Used in **36** files. For primary actions in page bodies and headers.

| | |
|---|---|
| Base | inline-flex, `--radius-md`, `--bg-secondary` fill, `--text-primary`, 600 weight, 0.9375rem |
| `.btn-primary` | `--accent` fill + `--accent-contrast` text — the one filled, promoted action |
| `.btn-secondary` | explicit restatement of the base (`--bg-secondary` + `--border` + `--text-primary`) |
| Hover | `--surface-hover` fill, `--border-dark` border |
| Focus | the global `button:focus-visible` ring (see §3) |
| Markup | `<button type="button">`, or `<a>` — `.btn` sets `text-decoration: none`, so it works on links |

`.btn` never uses `--white` or `--accent-soft` for its fill; those are the two
mistakes that produced the contrast failures recorded in `TOKEN_REFERENCE.md` §3.

### `.admin-btn` — dense table and toolbar actions

Used in **99** files. Smaller (0.375rem/0.75rem padding, 0.8rem) and sits inside
tables, toolbars and list rows.

| Variant | Fill | Use for |
|---|---|---|
| *(base)* | transparent, `--text-primary` | neutral row actions |
| `.admin-btn-add` | teal tint | create |
| `.admin-btn-approve` | teal | publish / promote |
| `.admin-btn-remove` | `--accent-soft` + `--accent` | delete |
| `.admin-btn-danger` | `--danger` | destructive |
| `.admin-btn-success` | `--surface-hover` + `--text-primary` | confirm |

**Contract rules:**

1. **The base must declare `color: var(--text-primary)`.** It is not inherited by
   accident. Firefox and Safari apply the UA `ButtonText` colour (black) to
   buttons rather than inheriting, which rendered the calendar "Today" button and
   the month chevrons black on the Night surface.
2. **Never use `--amber-100` as a hover fill.** Three `:hover` rules were
   reduced to a no-op that way, silently deleting the affordance. Use
   `--surface-hover`.
3. `:disabled` is `opacity: 0.5` + `cursor: default`.

---

## 2. Forms

Form controls are styled globally in `index.css` rather than per-component:

| Element | Rule |
|---|---|
| `input, textarea, select` | `--border` border, `--radius-lg`, `--bg-*` fill, `--text-primary` |
| Focus | `--focus-ring` border + `--accent-soft` halo |

The **halo is `--accent-soft`, never `--focus-ring`.** `--focus-ring` resolves to
an opaque `amber-500`/`amber-400`; as a spread `box-shadow` it renders as a solid
block. The border carries the contrast, the halo carries the glow. `cssStructureGuard`
fails on any `box-shadow` using `--focus-ring`.

Do not reintroduce `var(--token, fallback)` forms — fallback syntax hid 131
primitives from the token sweeps and from the browser.
---

## 3. Focus — the global contract

```css
button:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 2px;
}
```

Added to `index.css` after the `button` reset. Measured before it existed, on
the Night theme: `.auth-submit` fell through to the user-agent ring — a **1px
`rgb(0, 95, 204)` blue**, off-system and low contrast against the amber fill.
After the rule it resolves to `rgb(251, 191, 36)`, the themed `--focus-ring`.

Component rules that declare their own `:focus-visible` still win on specificity,
so the inset variants (`.modal-tab`, both tab strips) are unaffected.

**Testing caveat worth recording:** `element.focus()` from a script does **not**
match `:focus-visible` — the heuristic requires keyboard-like interaction. A
focus audit written that way reports the unfocused state and produces false
negatives. `e2e/focus.spec.ts` uses real `Tab` presses for this reason.

---

## 4. Cards and panels

| Class | Fill | Use |
|---|---|---|
| `--bg-secondary` | white / `ocean-900` | standard card, panel, sidebar |
| `--bg-tertiary` | `sand-100` / `ocean-800` | recessed well, chip fill, table stripe |
| `--bg-primary` | `sand-50` / `ocean-950` | page background |

Hairlines: `--border-light` for dividers, `--border` for controls,
`--border-dark` for emphasised hover borders.

The rule that keeps breaking: a light neutral fill paired with theme-tracking
text. `nightSurfaceGuard` scans every stylesheet under `src/` and fails on it.
Exemptions are listed in `TOKEN_REFERENCE.md` §6.

---

## 5. What is *not* standardised yet

Recorded rather than implied-complete:

- **Menus, popovers, tooltips** — no shared contract; each feature rolls its own
- **Modals, drawers, confirmations** — the drawer has focus management
  (`useDrawerFocus`); modals do not share a contract
- **Tables, compact rows, pagination** — `.admin-btn` exists; the table styles do not
- **Filters, search** — several near-identical search inputs across features
- **Loading / empty / error / success** — `EmptyState`, `ErrorState`,
  `FilterState`, `LoadingState` exist but are not documented as a set
- **Metrics / chart containers** — none

Phases 5 batches B–D would cover these. **71 of 161** components currently have
a test file.