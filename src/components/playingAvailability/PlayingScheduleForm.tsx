// Creation form for a Playing Schedule (plan §3.2). The owner is decided by
// the route (a Group or an Organisation the caller is an active member of) —
// the API re-verifies it. The optional maximum-participants field accepts a
// blank value (unlimited) or a positive whole number, and the API — not this
// form — is what enforces it.
import { useState } from "react";
import type { FormEvent } from "react";
import type { PlayingScheduleInput, PlayingScheduleSummary } from "../../api";

interface PlayingScheduleFormProps {
  ownerLabel: string;
  submitting: boolean;
  error: string | null;
  onCreate: (input: PlayingScheduleInput) => Promise<PlayingScheduleSummary | null>;
  onCreated: (schedule: PlayingScheduleSummary) => void;
}

const SLOT_OPTIONS = [15, 30, 60, 120];

function nextMonday(): string {
  const now = new Date();
  const day = now.getDay(); // 0 = Sunday
  const delta = day === 1 ? 7 : (8 - day) % 7 || 7;
  const monday = new Date(now);
  monday.setDate(now.getDate() + delta);
  return monday.toISOString().slice(0, 10);
}

export default function PlayingScheduleForm({
  ownerLabel,
  submitting,
  error,
  onCreate,
  onCreated,
}: PlayingScheduleFormProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startsOn, setStartsOn] = useState(nextMonday());
  const [slotMinutes, setSlotMinutes] = useState(60);
  const [windowStart, setWindowStart] = useState("07:00");
  const [windowEnd, setWindowEnd] = useState("23:00");
  const [maxParticipants, setMaxParticipants] = useState("");

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsedMax = maxParticipants.trim() === "" ? null : Number(maxParticipants);
    const created = await onCreate({
      title,
      description: description || null,
      starts_on: startsOn,
      slot_minutes: slotMinutes,
      window_starts_at: windowStart,
      window_ends_at: windowEnd,
      max_participants: parsedMax,
    });
    if (created) {
      setTitle("");
      setDescription("");
      setMaxParticipants("");
      onCreated(created);
    }
  }

  return (
    <form className="pa-form" onSubmit={(event) => void handleSubmit(event)}>
      <h3>New playing availability schedule</h3>
      <p className="pa-schedule-meta">
        This creates a <strong>repeating weekly timetable</strong>: every week from the start date,
        members mark the slots they may be able to play. The daily window below applies to all
        seven days. For a one-off game, use the <em>Propose a game</em> tab instead.
      </p>
      <p className="pa-schedule-meta">Owner: {ownerLabel}</p>
      <div className="pa-form-row">
        <label>
          Title
          <input
            value={title}
            required
            maxLength={120}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="e.g. Tuesday night games"
          />
        </label>
        <label>
          First week (Monday)
          <input
            type="date"
            value={startsOn}
            required
            onChange={(event) => setStartsOn(event.target.value)}
          />
          <span className="pa-form-hint">When the weekly timetable begins — not a single day.</span>
        </label>
        <label>
          Slot length
          <select value={slotMinutes} onChange={(event) => setSlotMinutes(Number(event.target.value))}>
            {SLOT_OPTIONS.map((minutes) => (
              <option key={minutes} value={minutes}>
                {minutes} minutes
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="pa-form-row">
        <label>
          Day window starts
          <input type="time" value={windowStart} onChange={(event) => setWindowStart(event.target.value)} />
        </label>
        <label>
          Day window ends
          <input type="time" value={windowEnd} onChange={(event) => setWindowEnd(event.target.value)} />
        </label>
        <label>
          Max participants (blank = unlimited)
          <input
            type="number"
            min={1}
            value={maxParticipants}
            onChange={(event) => setMaxParticipants(event.target.value)}
            placeholder="unlimited"
          />
        </label>
      </div>
      <label>
        Description (optional)
        <textarea
          value={description}
          rows={2}
          maxLength={1000}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Anything members should know"
        />
      </label>
      {error && (
        <p className="pa-error" role="alert">
          {error}
        </p>
      )}
      <div>
        <button type="submit" className="admin-btn" disabled={submitting || title.trim() === ""}>
          {submitting ? "Creating…" : "Create schedule"}
        </button>
      </div>
    </form>
  );
}
