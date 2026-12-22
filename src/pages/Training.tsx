import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { CalendarRange, LayoutTemplate, List, Plus, Users } from "lucide-react";
import { api, type TrainingSession, type TrainingSessionStatus } from "../api";
import { useAuth } from "../auth/AuthContext";
import EmptyState from "../components/EmptyState";
import ErrorState from "../components/ErrorState";
import GroupedWeekList from "../components/GroupedWeekList";
import LoadingState from "../components/LoadingState";
import LibraryHero from "../components/LibraryHero";
import CalendarToolbar, {
  CalendarToolbarTabs,
} from "../components/calendar/CalendarToolbar";
import MonthAgendaCalendar from "../components/calendar/MonthAgendaCalendar";
import TrainingFilterForm, {
  type TrainingSeriesOption,
} from "../components/training/TrainingFilterForm";
import TrainingSessionCard from "../components/training/TrainingSessionCard";
import {
  addDays,
  addMonths,
  monthGridDays,
  toISODate,
  weekGridDays,
} from "../utils/calendar";
import { canManageTrainings } from "../utils/training";
import { useCalendarEvents } from "../hooks/useTournaments";
import type { CalendarEventItem } from "../utils/calendarEvent";

type TrainingView = "list" | "calendar";
type CalendarRange = "month" | "week";

