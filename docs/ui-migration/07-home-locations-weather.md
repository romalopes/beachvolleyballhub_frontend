# Phase 7 — Home, Locations, Weather and Places to Play

**Date:** 19 December 2026  
**Status:** Draft  
**Related documents:** `00-baseline.md`, `01-route-inventory.md`, `03-css-tokens.md`, `04-theme-resolver.md`

## 1. Objectives and Scope

**Scope**: Migrate Home, locations, weather, and Places to Play preserving all existing behaviour, calculations, and API contracts.

**Preserve**:
- Weather calculations, labels, and user-configured weights
- Location ownership and privacy (private locations never appear on public maps)
- Map behaviour and authorised location visibility
- Search, filters, loading and error states
- Offline behaviour and existing data refresh rules

**Do NOT change**:
- Weather semantics or location privacy as part of a visual-only task

## 2. Batches

### Batch 1 — Home Dashboard

**Files**: `src/pages/Home.tsx`, `src/components/home/UpcomingAgenda.tsx`, `src/components/home/AnalysisCard.tsx`

**Tasks**:
- Enumerate routes and states first. Preserve location ownership/privacy, map visibility, weather calculations/preferences, search/filter behaviour and API contracts.
- Verify list/map layouts, mobile behaviour, empty/loading/error states and sharing.
- Do not change business rules. Provide screenshots and targeted test results for both themes.

### Batch 2 — Location Panel and Map

**Files**: `src/components/locations/HomeLocationPanel.tsx`, `src/components/locations/LocationMap.tsx`, `src/components/locations/LocationForm.tsx`

**Tasks**:
- Preserve ownership, current/default/origin semantics, manual selection, privacy, map visibility, geocoding and existing map behaviour.
- Never expose private locations in pins, previews, shared URLs or public responses.
- Check list/map modes, search, filters, location details, empty/loading/error states and approval flags/visibility.

### Batch 3 — Weather Widget

**Files**: `src/components/weather/WeatherWidget.tsx`, `src/components/weather/WeatherForecastModal.tsx`

**Tasks**:
- Preserve calculations, thresholds, labels, weights and preferences.
- Theme presentation only unless a separate issue authorises business-rule changes.
- Check summary/detail, condition icons, comfort indicators, stale/loading states, sharing and mobile layout.

### Batch 4 — Places to Play

**Files**: `src/components/home/PlacesToPlay.tsx`, `src/components/home/NearbyLocations.tsx`

**Tasks**:
- Check list/map modes, search, filters, location details, empty/loading/error states and approval flags/visibility.

## 3. AI implementation prompt

> Migrate Home, locations, weather and Places to Play. Enumerate routes and states first. Preserve location ownership/privacy, map visibility, weather calculations/preferences, search/filter behaviour and API contracts. Keep data hierarchy clear. Verify list/map layouts, mobile behaviour, empty/loading/error states and sharing. Do not change business rules. Provide screenshots and targeted test results for both themes.

---
*This document is a draft and will be updated after Phase 1 review.*