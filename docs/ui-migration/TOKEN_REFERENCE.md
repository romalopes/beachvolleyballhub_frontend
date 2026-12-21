# Token Reference

**Status:** Current as of 2026-12-21
**Source of truth:** `src/index.css` — `:root` (Day, default) and `html[data-theme="night"]` (Night overrides)
**Related:** `03-css-tokens.md`, `04-theme-resolver.md`, `13-responsive-accessibility.md`

This document exists because the token layer grew to **199 tokens** while only ~4 were ever
described in prose. The table in §5 is generated directly from `src/index.css`, so it cannot
drift the way a hand-written list does.

---

## 1. The two layers

| Layer | Examples | Changes with theme? |
|---|---|---|
| **Primitive palette** | `--sand-50`, `--ocean-900`, `--amber-400`, `--red-600` | **No.** Fixed hex values, identical in both themes |
| **Semantic** | `--bg-secondary`, `--text-primary`, `--accent-soft`, `--danger` | **Yes.** Re-pointed per theme |

**Feature CSS should almost always use the semantic layer.** Naming a primitive in a feature
rule is how the Day/Night defects in this migration happened: the value is right for one theme
and wrong for the other, and nothing fails loudly.

Primitives are still legitimate in two places:

1. `src/index.css` itself, where the semantic tokens are defined;
2. rules that deliberately opt out of theming — a fixed-white export card, a fixed-dark code
   viewer. These must be listed in §6.

---

## 2. Which token do I use?

| Need | Use | Never |
|---|---|---|
| Page background | `--bg-primary` | `--sand-50`, `--white` |
| Card / panel / sidebar | `--bg-secondary` | `--white`, `--slate-100` |
| Recessed well, chip fill, table stripe | `--bg-tertiary` | `--sand-100` |
| Body / heading text | `--text-primary` | `--charcoal`, `--slate-900` |
| Supporting copy | `--text-secondary` | `--slate-500` |
| De-emphasised text | `--text-muted` | `--slate-400` |
| Hairline divider | `--border-light` | `--sand-200` |
| Control border | `--border` | `--sand-300` |
| Emphasised border / hover | `--border-dark` | `--sand-400` |
| Interactive hover wash | `--surface-hover` | `--amber-100`, `--slate-100` |
| Selected / active tint fill | `--accent-soft` | `--amber-50`, `--amber-100` |
| Accent text / icon | `--accent` | `--amber-600` |
| **Text on a filled accent surface** | `--accent-contrast` | `--white` — see §3 |
| Focus ring (border or outline) | `--focus-ring` | `--amber-500` |
| **Focus halo (box-shadow)** | `--accent-soft` | `--focus-ring` — see §3 |
| Destructive / error text | `--danger` | `--red-600`, `--red-700` |
| Caution / safety warning text | `--warning` | `--orange-900` — see §3 |

---

## 3. Three rules learned the hard way

Each of these produced a real defect that the bundler silently accepted.

**`--focus-ring` is a border, not a halo.**
It resolves to an *opaque* `--amber-500`/`--amber-400`. As a `box-shadow` spread it renders as
a harsh solid block; as a border or outline it is correct. Use `--accent-soft` for the halo and
keep `--focus-ring` on the border so the contrast still comes from somewhere.

**Filled surfaces need `--accent-contrast`, not `--white`.**
White on `--amber-500` measures **2.15:1** — below even the 3:1 non-text bar — and identically
bad in both themes. `--accent-strong` + `--accent-contrast` gives **5.02:1** in Day and flips to
dark-on-bright in Night (**11.92:1**).

**Alert colours cannot be a single primitive.**
Every shade dark enough for Day collapses in Night, and vice versa:

| Token | Day | Night |
|---|---|---|
| `orange-900` | 9.37:1 ✓ | **1.55:1** ✗ |
| `red-800` | 8.31:1 ✓ | **1.74:1** ✗ |
| `red-700` | 6.47:1 ✓ | **2.24:1** ✗ |
| `red-600` | 4.83:1 ✓ | **3.00:1** ✗ |
| `orange-300` | **1.69:1** ✗ | 8.59:1 ✓ |

So alert text is per-theme by necessity: `--danger` (`red-600` → `red-400`) and `--warning`
(`orange-900` → `orange-300`).