function parseCursor(value: string | null): Date {
  if (!value) return new Date();
  const parsed = new Date(`${value}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

/**
 * The single training directory: list and calendar share one page, one URL
 * contract and one filter set, mirroring the tournaments directory.
 *
 * URL contract: `view=list|calendar`, `range=month|week`, `cursor=YYYY-MM-DD`,
 * `status`, `mine=1`, `training_series_id`.
 */
export default function Training() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const canManage = canManageTrainings(user);

  const viewParam = searchParams.get("view");
  const view: TrainingView = viewParam === "calendar" ? "calendar" : "list";
  const rangeParam = searchParams.get("range");
  const range: CalendarRange = rangeParam === "week" ? "week" : "month";
  // The list view always shows whole months, so the range the toolbar labels
  // and the data window both follow the view rather than the raw URL param.
  // A URL that still carries range=week while view=list must not fetch a week.
  const navigationRange: CalendarRange = view === "list" ? "month" : range;
  const cursorParam = searchParams.get("cursor");
  const cursor = useMemo(
    () => parseCursor(cursorParam),
    [cursorParam],
  );
  const statusParam = searchParams.get("status");
  const status = (statusParam ?? "") as
    | TrainingSessionStatus
    | "";
  const mine = searchParams.get("mine") === "1";
  const seriesFilter = Number(searchParams.get("training_series_id")) || null;
  const organisation = searchParams.get("organisation") ?? "";

  const [seriesOptions, setSeriesOptions] = useState<TrainingSeriesOption[]>([]);

  // Calendar days for the current view
  const days = useMemo(
    () =>
      navigationRange === "month"
        ? monthGridDays(cursor)
        : weekGridDays(cursor),
    [navigationRange, cursor],
  );

  // Calendar range filters. The training-only filters from the URL travel with
  // the range so the hook can pass them to the training-sessions request.
  const rangeFilters = useMemo(
    () => ({
      starts_at: toISODate(days[0]),
      ends_at: toISODate(addDays(days[days.length - 1], 1)),
      status: status || undefined,
      organisation: organisation || undefined,
      training_series_id: seriesFilter ?? undefined,
    }),
    [days, status, organisation, seriesFilter],
  );

  // *** Phase 5 Change: Use unified event hook ***
  const { calendarEvents: allCalendarEvents, loading, error, reload } = useCalendarEvents("all", rangeFilters);
  // ********************************************

  // The series catalogue feeds the series filter dropdown. If it is
  // unavailable (feature flag off, offline) the dropdown simply offers its
  // unfiltered option and the other filters keep working.
  useEffect(() => {
    let cancelled = false;
    api
      .trainingSeriesList({ per_page: 100 })
      .then((page) => {
        if (cancelled) return;
        setSeriesOptions(
          page.data.map((series) => ({
            value: series.id,
            label: `${series.training_template?.name ?? `Series #${series.id}`}${series.status === "stopped" ? " (stopped)" : ""}`,
          })),
        );
      })
      .catch(() => {
        if (!cancelled) setSeriesOptions([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // The list view groups events into calendar weeks (Monday–Sunday).
  // We need a unified grouping function for CalendarEventItem[]
  const weekGroups = useMemo(() => {
    const events = allCalendarEvents ?? [];
    // Reuse sessionsByWeek logic but adapt for CalendarEventItem
    const sorted = [...events].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    const groups = new Map<string, { key: string; start: Date; end: Date; label: string; events: CalendarEventItem[] }>();

    for (const event of sorted) {
      const start = new Date(event.startsAt);
      // Start of ISO week (Monday)
      const weekStart = new Date(start);
      weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
      weekStart.setHours(0, 0, 0, 0);
      const key = `${weekStart.getFullYear()}-${String(weekStart.getMonth() + 1).padStart(2, "0")}-${String(weekStart.getDate()).padStart(2, "0")}`;
      let group = groups.get(key);
      if (!group) {
        const end = new Date(weekStart);
        end.setDate(end.getDate() + 6);
        group = {
          key,
          start: weekStart,
          end,
          label: `${weekStart.toLocaleDateString("en-US", { month: "short", day: "numeric" })} - ${end.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`,
          events: [],
        };
        groups.set(key, group);
      }
      group.events.push(event);
    }

    return [...groups.values()].sort((a, b) => a.key.localeCompare(b.key));
  }, [allCalendarEvents]);

  const updateParams = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(patch).forEach(([key, value]) => {
      if (value === undefined || value === "") next.delete(key);
      else next.set(key, value);
    });
    setSearchParams(next);
  };

  const title =
    navigationRange === "month"
      ? cursor.toLocaleDateString("en-US", { month: "long", year: "numeric" })
      : `Week of ${cursor.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        })}`;

  const moveCursor = (offset: number) => {
    const next =
      navigationRange === "month"
        ? addMonths(cursor, offset)
        : addDays(cursor, offset * 7);
    updateParams({ cursor: toISODate(next) });
  };

  const retry = () => {
    reload();
  };

  return (
    <div className="page">
      <LibraryHero
        eyebrow="Coaching schedule"
        title="Training"
        description="The shared training schedule. Switch between the list and the calendar; select a session to open its details."
        highlights={[
          { icon: CalendarRange, label: "List or calendar" },
          { icon: LayoutTemplate, label: "Reusable templates" },
          { icon: Users, label: "Plan series" },
        ]}
        highlightsLabel="Training features"
        theme="library-hero--training"
        action={
          canManage && (
            <button
              type="button"
              className="admin-btn admin-btn-add"
              onClick={() => navigate("/training/new")}
            >
              <Plus size={16} /> New Training
            </button>
          )
        }
      />

      <div className="library-hero-toolbar">
        {canManage && (
          <>
            <button
              type="button"
              className="admin-btn"
              onClick={() => navigate("/training/templates")}
            >
              <LayoutTemplate size={16} /> Templates
            </button>
            <button
              type="button"
              className="admin-btn"
              onClick={() => navigate("/training/series")}
            >
              <CalendarRange size={16} /> Series
            </button>
          </>
        )}
      </div>

      <div className="training-page-content">
        <aside className="training-filters" aria-label="Training filters">
          <h2>Filters</h2>
          <TrainingFilterForm
            status={status}
            mine={mine}
            organisation={organisation}
            seriesOptions={seriesOptions}
            seriesFilter={seriesFilter}
            onChange={(patch) =>
              updateParams({
                status: "status" in patch ? patch.status || undefined : status || undefined,
                mine: "mine" in patch ? (patch.mine ? "1" : undefined) : mine ? "1" : undefined,
                organisation:
                  "organisation" in patch
                    ? patch.organisation || undefined
                    : organisation || undefined,
                training_series_id:
                  "training_series_id" in patch
                    ? patch.training_series_id != null
                      ? String(patch.training_series_id)
                      : undefined
                    : seriesFilter != null
                      ? String(seriesFilter)
                      : undefined,
              })
            }
            onReset={() =>
              updateParams({
                status: undefined,
                mine: undefined,
                organisation: undefined,
                training_series_id: undefined,
              })
            }
          />
        </aside>

        <main className="training-list-panel">
          <CalendarToolbar
            title={title}
            options={[
              { value: "list", label: "List", icon: List },
              { value: "calendar", label: "Calendar", icon: CalendarRange },
            ]}
            value={view}
            onChange={(nextView) =>
              updateParams({
                view: nextView === "calendar" ? "calendar" : undefined,
              })
            }
            tabsAriaLabel="Training view"
            onPrevious={() => moveCursor(-1)}
            onToday={() => updateParams({ cursor: toISODate(new Date()) })}
            onNext={() => moveCursor(1)}
            previousLabel={`Previous ${navigationRange}`}
            nextLabel={`Next ${navigationRange}`}
            className="training-directory-toolbar"
          >
            {view === "calendar" && (
              <CalendarToolbarTabs
                options={[
                  { value: "month", label: "Month" },
                  { value: "week", label: "Week" },
                ]}
                value={range}
                onChange={(nextRange: CalendarRange) =>
                  updateParams({
                    range: nextRange === "week" ? "week" : undefined,
                  })
                }
                ariaLabel="Calendar range"
                className="calendar-toolbar-range"
              />
            )}
          </CalendarToolbar>

          {error ? (
            <ErrorState error={error} onRetry={retry} />
          ) : loading && (allCalendarEvents?.length ?? 0) === 0 ? (
            <LoadingState />
          ) : (allCalendarEvents?.length ?? 0) === 0 ? (
            <EmptyState
              title="No training sessions"
              description={
                view === "calendar"
                  ? "Scheduled trainings for the visible dates will appear here."
                  : "Training sessions will appear here when scheduled."
              }
            />
          ) : view === "calendar" ? (
            <MonthAgendaCalendar
              cursor={cursor}
              events={allCalendarEvents ?? []}
              onCursorChange={(next) => updateParams({ cursor: toISODate(next) })}
              onDaySelect={(dateKey) => updateParams({ cursor: dateKey })}
              onViewAll={() => updateParams({ view: "list" })}
              selectedDateKey={undefined}
              eventTypeFilter="all"
              showAllEvents={false}
            />
          ) : (
            <GroupedWeekList
              groups={weekGroups}
              variant="training"
              getItems={(group) => group.events}
              renderItem={(event) => (
                <TrainingSessionCard
                  key={event.id}
                  session={event.source as TrainingSession}
                  onClick={() => navigate(event.href)}
                />
              )}
            />
          )}
        </main>
      </div>
    </div>
  );
}
