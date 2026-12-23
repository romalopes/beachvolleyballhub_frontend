# Test Strategy

**Date:** 19 December 2026  
**Status:** Draft  
**Related documents:** `00-baseline.md`, `01-route-inventory.md`, `02-design-specification.md`

## 1. Unit tests

**Preference parsing/validation**, preference resolution, OS changes, sunrise/sunset boundaries and fallback.

## 2. Component tests

Both themes, interactive states, keyboard, accessible names, focus, disabled/loading/invalid and responsive behaviour.

## 3. Integration tests

- Appearance setting updates UI
- Navigation matches route
- Forms validate/submit
- Filters preserve data
- Dialogs manage focus
- Maps respect visibility
- Role-restricted actions stay protected

## 4. End-to-end journeys

1. Visitor opens public pages
2. User signs in and navigates
3. User changes appearance
4. User uses Home/location/weather
5. User creates/edits training, where supported
6. User views tournament information
7. Coach uses assessment
8. User views public profile
9. Privileged user uses organisation/admin features
10. User starts offline and returns online

**Use stable test data and deterministic viewports**. Avoid uncontrolled live weather, random content or unstable remote media.

## 5. Security/privacy regression

- Hiding a button is not access control
- Restricted routes remain protected
- Private locations are not rendered publicly
- Organisation/group access and account ownership remain enforced
- Public profile fields follow existing visibility rules

---

## 6. The 69 pre-existing failures — triaged and proven pre-existing

Every phase of this migration has reported "69 failed" as its regression baseline. **That
number had never actually been verified** — it was carried forward on trust. It has now been
checked against source.

### Method

`git worktree` at `c1a88a2` (*people suggested*) — the commit immediately **before**
`5f6b7a0 Begin of UI_Design_migration_287` — with `node_modules` symlinked, running the 14
failing test files at both revisions and comparing.

### Result

| Group | Files | Pre-migration `c1a88a2` | Current `5fb90ad` |
|---|---|---|---|
| Training, Home, Sidebar, App, weatherAdvisorPreferences | 5 | **42 failed \| 18 passed** | **42 failed \| 18 passed** |
| TrainingFormPage, Tournaments, Schedule, PlayerDetail, Identity, CoachDetail, people, ClaimInvitationPanel, ProfileManagementDashboard | 9 | **27 failed \| 92 passed** | **27 failed \| 92 passed** |
| **Total** | **14** | **69 failed** | **69 failed** |

Byte-identical counts in both groups. **All 69 failures predate the migration.** No phase of
the UI work introduced a test regression, and the baseline figure is now evidence-backed rather
than assumed.

### Root-cause breakdown

*Indicative, not exhaustive: these are counts of error **lines**, and several failures emit more
than one — so the column does not sum to 69.*

| Cause | Lines seen | Nature |
|---|---|---|
| `TestingLibraryElementError: Unable to find …` | 24 | Stale test expectations after UI/copy changes |
| `Found multiple elements` (ambiguous queries) | 9 | Tests query by name without scoping — e.g. 5 × `/Create Training/i`, 4 × `/Save Changes/i` |
| `Invalid URL` / `Failed to parse URL` | 6 | jsdom has no base URL for relative `/api/v1/...` fetches; mocks not intercepting |
| `API Error: 404` | 2 | Mock not matching the route |
| `AssertionError` (incl. object-shape drift) | 2 | e.g. weather preferences now return 6 keys where the test expects 4 |

None of these are styling or token failures — the CSS guards (`appShellTokens`,
`cssStructureGuard`, `designTokens`, `nightSurfaceGuard`, 40 tests) are all green and unaffected.

### Recommendation

Fix these **separately from the migration**, because they are product/test drift rather than
migration damage, and mixing them would make the migration's regression signal unreadable. The
cheapest wins first:

1. **Scope the ambiguous queries** (9) — add a container or use `getAllByRole` with an index.
   Purely mechanical, no product decision needed.
2. **Give the test env a base URL** (6) — one `VITE_API_BASE` or a jsdom `url` option.
3. **Re-point the stale text/shape expectations** (24 + 2) — requires confirming the *current*
   product behaviour is the intended behaviour, so it needs a product eye.

Until then, **"69 failed" is a safe baseline** to quote — with the caveat that a new failure
hiding *inside* an already-red file would not be noticed. Running the 14 files individually, or
fixing them, is the only way to get signal from those files.

---

## 7. Baseline remediation — 69 → 0 (2026-12-22)

All 69 baseline failures were worked through. **Result: `173 files / 1537 tests passed`
(0 failed)**; `eslint src` 83 problems (68 errors) — one *fewer* than the 84/69 baseline.

The failures were mostly **product/test drift**, but eight were real production defects that
the red tests had been hiding. Those are the valuable part of this section:

| Defect | Effect | Fix |
|---|---|---|
| `fetchAllTrainingSessions` paged over `response.meta.total_pages`, but `/training_sessions` returns a bare array | `meta` is `undefined` → threw on every call; **Training and Schedule never rendered** | Single request; accept array **or** `{data}` envelope |
| `canEditProfile` compared `profile.account?.id === user.account_id` — both `undefined` is `true` | **Any player saw Edit (and could open edit) on any profile** — an ownership bypass | Both sides must be a real id; same hole closed in `PlayerDetail`/`CoachDetail` `canMerge` |
| `TournamentList` always called `useTournaments(...)` even when the parent passed the data | A second, **unfiltered** `api.tournaments` request on every list view | `useTournaments(filter, baseFilters, enabled)`; TournamentList disables it when it has prop data |
| Event rows were `<div role="button" onClick={() => window.location.href = …}>` | Full page reload on every calendar click; no keyboard activation | Real `<Link>` (router-aware, accessible) |
| `TrainingFormPage` rendered **two** `TrainingFormActions` rows and **two** error blocks | Duplicate submit buttons and duplicated error lists | Removed the top copies |
| Training edit never seeded `organisationId` from the saved session | Saving an edit posted `organisation_id: null` | Seed from `session.organisation_id` |
| `TrainingFilterForm` series `<select>` had no option for a deep-linked series id | Select silently showed "Any series" while the filter was applied | Synthesise a `Series #<id>` option when the catalogue lacks it |
| Training/Schedule filters (`status`, `organisation`, `training_series_id`, `mine`) were read from the URL but **never sent** | Filter UI did nothing after the `useCalendarEvents` refactor | Forward them through the hook; strip them from the tournament request |

Test-only changes (intended drift, verified against current behaviour): links to groups now use
`/groups/<orgSlug>--<groupSlug>` (route is `/groups/:orgSlugGroupSlug`), the calendar swapped
`UpcomingAgenda` for `MonthAgendaCalendar` (`.month-agenda-calendar`, `Previous/Next month`,
Sunday-start grid), group-week labels are `"Sep 7 - Sep 13, 2026"`, `verifyLocation` takes an
optional `isPlaceToPlay`, the weather preference grew `conditions` /
`wind_direction_preferences`, claim links are built from `window.location.origin`, and test
mocks needed `tournaments` / `getCountries` / `accountDetail` / `eventAgendaList` Router wrappers
once the pages started calling them.

---
*This document is a draft and will be updated after Phase 1 review.*