**Corollary — check the fill before changing the text.** Six rules still use `--red-700`/`--red-800`
(`status-rejected`, `occurrence-status-cancelled`, `health-fail`, `admin-btn-danger`,
`analysis-library-error h2`, `tournament-badge-…-archived`) and are *correct*, because they
declare their own `--red-50`/`--red-100` fill. Those fills are primitives that stay light in
Night, so the dark text still reads at **7.60:1**. Moving them to `--danger` would break them,
since `--danger` goes light in Night onto a still-light fill.
---

## 4. The Night overrides (29 tokens)

This is the complete set of tokens that change between themes — **170 of the 199 are Day-only**
(the primitive palette and layout constants). If you are debugging a theme issue, this table is
the whole surface area.

| Token | Day | Night |
|---|---|---|
| `--bg-card` | `--sand-50` | `--ocean-900` |
| `--bg-primary` | `--sand-50` | `--ocean-950` |
| `--bg-secondary` | `--white` | `--ocean-900` |
| `--bg-tertiary` | `--sand-100` | `--ocean-800` |
| `--border` | `--sand-300` | `--ocean-700` |
| `--border-dark` | `--sand-400` | `--ocean-500` |
| `--border-focus` | `--amber-500` | `--amber-400` |
| `--border-light` | `--sand-200` | `--ocean-800` |
| `--surface-hover` | `--sand-100` | `--ocean-800` |
| `--text-muted` | `--slate-400` | `--slate-400` *(unchanged)* |
| `--text-on-primary` | `--white` | `--ocean-950` |
| `--text-primary` | `--charcoal` | `--ocean-50` |
| `--text-secondary` | `--slate-500` | `--slate-300` |
| `--accent` | `--amber-600` | `--amber-400` |
| `--accent-border` | `--amber-200` | `--amber-500` |
| `--accent-contrast` | `--white` | `--ocean-950` |
| `--accent-soft` | `--amber-50` | `--ocean-800` |
| `--accent-strong` | `--amber-700` | `--amber-300` |
| `--danger` | `--red-600` | `--red-400` |
| `--danger-soft` | `--red-100` | `--red-900` |
| `--focus-ring` | `--amber-500` | `--amber-400` |
| `--warning` | `--orange-900` | `--orange-300` |
| `--warning-border` | `--amber-500` | `--amber-500` *(unchanged)* |
| `--difficulty-advanced-bg` | `--charcoal` | `--ocean-500` |
| `--difficulty-advanced-text` | `--white` | `--white` *(unchanged)* |
| `--difficulty-beginner-bg` | `--teal-50` | `--teal-900` |
| `--difficulty-beginner-text` | `--teal-600` | `--teal-300` |
| `--difficulty-intermediate-bg` | `--amber-50` | `--amber-900` |
| `--difficulty-intermediate-text` | `--amber-600` | `--amber-300` |

Note the deliberate no-ops: `--text-muted`, `--warning-border` and `--difficulty-advanced-text`
are re-declared in the Night block with the *same* value. That is intentional — it records that
the token was considered for the theme and deliberately left alone.

---

## 5. Full inventory (generated)

`grep -cE '^\s*--[a-z0-9-]+:' src/index.css` reports **228**, which is *not* the token count:
it counts definition **lines**, so the 29 Night re-declarations are counted twice.
**199 is the number of unique tokens.**

