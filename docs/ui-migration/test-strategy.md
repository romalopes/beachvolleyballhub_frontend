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
*This document is a draft and will be updated after Phase 1 review.*