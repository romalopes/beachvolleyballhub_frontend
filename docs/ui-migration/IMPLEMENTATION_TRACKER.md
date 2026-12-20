# IMPLEMENTATION TRACKER — BVBH Ocean Performance UI Migration

| Phase | Status | Dependencies | Key Files | Tests | Acceptance Criteria | Risks |
|-------|--------|--------------|-----------|-------|---------------------|-------|
| 0 | Complete | — | `00-baseline.md` | Baseline tests | Baseline report documented; no code changes | Repo inconsistencies identified |
| 1 | Complete | 0 | `01-route-inventory.md`, `01-component-inventory.md`, `01-css-audit.md`, `01-theme-and-preferences.md`, `01-accessibility-and-test-gaps.md`, `01-migration-risk-register.md` | Pre-existing test suites | All 6 audit docs completed; inconsistencies documented | Pre-existing failures not distinguished |
| 2 | — | 1 | `02-design-specification.md` | Prototypes under review | Visual spec + prototypes approved by product owner | Design direction needs owner approval |
| 3 | In Progress (Batch A) | 2 | `03-css-tokens.md`, `src/index.css`, `src/styles/designTokens.test.ts` | `designTokens.test.ts` (6 pass) | Day/Night tokens verified; build/lint clean — **Day/Night semantic tokens in place; shell/shared-component migration pending** | Cascade regression from token consolidation |
| 4 | Implemented + admin policy | 3 | `04-theme-resolver.md`, `src/theme/*`, `appearance_controller.rb` | `sunTimes.test.ts` (5), `appearance.test.ts` (21), `ThemeProvider.test.tsx` (10), `AppearanceToggle.test.tsx` (7) — pass | Resolver + provider + early-apply + UI toggle; scenario matrix covered; admin can restrict allowed appearances (`allowed_appearances` app setting + public `GET /api/v1/appearance`) | Automatic location resolution fails |
| 5 | In Progress (Batch A) | 4 | `05-shared-components.md`, `src/components/AppearanceToggle.tsx` | `AppearanceToggle.test.tsx` (5) | State components + AppearanceToggle on semantic tokens; accent tokens in Day+Night. **Pending: other shared patterns** | Over-generalised components create complex APIs |
| 6 | In Progress (Batch A+B) | 5 | `06-shell-navigation.md`, `src/App.css`, `src/components/Sidebar.tsx`, `src/hooks/useDrawerFocus.ts` | Theme/toggle/drawer-focus tests (44 pass) | Sidebar/mobile shell migrated to semantic tokens; appearance control added to sidebar; accessible drawer focus management (open/trap/Escape/restore). **Pending: provider-aware nav regression tests (pre-existing failures)** | Collapsed preference not persisted |
| 7 | Complete | 6 | `07-home-locations-weather.md`, `src/App.css` | `appShellTokens.test.ts` (7); weather/share/home tests pass | Home, locations, weather, Places to Play migrated to semantic Day/Night tokens (all 4 batches); business rules, weather calc, privacy & API contracts preserved. Visual comparison deferred to Phase 15 | Weather calculations or location privacy not preserved |
| 8 | Pending | 7 | `08-skills-drills-video-analysis.md` | Feature batches | Skills, drills, video, analysis migrated + tested | Skill levels communicated by colour alone |
| 9 | Pending | 8 | `09-training-calendars-tournaments.md` | Feature batches | Training, calendars, tournaments migrated + tested | Recurrence/occurrence semantics changed |
| 10 | Pending | 9 | `10-identity-profiles-orgs-social.md` | Feature batches | Identity, profiles, orgs, social migrated + tested | Private locations leaked in public maps |
| 11 | Pending | 10 | `11-assessments-rankings.md` | Feature batches | Assessments + rankings migrated + tested | Score grids as high-risk data-entry |
| 11 | Pending | 11 | `12-hire-billing-admin-auth.md` | Feature batches | Hire Analysis, billing, admin, auth migrated + tested | Unsupported payment gateway implied |
| 12 | Pending | 11 | `13-responsive-accessibility.md` | A11y tests | All breakpoints; a11y checks pass | Accessibility recline on key screens |
| 13 | Pending | 12 | `14-pwa-capacitor.md` | PWA/Capacitor tests | PWA install/offline/upgrade; Capacitor native verified | PWA theme colours inconsistent |
| 14 | Pending | 13 | `15-regression.md` | Full regression suite | Build, tests, visual comparison pass | Migration regressions in critical routes |
| 15 | Pending | 14 | `16-cleanup-documentation.md` | Cleanup verification | Unused code/tokens removed; docs updated | Over-zealous removal of functional code |
| 16 | Pending | 15 | `16-cleanup-documentation.md` (final) | Full quality suite | Build, a11y, PWA, Capacitor pass; known issues documented | Scope creep from deferred work |

---
*Tracker updated at each phase milestone. See individual phase `.md` files for detailed task lists.*