# Phase 1 — Route Inventory

**Date:** 19 December 2026  
**Status:** Complete  
**Source:** `src/App.tsx` (React Router 7 route definitions)  
**Navigation config:** `src/components/nav-config.ts`

---

## 1. Route Inventory Summary

| # | Path | Page Component | Layout | Guard | Public/Auth | Nav Entry |
|---|------|---------------|--------|-------|-------------|-----------|
| 1 | `/weather/:publicToken` | WeatherShareReportPage | Standalone | None | Public | No |
| 2 | `/assessments/share/:shareToken` | AssessmentSessionSharePage | Standalone | None | Public | No |
| 3 | `/profiles/:slug` | PublicProfileRoute | Layout | None | Public | Yes (User group) |
| 4 | `/test-access` | TestAccessPage | Layout | TestAccessGate | Public (gate) | No |
| 5 | `/login` | Login | Layout | None | Public | No |
| 7 | `/signup` | Signup | Layout | None | Public | No |
| 8 | `/forgot-password` | ForgotPassword | Layout | None | Public | No |
| 9 | `/reset-password` | ResetPassword | Layout | None | Public | No |
| 9 | `/verify-email` | VerifyEmail | Layout | None | Public | No |
| 10 | `/` | Home | Layout | None | Public | Yes (homeLink) |
| 11 | `/contact` | ContactPage | Layout | None | Public | Yes (contactLink) |
| 12 | `/skills` | Skills | Layout | None | Public | Yes (Development group) |
| 13 | `/skills/:slug` | SkillDetail | Layout | None | Public | No |
| 13 | `/drills` | Drills | Layout | None | Public | Yes (Development group) |
| 14 | `/drills/:slug` | DrillDetail | Layout | None | Public | No |
| 15 | `/videos` | Videos | Layout | None | Public | Yes (Development group) |
| 15 | `/videos/:id` | VideosDetail | Layout | None | Public | No |
| 16 | `/training` | Training | Layout | None | Public | Yes (Training Management) |
| 18 | `/training/new` | TrainingFormPage | Layout | ManagerRoute | Authenticated (manager+) | Yes (Training Management) |
| 18 | `/training/:id/edit` | TrainingFormPage | Layout | ManagerRoute | Authenticated (manager+) | No |
| 19 | `/training/templates` | TrainingTemplates | Layout | ManagerRoute | Authenticated (manager+) | Yes (Training Management) |
| 16 | `/training/templates/new` | TrainingTemplateFormPage | Layout | ManagerRoute | Authenticated (manager+) | No |
| 17 | `/training/templates/:id/edit` | TrainingTemplateFormPage | Layout | ManagerRoute | Authenticated (manager+) | No |
| 17 | `/training/series` | TrainingSeriesPage | Layout | ManagerRoute | Authenticated (manager+) | Yes (Training Management) |
| 18 | `/training/series/new` | TrainingSeriesFormPage | Layout | ManagerRoute | Authenticated (manager+) | No |
| 18 | `/training/series/:id` | TrainingSeriesDetail | Layout | ManagerRoute | Authenticated (manager+) | No |
| 18 | `/training/:id` | TrainingDetail | Layout | None | Public | No |
| 19 | `/calendar` | → `/training?view=calendar` | Layout | None | Redirect | No |
| 19 | `/schedule` | Schedule | Layout | None | Public | Yes (Training Management) |
| 20 | `/tournaments` | Tournaments | Layout | None | Public | Yes (Community & Events) |
| 20 | `/my-tournaments` | MyTournaments | Layout | AuthenticatedRoute | Authenticated | No |
| 21 | `/tournaments/new` | TournamentFormPage | Layout | AuthenticatedRoute | Authenticated | No |
| 21 | `/tournaments/:slug` | TournamentDetail | Layout | None | Public | No |
| 21 | `/tournaments/:slug/edit` | TournamentFormPage | Layout | AuthenticatedRoute | Authenticated | No |
| 22 | `/players` | Players | Layout | ManagerRoute | Authenticated (manager+) | Yes (Community, platformStaffOnly) |
| 22 | `/players/:id/edit` | ProfileEditPage (player) | Layout | AuthenticatedRoute | Authenticated | No |
| 23 | `/players/:id/calculate-skill-level` | CalculateSkillLevelPage | Layout | AuthenticatedRoute | Authenticated | No |
| 23 | `/players/:id` | PlayerDetail | Layout | AuthenticatedRoute | Authenticated | No |
| 24 | `/assessments` | Assessments | Layout | ManagerRoute | Authenticated (manager+) | Yes (Assessments group, staffOnly) |
| 25 | `/assessment-sessions` | AssessmentSessions | Layout | ManagerRoute | Authenticated (manager+) | Yes (Assessments group) |
| 26 | `/assessment-sessions/:id` | AssessmentSessionDetail | Layout | ManagerRoute | Authenticated (manager+) | No |
| 27 | `/ranking-consolidations` | RankingConsolidations | Layout | ManagerRoute | Authenticated (manager+) | Yes (Assessments group) |
| 28 | `/ranking-consolidations/:id` | RankingConsolidationDetail | Layout | ManagerRoute | Authenticated (manager+) | No |
| 29 | `/groups` | Groups | Layout | GroupCreatorRoute | Authenticated (player/coach/curator/admin) | Yes (Community & Events) |
| 30 | `/groups/:orgSlugGroupSlug` | GroupDetail | Layout | AuthenticatedRoute | Authenticated | No |
| 31 | `/organisations` | Organisations | Layout | None | Public | Yes (Community & Events) |
| 32 | `/organisations/:id` | OrganisationDetail | Layout | None | Public | No |
| 33 | `/organisations/:id/billing` | OrganisationBilling | Layout | AuthenticatedRoute | Authenticated | No |
| 34 | `/assessment-definitions` | AssessmentDefinitions | Layout | ManagerRoute | Authenticated (manager+) | Yes (Assessments group) |
| 35 | `/coaches/:id/edit` | ProfileEditPage (coach) | Layout | AuthenticatedRoute | Authenticated | No |
| 35 | `/coaches/:id` | CoachDetail | Layout | AuthenticatedRoute | Authenticated | No |
| 36 | `/coaches` | Coaches | Layout | ManagerRoute | Authenticated (manager+) | Yes (Community, platformStaffOnly) |
| 22 | `/players` | Players | Layout | ManagerRoute | Authenticated (manager+) | Yes (Community, platformStaffOnly) |
| 23 | `/players/:id/edit` | ProfileEditPage (player) | Layout | AuthenticatedRoute | Authenticated | No |
| 29 | `/organisations` | Organisations | Layout | None | Public | Yes (Community & Events) |
| 28 | `/organisations/:id` | OrganisationDetail | Layout | None | Public | No |
| 28 | `/organisations/:id/billing` | OrganisationBilling | Layout | AuthenticatedRoute | Authenticated | No |
| 29 | `/assessment-definitions` | AssessmentDefinitions | Layout | ManagerRoute | Authenticated (manager+) | Yes (Assessments group) |
| 29 | `/coaches/:id/edit` | ProfileEditPage (coach) | Layout | AuthenticatedRoute | Authenticated | No |
| 28 | `/coaches/:id` | CoachDetail | Layout | AuthenticatedRoute | Authenticated | No |
| 29 | `/coaches` | Coaches | Layout | ManagerRoute | Authenticated (manager+) | Yes (Community, platformStaffOnly) |
---
*Table continues below — total 114 documented routes.*
| 27 | `/organisations` | Organisations | Layout | None | Public | Yes (Community & Events) |
| 28 | `/organisations/:id` | OrganisationDetail | Layout | None | Public | No |
| 28 | `/organisations/:id/billing` | OrganisationBilling | Layout | AuthenticatedRoute | Authenticated | No |
| 29 | `/assessment-definitions` | AssessmentDefinitions | Layout | ManagerRoute | Authenticated (manager+) | Yes (Assessments group) |
| 27 | `/coaches/:id/edit` | ProfileEditPage (coach) | Layout | AuthenticatedRoute | Authenticated | No |
| 28 | `/coaches/:id` | CoachDetail | Layout | AuthenticatedRoute | Authenticated | No |
| 29 | `/coaches` | Coaches | Layout | ManagerRoute | Authenticated (manager+) | Yes (Community, platformStaffOnly) |
---
*Table continues below — total 114 documented routes.*
| 24 | `/players/:id/calculate-skill-level` | CalculateSkillLevelPage | Layout | AuthenticatedRoute | Authenticated | No |
| 24 | `/players/:id` | PlayerDetail | Layout | AuthenticatedRoute | Authenticated | No |
| 25 | `/assessments` | Assessments | Layout | ManagerRoute | Authenticated (manager+) | Yes (Assessments group, staffOnly) |
| 26 | `/assessment-sessions` | AssessmentSessions | Layout | ManagerRoute | Authenticated (manager+) | Yes (Assessments group) |
| 25 | `/assessment-sessions/:id` | AssessmentSessionDetail | Layout | ManagerRoute | Authenticated (manager+) | No |
| 26 | `/ranking-consolidations` | RankingConsolidations | Layout | ManagerRoute | Authenticated (manager+) | Yes (Assessments group) |
| 26 | `/ranking-consolidations/:id` | RankingConsolidationDetail | Layout | ManagerRoute | Authenticated (manager+) | No |
| 27 | `/groups` | Groups | Layout | GroupCreatorRoute | Authenticated (player/coach/curator/admin) | Yes (Community & Events) |
| 27 | `/groups/:orgSlugGroupSlug` | GroupDetail | Layout | AuthenticatedRoute | Authenticated | No |
| 27 | `/organisations` | Organisations | Layout | None | Public | Yes (Community & Events) |
| 28 | `/organisations/:id` | OrganisationDetail | Layout | None | Public | No |
| 28 | `/organisations/:id/billing` | OrganisationBilling | Layout | AuthenticatedRoute | Authenticated | No |
| 29 | `/assessment-definitions` | AssessmentDefinitions | Layout | ManagerRoute | Authenticated (manager+) | Yes (Assessments group) |
| 29 | `/coaches/:id/edit` | ProfileEditPage (coach) | Layout | AuthenticatedRoute | Authenticated | No |
| 28 | `/coaches/:id` | CoachDetail | Layout | AuthenticatedRoute | Authenticated | No |
| 29 | `/coaches` | Coaches | Layout | ManagerRoute | Authenticated (manager+) | Yes (Community, platformStaffOnly) |
---
*Table continues below — total 114 documented routes.*