| token | Day | Night |
|---|---|---|
| `--amber-100` | `#FEF3C7` | — |
| `--amber-200` | `#FDE68A` | — |
| `--amber-300` | `#FCD34D` | — |
| `--amber-400` | `#FBBF24` | — |
| `--amber-50` | `#FFFBEB` | — |
| `--amber-500` | `#F59E0B` | — |
| `--amber-600` | `#D97706` | — |
| `--amber-700` | `#B45309` | — |
| `--amber-800` | `#92400E` | — |
| `--amber-900` | `#78350F` | — |
| `--amber-950` | `#451A03` | — |
| `--blue-100` | `#DBEAFE` | — |
| `--blue-200` | `#BFDBFE` | — |
| `--blue-300` | `#93C5FD` | — |
| `--blue-400` | `#60A5FA` | — |
| `--blue-50` | `#EFF6FF` | — |
| `--blue-500` | `#3B82F6` | — |
| `--blue-600` | `#2563EB` | — |
| `--blue-700` | `#1D4ED8` | — |
| `--blue-800` | `#1E40AF` | — |
| `--blue-900` | `#1E3A8A` | — |
| `--blue-950` | `#172554` | — |
| `--charcoal` | `#1A1A1A` | — |
| `--charcoal-light` | `#2D2D2D` | — |
| `--green-100` | `#DCFCE7` | — |
| `--green-200` | `#BBF7D0` | — |
| `--green-300` | `#86EFAC` | — |
| `--green-400` | `#4ADE80` | — |
| `--green-50` | `#F0FDF4` | — |
| `--green-500` | `#22C55E` | — |
| `--green-600` | `#16A34A` | — |
| `--green-700` | `#15803D` | — |
| `--green-800` | `#166534` | — |
| `--green-900` | `#14532D` | — |
| `--green-950` | `#052E16` | — |
| `--lime-100` | `#ECFCCB` | — |
| `--lime-200` | `#D9F99D` | — |
| `--lime-300` | `#BEF264` | — |
| `--lime-400` | `#A3E635` | — |
| `--lime-50` | `#F7FEE7` | — |
| `--lime-500` | `#84CC16` | — |
| `--lime-600` | `#65A30D` | — |
| `--lime-700` | `#4D7C0F` | — |
| `--lime-800` | `#3F6212` | — |
| `--lime-900` | `#365314` | — |
| `--lime-950` | `#1A2E05` | — |
| `--ocean-100` | `#D3E4F6` | — |
| `--ocean-200` | `#A9C8EC` | — |
| `--ocean-300` | `#7FA9DF` | — |
| `--ocean-400` | `#5B8BD0` | — |
| `--ocean-50` | `#EAF2FB` | — |
| `--ocean-500` | `#3F6FBA` | — |
| `--ocean-600` | `#325A99` | — |
| `--ocean-700` | `#284A7D` | — |
| `--ocean-800` | `#1F3A63` | — |
| `--ocean-900` | `#16294A` | — |
| `--ocean-950` | `#0D1B33` | — |
| `--orange-100` | `#FFEDD5` | — |
| `--orange-200` | `#FED7AA` | — |
| `--orange-300` | `#FDBA74` | — |
| `--orange-400` | `#FB923C` | — |
| `--orange-50` | `#FFF7ED` | — |
| `--orange-500` | `#F97316` | — |
| `--orange-600` | `#EA580C` | — |
| `--orange-700` | `#C2410C` | — |
| `--orange-800` | `#9A3412` | — |
| `--orange-900` | `#7C2D12` | — |
| `--orange-950` | `#431407` | — |
| `--purple-100` | `#F3E8FF` | — |
| `--purple-200` | `#E9D5FF` | — |
| `--purple-300` | `#D8B4FE` | — |
| `--purple-400` | `#C084FC` | — |
| `--purple-50` | `#FAF5FF` | — |
| `--purple-500` | `#A855F7` | — |
| `--purple-600` | `#9333EA` | — |
| `--purple-700` | `#7E22CE` | — |
| `--purple-800` | `#6B21A8` | — |
| `--purple-900` | `#581C87` | — |
| `--purple-950` | `#3B0764` | — |
| `--red-100` | `#FEE2E2` | — |
| `--red-200` | `#FECACA` | — |
| `--red-300` | `#FCA5A5` | — |
| `--red-400` | `#F87171` | — |
| `--red-50` | `#FEF2F2` | — |
| `--red-500` | `#EF4444` | — |
| `--red-600` | `#DC2626` | — |
| `--red-700` | `#B91C1C` | — |
| `--red-800` | `#991B1B` | — |
| `--red-900` | `#7F1D1D` | — |
| `--red-950` | `#450A0A` | — |
| `--sand-100` | `#F7F3EC` | — |
| `--sand-200` | `#EDE6DB` | — |
| `--sand-300` | `#DDD3C4` | — |
| `--sand-400` | `#B8A99A` | — |
| `--sand-50` | `#FDFBF7` | — |
| `--sand-500` | `#A8A99A` | — |
| `--sand-600` | `#8C8D7E` | — |
| `--sand-700` | `#6E6F63` | — |
| `--sand-800` | `#53544B` | — |
| `--sand-900` | `#41423A` | — |
| `--sky-100` | `#E0F2FE` | — |
| `--sky-200` | `#BAE6FD` | — |
| `--sky-300` | `#7DD3FC` | — |
| `--sky-400` | `#38BDF8` | — |
| `--sky-50` | `#F0F9FF` | — |
| `--sky-500` | `#0EA5E9` | — |
| `--sky-600` | `#0284C7` | — |
| `--sky-700` | `#0369A1` | — |
| `--sky-800` | `#075985` | — |
| `--sky-900` | `#0C4A6E` | — |
| `--sky-950` | `#082F49` | — |
| `--slate-100` | `#F1F5F9` | — |
| `--slate-200` | `#E2E8F0` | — |
| `--slate-300` | `#CBD5E1` | — |
| `--slate-400` | `#94A3B8` | — |
| `--slate-50` | `#F8FAFC` | — |
| `--slate-500` | `#64748B` | — |
| `--slate-600` | `#475569` | — |
| `--slate-700` | `#334155` | — |
| `--slate-800` | `#1E293B` | — |
| `--slate-900` | `#0F172A` | — |
| `--slate-950` | `#020617` | — |
| `--teal-100` | `#CCFBF1` | — |
| `--teal-200` | `#99F6E4` | — |
| `--teal-300` | `#5EEAD4` | — |
| `--teal-400` | `#2DD4BF` | — |
| `--teal-50` | `#F0FDFA` | — |
| `--teal-500` | `#14B8A6` | — |
| `--teal-600` | `#0F766E` | — |
| `--teal-700` | `#0D9488` | — |
| `--teal-800` | `#115E59` | — |
| `--teal-900` | `#134E4A` | — |
| `--teal-950` | `#042F2E` | — |
| `--white` | `#FFFFFF` | — |
| `--bg-card` | `var(--sand-50)` | `var(--ocean-900)` |
| `--bg-primary` | `var(--sand-50)` | `var(--ocean-950)` |
| `--bg-secondary` | `var(--white)` | `var(--ocean-900)` |
| `--bg-tertiary` | `var(--sand-100)` | `var(--ocean-800)` |
| `--border` | `var(--sand-300)` | `var(--ocean-700)` |
| `--border-dark` | `var(--sand-400)` | `var(--ocean-500)` |
| `--border-disabled` | `var(--sand-200)` | — |
| `--border-focus` | `var(--amber-500)` | `var(--amber-400)` |
| `--border-light` | `var(--sand-200)` | `var(--ocean-800)` |
| `--shadow-lg` | `0 12px 32px rgba(26, 26, 26, 0.08)` | — |
| `--shadow-md` | `0 4px 12px rgba(26, 26, 26, 0.06)` | — |
| `--shadow-sm` | `0 1px 2px rgba(26, 26, 26, 0.04)` | — |
| `--surface` | `var(--bg-card)` | — |
| `--surface-active` | `var(--surface-hover)` | — |
| `--surface-hover` | `var(--sand-100)` | `var(--ocean-800)` |
| `--text` | `var(--text-primary)` | — |
| `--text-muted` | `var(--slate-400)` | `var(--slate-400)` |
| `--text-on-primary` | `var(--white)` | `var(--ocean-950)` |
| `--text-primary` | `var(--charcoal)` | `var(--ocean-50)` |
| `--text-secondary` | `var(--slate-500)` | `var(--slate-300)` |
| `--accent` | `var(--amber-600)` | `var(--amber-400)` |
| `--accent-border` | `var(--amber-200)` | `var(--amber-500)` |
| `--accent-contrast` | `var(--white)` | `var(--ocean-950)` |
| `--accent-soft` | `var(--amber-50)` | `var(--ocean-800)` |
| `--accent-strong` | `var(--amber-700)` | `var(--amber-300)` |
| `--danger` | `var(--red-600)` | `var(--red-400)` |
| `--danger-soft` | `var(--red-100)` | `var(--red-900)` |
| `--focus-ring` | `var(--amber-500)` | `var(--amber-400)` |
| `--warning` | `var(--orange-900)` | `var(--orange-300)` |
| `--warning-border` | `var(--amber-500)` | `var(--amber-500)` |
| `--font-sans` | `'Inter', system-ui, -apple-system, sans-serif` | — |
| `--breakpoint-lg` | `1024px` | — |
| `--breakpoint-md` | `768px` | — |
| `--breakpoint-sm` | `640px` | — |
| `--breakpoint-xl` | `1280px` | — |
| `--control-height` | `3.5rem` | — |
| `--gutter-horizontal` | `1.5rem` | — |
| `--gutter-vertical` | `1.5rem` | — |
| `--header-height` | `72px` | — |
| `--primary` | `var(--accent)` | — |
| `--primary-dark` | `var(--accent-strong)` | — |
| `--radius-full` | `9999px` | — |
| `--radius-lg` | `14px` | — |
| `--radius-md` | `10px` | — |
| `--radius-sm` | `6px` | — |
| `--radius-xl` | `20px` | — |
| `--sidebar-collapsed-width` | `76px` | — |
| `--sidebar-width` | `280px` | — |
| `--touch-target-min` | `48px` | — |
| `--transition` | `180ms cubic-bezier(0.4, 0, 0.2, 1)` | — |
| `--z-index-base` | `1` | — |
| `--z-index-modal` | `1100` | — |
| `--z-index-overlay` | `100` | — |
| `--difficulty-advanced-bg` | `var(--charcoal)` | `var(--ocean-500)` |
| `--difficulty-advanced-text` | `var(--white)` | `var(--white)` |
| `--difficulty-beginner-bg` | `var(--teal-50)` | `var(--teal-900)` |
| `--difficulty-beginner-text` | `var(--teal-600)` | `var(--teal-300)` |
| `--difficulty-intermediate-bg` | `var(--amber-50)` | `var(--amber-900)` |
| `--difficulty-intermediate-text` | `var(--amber-600)` | `var(--amber-300)` |
| `--background` | `var(--bg-primary)` | — |
| `--ink` | `#111111` | — |
| `--line-height-base` | `1.6` | — |
| `--line-height-heading` | `1.2` | — |
| `--max-width-container` | `86rem` | — |
| `--max-width-page` | `114rem` | — |
---

