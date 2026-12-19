# Phase 2 — Design Specification and Prototypes

**Date:** 19 December 2026  
**Status:** Complete (draft)  
**Related documents:** `00-baseline.md`, `01-route-inventory.md`

## 1. Objectives and Scope

Produce the Ocean Performance design specification based on Phase 1 audit findings — not generic assumptions. Define primitive and semantic token layers, typography, spacing, layout, breakpoints, radii, borders, elevation, motion, and z-index conventions. Create desktop and mobile prototypes in Day and Night for key screens.

## 2. Detailed Implementation Tasks

### 2.1 Token Layers

**Primitive layer** (raw palette values):
- Sand scale: `--sand-50` to `--sand-900`
- Ocean/navy scale: `--ocean-50` to `--ocean-950` (to be defined)
- Neutral scales: charcoal, ink, slate
- Accent scales: amber, orange, green, teal, purple
- Status scales: success, warning, danger, info

**Semantic layer** (purpose-based variables):
- Background: `bg-primary`, `bg-secondary`, `bg-hover`, `bg-card`
- Text: `text-primary`, `text-secondary`, `text-muted`, `text-on-primary`
- Borders: `border`, `border-focus`, `border-disabled`
- Borders/raises: `radius-sm`, `radius-md`, `radius-lg`, `radius-xl`
- Elevation: `shadow-sm`, `shadow-md`, `shadow-lg`
- Motion: `transition-base`, transition timing function
- Z-index: `z-index-base`, `z-index-overlay`, `z-index-modal`

**Component layer** (stable local contracts only):
- Sidebar width: `--sidebar-width: 280px`
- Sidebar collapsed: `--sidebar-collapsed-width: 76px`
- Header height: `--header-height: 72px`
- Form control height: `--control-height: 3.5rem`
- Touch target minimum: `48px`

### 2.2 typography and layout

- **Font family**: `Inter` (web), system font fallback
- **Line heights**: `--line-height-base: 1.5`, `--line-height-heading: 1.2`
- **Content width**: `--max-width-container: 86rem`, `--max-width-page: 114rem`
- **Gutters**: `--gutter-vertical: 1.5rem`, `--gutter-horizontal: 1.5rem`
- **Breakpoints**: `--breakpoint-sm: 640px`, `--breakpoint-md: 768px`, `--breakpoint-lg: 1024px`, `--breakpoint-xl: 1280px`
- **Radii**: `--radius-sm: 6px`, `--radius-md: 10px`, `--radius-lg: 14px`, `--radius-xl: 20px`, `--radius-full: 9999px`
- **Elevation**: `--shadow-sm: 0 1px 2px rgba(0,0,0,0.04)`, `--shadow-md: 0 4px 12px rgba(0,0,0,0.06)`, `--shadow-lg: 0 12px 32px rgba(0,0,0,0.08)`
- **Motion**: `--transition-base: 180ms cubic-bezier(0.4, 0, 0.2, 1)`

### 2.3 Prototypes (Day and Night)

Prototype sets (desktop + mobile):

1. **Home/dashboard**
2. **Assessment score grid**
3. **Long form with validation**
4. **Public profile with media**
5. **Organisation directory/tree**
6. **Calendar/schedule**
7. **Appearance settings**
8. **Mobile navigation/drawer**

**Review criteria**: hierarchy, readability, primary/secondary action distinction, data density, consistency, Night-mode depth, interaction states, contrast, narrow layouts, brand continuity.

### 2.4 Accessibility

- All states must be perceivable without colour alone
- Contrast evidence for both themes
- Status colours must remain semantically distinct from decorative accents

### 2.5 Design Decisions Requiring Owner Approval

- Semantic token values (final colour values)
- Prototype approval for key screens
- Decision on whether to use `css-vars-ponyfill` for older browser support

### 2.6 Dependencies

- **Depends on**: Phase 1 audit (`01-*.md` docs), Phase 3 CSS tokens (`03-css-tokens.md`)
- **Precedes**: Phase 4 theme resolver (`04-theme-resolver.md`), Phase 5 shared components (`05-shared-components.md`)

### 2.7 Testing Requirements

- Prototypes reviewed and approved by product owner
- Contrast measurements recorded for all token pairs
- Accessibility audit of prototype prototypes

### 2.8 Acceptance Criteria

- Visual specification document approved
- Representative prototypes approved for Day and Night
- Contrast evidence compiled and reviewed
- Decisions requiring owner approval documented

### 2.9 Potential Risks and Rollback

- Incomplete prototype set → delay prototype approval phase
- Contrast failures → revise token values and re-audit
- Owner unavailable for approval → document decisions as provisional

---
*This document is a draft and will be finalized after Phase 1 audit review.*