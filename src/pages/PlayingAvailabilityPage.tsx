// Playing Availability page (IDENTITY-293): schedule list, creation, the
// weekly grid, and the caller's own availability write/withdraw. The frontend
// mirrors the API's decisions (full, closed, lost last-place race) and never
// enforces them itself — every rejection message comes from the server.
import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import {
  playingAvailabilityApi,
  type PlayingScheduleInput,
  type PlayingScheduleSlot,
  type PlayingScheduleSummary,
  type PlayingScheduleWeekPayload,
} from "../api";
import { useAuth } from "../auth/AuthContext";
import EmptyState from "../components/EmptyState";
import LoadingState from "../components/LoadingState";
import WeeklyTimetableGrid from "../components/playingAvailability/WeeklyTimetableGrid";
import { slotKey } from "../components/playingAvailability/slotKey";
import ScheduleFullBanner from "../components/playingAvailability/ScheduleFullBanner";
import PlayingScheduleForm from "../components/playingAvailability/PlayingScheduleForm";

function mondayOf(date: Date): string {
  const day = date.getDay();
  const delta = day === 0 ? 6 : day - 1;
  const monday = new Date(date);
  monday.setDate(date.getDate() - delta);
  return monday.toISOString().slice(0, 10);
}

function shiftWeek(week: string, weeks: number): string {
  const date = new Date(`${week}T00:00:00`);
  date.setDate(date.getDate() + weeks * 7);
  return date.toISOString().slice(0, 10);
}

function weekRangeLabel(week: string): string {
  const start = new Date(`${week}T00:00:00`);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  const formatter = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });
  return `${formatter.format(start)} – ${formatter.format(end)}`;
}