## 6. Known exceptions — rules that deliberately ignore the semantic layer

These opt out of theming on purpose. **Any new exception must be added here**, and ideally
named in the guard that permits it, so the list cannot silently grow.

| Scope | Why it opts out |
|---|---|
| `src/index.css` | Defines the tokens; must reference primitives |
| `.weather-share-card`, `.weather-share-dialog__card` | Fixed-white export/share surface — re-pins Day tokens regardless of theme |
| Weather `now` panel, forecast dialog, code/log viewers (`--slate-800/900/950`) | Fixed-dark panels that stay dark in both themes |
| `TestAccess.css` | **Migrated 2026-12-21.** Previously kept its own palette; it now uses semantic tokens (0 hex, 0 fallbacks, 0 raw `rgba`). It renders inside `ThemeProvider`, so there was never a real reason to opt out |
| `--red-50`/`--red-100` filled badges (`status-rejected`, `occurrence-status-cancelled`, `health-fail`, `admin-btn-danger`, `analysis-library-error h2`, `tournament-badge-…-archived`) | The light fill is fixed, so the dark `--red-700/800` text stays readable in Night (7.60:1). See the §3 corollary |
| `--hero-*` locals in `App.css` | Per-variant hero gradients, scoped inside each variant rule |

---

## 7. Regenerating §5

§5 is derived from source and must never be hand-edited. To refresh it, re-run the generator
(`/tmp/gen_tokens.mjs`) and replace the rows under the `| token | Day | Night |` header with the
output's table (skipping its 8-line metric preamble).

Sanity checks after regenerating:

- the §5 table has **199** token rows — one per unique token;
- **29** rows carry a Night value;
- `grep -cE '^\s*--[a-z0-9-]+:' src/index.css` reports **228** — that counts definition
  *lines*, so the 29 Night re-declarations are counted twice. Do not quote 228 as the token count.

The generator, the §4 cross-check and the row counts were all run when this document was
written; §4 agrees with §5 on all 29 overrides with zero mismatches.