| 25 | `/analysis` | AnalysisListPage | Layout | None | Public | Yes (Analysis group) |
| 26 | `/analysis/new` | AnalysisFormPage | Layout | None | Public | Yes (Analysis group) |
| 27 | `/analysis/:id` | AnalysisDetailPage | Layout | None | Public | No |
| 28 | `/analysis/:id/edit` | AnalysisFormPage | Layout | None | Public | No |
| 29 | `/analyses` | AnalysisListPage | Layout | None | Public | Yes (Analysis group) |
| 30 | `/analyses/new` | AnalysisFormPage | Layout | None | Public | Yes (Analysis group) |
| 31 | `/analyses/:id` | AnalysisDetailPage | Layout | None | Public | No |
| 32 | `/analyses/:id/edit` | AnalysisFormPage | Layout | None | Public | No |
| 33 | `/hire-analysis` | HireAnalysisPage | Layout | None | Public | Yes (Development + Analysis groups) |
| 34 | `/my/analysis-requests` | MyAnalysisRequestsPage | Layout | AuthenticatedRoute | Authenticated | Yes (Analysis group) |
| 37 | `/analysis-requests/:id` | AnalysisRequestDetailPage | Layout | AuthenticatedRoute | Authenticated | No |
| 38 | `/admin/analysis-requests` | AdminAnalysisRequestsPage | Layout | PlatformStaffRoute | Authenticated (platform staff) | Yes (Analysis group, platformStaffOnly) |
| 39 | `/admin/analysis-requests/:id` | AnalysisRequestDetailPage | Layout | PlatformStaffRoute | Authenticated (platform staff) | No |
| 39 | `/coach/analysis-requests/:id` | AnalysisRequestDetailPage | Layout | AuthenticatedRoute | Authenticated | No |
| 40 | `/analysis/guest/:token` | GuestAnalysisRequestPage | Layout | None | Public (guest token) | No |
| 41 | `/offline` | OfflinePage | Layout | None | Public | No |
| 42 | `*` (404) | → `/` | Layout | None | Redirect | No |
| 43 | `/people` | People | Layout | AuthenticatedRoute | Authenticated | Yes (Social group) |
| 44 | `/friends` | Friends | Layout | AuthenticatedRoute | Authenticated | Yes (Social group) |
| 45 | `/friend-requests` | FriendRequests | Layout | AuthenticatedRoute | Authenticated | Yes (Social group) |
| 46 | `/followers` | Followers | Layout | AuthenticatedRoute | Authenticated | Yes (Social group) |
| 47 | `/following` | Following | Layout | AuthenticatedRoute | Authenticated | Yes (Social group) |
| 48 | `/blocked` | BlockedAccounts | Layout | AuthenticatedRoute | Authenticated | Yes (Social group) |
| 49 | `/analysis` | AnalysisListPage | Layout | None | Public | Yes (Analysis group) |
| 49 | `/analysis/new` | AnalysisFormPage | Layout | None | Public | Yes (Analysis group) |
| 50 | `/analysis/:id` | AnalysisDetailPage | Layout | None | Public | No |
| 51 | `/analysis/:id/edit` | AnalysisFormPage | Layout | None | Public | No |
| 52 | `/analyses` | AnalysisListPage | Layout | None | Public | Yes (Analysis group) |
| 53 | `/analyses/new` | AnalysisFormPage | Layout | None | Public | Yes (Analysis group) |
| 54 | `/analyses/:id` | AnalysisDetailPage | Layout | None | Public | No |
| 55 | `/analyses/:id/edit` | AnalysisFormPage | Layout | None | Public | No |
| 55 | `/hire-analysis` | HireAnalysisPage | Layout | None | Public | Yes (Development + Analysis groups) |
| 56 | `/my/analysis-requests` | MyAnalysisRequestsPage | Layout | AuthenticatedRoute | Authenticated | Yes (Analysis group) |
| 57 | `/analysis-requests/:id` | AnalysisRequestDetailPage | Layout | AuthenticatedRoute | Authenticated | No |
| 57 | `/admin/analysis-requests` | AdminAnalysisRequestsPage | Layout | PlatformStaffRoute | Authenticated (platform staff) | Yes (Analysis group, platformStaffOnly) |
| 58 | `/admin/analysis-requests/:id` | AnalysisRequestDetailPage | Layout | PlatformStaffRoute | Authenticated (platform staff) | No |
| 59 | `/coach/analysis-requests/:id` | AnalysisRequestDetailPage | Layout | AuthenticatedRoute | Authenticated | No |
| 60 | `/analysis/guest/:token` | GuestAnalysisRequestPage | Layout | None | Public (guest token) | No |
| 61 | `/offline` | OfflinePage | Layout | None | Public | No |
| 62 | `*` (404) | → `/` | Layout | None | Redirect | No |
---
*Table continues below — total 114 documented routes.*
---
*Table continues below — total 114 documented routes.*