export default function PlayingAvailabilityPage() {
  const { user } = useAuth();
  const params = useParams<{ orgSlugGroupSlug?: string; id?: string }>();
  const ownerType: "group" | "organisation" = window.location.pathname.startsWith("/organisations")
    ? "organisation"
    : "group";
  // Groups are addressed by their compound "orgSlug--groupSlug" slug.
  const ownerId = useMemo(() => {
    if (ownerType === "organisation") return params.id ?? null;
    const compound = params.orgSlugGroupSlug ?? "";
    const separator = compound.indexOf("--");
    return separator === -1 ? compound : compound.slice(separator + 2);
  }, [ownerType, params]);

  const [schedules, setSchedules] = useState<PlayingScheduleSummary[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [week, setWeek] = useState<string>(mondayOf(new Date()));
  const [payload, setPayload] = useState<PlayingScheduleWeekPayload | null>(null);
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const selected = schedules.find((schedule) => schedule.id === selectedId) ?? null;

  useEffect(() => {
    // Mirrors the established data-loading pattern (promise callbacks, no
    // synchronous setState in the effect body).
    const request =
      ownerType === "group"
        ? playingAvailabilityApi.listForGroup(ownerId ?? "")
        : playingAvailabilityApi.listForOrganisation(ownerId ?? "");
    request
      .then((list) => {
        setSchedules(list);
        setSelectedId((current) => current ?? list[0]?.id ?? null);
      })
      .catch((loadError: unknown) =>
        setError(loadError instanceof Error ? loadError.message : "Could not load schedules."))
      .finally(() => setLoading(false));
  }, [ownerId, ownerType]);

  const fetchWeek = useCallback(
    (scheduleId: number, targetWeek: string) =>
      playingAvailabilityApi
        .week(scheduleId, targetWeek)
        .then((next) => {
          setPayload(next);
          setWeek(next.week.start);
          setSelection(new Set(next.slots.filter((slot) => slot.mine).map(slotKey)));
          setError(null);
          return next;
        })
        .catch((weekError: unknown) => {
          setPayload(null);
          setError(weekError instanceof Error ? weekError.message : "Could not load the timetable.");
          return null;
        }),
    [],
  );

  useEffect(() => {
    if (selectedId) void fetchWeek(selectedId, week);
    // Week changes are driven by the navigation handlers; reloading on the
    // week state would double-fetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  // Presentational only — the API enforces closed/full rules itself.
  const readOnly = !payload || payload.status === "closed" || (payload.is_full && !payload.is_participant);

  function toggleSlot(slot: PlayingScheduleSlot) {
    if (readOnly) return;
    setSelection((current) => {
      const next = new Set(current);
      const key = slotKey(slot);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function saveSelection() {
    if (!payload || !selectedId) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    const slots = payload.slots
      .filter((slot) => selection.has(slotKey(slot)))
      .map((slot) => ({ slot_date: slot.slot_date, starts_at: slot.starts_at }));
    try {
      const next = await playingAvailabilityApi.setAvailability(selectedId, payload.week.start, slots);
      setPayload(next);
      setSelection(new Set(next.slots.filter((slot) => slot.mine).map(slotKey)));
      setNotice("Availability saved.");
    } catch (saveError) {
      // Full schedule or lost last-place race: show the server's reason and
      // refresh so the grid reflects who actually holds the places.
      setError(saveError instanceof Error ? saveError.message : "Could not save availability.");
      await fetchWeek(selectedId, week);
    } finally {
      setSaving(false);
    }
  }

  async function withdraw() {
    if (!payload || !selectedId) return;
    setSaving(true);
    setError(null);
    try {
      const next = await playingAvailabilityApi.withdrawAvailability(selectedId, payload.week.start);
      setPayload(next);
      setSelection(new Set());
      setNotice("Availability withdrawn for this week.");
    } catch (withdrawError) {
      setError(withdrawError instanceof Error ? withdrawError.message : "Could not withdraw availability.");
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(action: "close" | "reopen") {
    if (!selectedId || !payload) return;
    setSaving(true);
    try {
      const next =
        action === "close"
          ? await playingAvailabilityApi.close(selectedId)
          : await playingAvailabilityApi.reopen(selectedId);
      setPayload({ ...payload, ...next });
      setSchedules((current) => current.map((schedule) => (schedule.id === next.id ? { ...schedule, ...next } : schedule)));
      setNotice(action === "close" ? "Schedule closed." : "Schedule reopened.");
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : "Could not update the schedule.");
    } finally {
      setSaving(false);
    }
  }

  async function createSchedule(input: PlayingScheduleInput): Promise<PlayingScheduleSummary | null> {
    if (!ownerId) return null;
    setFormSubmitting(true);
    setFormError(null);
    try {
      const created =
        ownerType === "group"
          ? await playingAvailabilityApi.createForGroup(ownerId, input)
          : await playingAvailabilityApi.createForOrganisation(ownerId, input);
      setSchedules((current) => [...current, created]);
      setSelectedId(created.id);
      setShowForm(false);
      return created;
    } catch (createError) {
      setFormError(createError instanceof Error ? createError.message : "Could not create the schedule.");
      return null;
    } finally {
      setFormSubmitting(false);
    }
  }

  function navigateWeek(weeks: number) {
    if (!payload || !selectedId) return;
    const target = weeks === 0 ? mondayOf(new Date()) : shiftWeek(payload.week.start, weeks);
    setWeek(target);
    void fetchWeek(selectedId, target);
  }

  if (!user) {
    return (
      <div className="page-container">
        <EmptyState title="Sign in required" description="Sign in to view playing availability." />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="page-container">
        <LoadingState />
      </div>
    );
  }

  return (
    <div className="page-container">
      <header className="page-header">
        <h1>Playing availability</h1>
        <p className="pa-schedule-meta">
          Mark when you may be able to play. Availability is not a confirmed game.
        </p>
      </header>

      {error && (
        <div className="pa-banner" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="pa-banner pa-banner--info" role="status">
          {notice}
        </div>
      )}

      <section className="pa-schedule-list" aria-label="Schedules">
        {schedules.length === 0 ? (
          <EmptyState
            title="No schedules yet"
            description="Create the first availability timetable for this group or organisation."
          />
        ) : (
          schedules.map((schedule) => (
            <div key={schedule.id} className="pa-schedule-row">
              <span className="pa-schedule-title">{schedule.title}</span>
              <span className="pa-schedule-meta">
                {schedule.status_label} · {schedule.timezone} · {schedule.slot_minutes} min slots ·{" "}
                {schedule.participants_count}
                {schedule.max_participants ? ` / ${schedule.max_participants}` : ""} participants
              </span>
              <button
                type="button"
                className="admin-btn"
                onClick={() => {
                  setSelectedId(schedule.id);
                  setNotice(null);
                  setError(null);
                }}
              >
                {schedule.id === selectedId ? "Viewing" : "Open"}
              </button>
            </div>
          ))
        )}
        <div>
          <button type="button" className="admin-btn" onClick={() => setShowForm((open) => !open)}>
            {showForm ? "Cancel" : "New schedule"}
          </button>
        </div>
      </section>

      {showForm && (
        <PlayingScheduleForm
          ownerLabel={ownerType === "group" ? "this group" : "this organisation"}
          submitting={formSubmitting}
          error={formError}
          onCreate={createSchedule}
          onCreated={(created) => void fetchWeek(created.id, created.starts_on)}
        />
      )}

      {payload && selected && (
        <section aria-label="Weekly timetable">
          <div className="pa-toolbar">
            <button
              type="button"
              className="admin-btn"
              disabled={payload.week.start <= payload.starts_on}
              onClick={() => navigateWeek(-1)}
            >
              ← Previous week
            </button>
            <span className="pa-week-label">{weekRangeLabel(payload.week.start)}</span>
            <button type="button" className="admin-btn" onClick={() => navigateWeek(1)}>
              Next week →
            </button>
            <button type="button" className="admin-btn" onClick={() => navigateWeek(0)}>
              This week
            </button>
            <span className="pa-participants">
              {payload.participants_count}
              {payload.max_participants ? ` / ${payload.max_participants}` : ""} participants ·{" "}
              {payload.status_label}
            </span>
          </div>

          {payload.status === "closed" && (
            <div className="pa-banner" role="status">
              This schedule is closed. Results remain visible, but availability can no longer change.
            </div>
          )}
          <ScheduleFullBanner
            participantsCount={payload.participants_count}
            maxParticipants={payload.max_participants ?? 0}
            isParticipant={payload.is_participant}
          />

          <WeeklyTimetableGrid slots={payload.slots} disabled={readOnly || saving} onToggle={toggleSlot} />

          {!readOnly && (
            <div className="pa-toolbar">
              <button type="button" className="admin-btn" disabled={saving} onClick={() => void saveSelection()}>
                {saving ? "Saving…" : "Save availability"}
              </button>
              <button type="button" className="admin-btn" disabled={saving} onClick={() => void withdraw()}>
                Withdraw this week
              </button>
              {payload.can_edit && (
                <button
                  type="button"
                  className="admin-btn"
                  disabled={saving}
                  onClick={() => void changeStatus(payload.status === "open" ? "close" : "reopen")}
                >
                  {payload.status === "open" ? "Close schedule" : "Reopen schedule"}
                </button>
              )}
            </div>
          )}
          <p className="pa-schedule-meta">
            Tip: hover a slot to see who is available; the number shows how many players are available then.
          </p>
        </section>
      )}
    </div>
  );
}
