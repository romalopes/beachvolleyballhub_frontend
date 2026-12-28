// The "Propose a game" panel (Playing Availability Phase 2): Doodle-style
// one-off proposals with tri-state answers, mounted beside the weekly grid on
// the hub. Every rule (cap, cancelled) is enforced by the API — this panel
// only mirrors what the server answers and shows its rejection wording.
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  playingProposalsApi,
  type PlayingProposal,
  type PlayingProposalResponseValue,
} from "../../api";
import { useAuth } from "../../auth/AuthContext";
import EmptyState from "../EmptyState";
import LoadingState from "../LoadingState";

export type ProposalsPanelProps = {
  ownerType: "group" | "organisation";
  ownerId: string;
  ownerLabel?: string;
};

function formatSlot(proposal: PlayingProposal): string {
  const start = new Date(proposal.starts_at);
  const end = new Date(proposal.ends_at);
  const day = start.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  const time = `${start.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })} – ${end.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}`;
  return `${day} · ${time}`;
}

const RESPONSE_LABELS: Record<PlayingProposalResponseValue, string> = {
  can_play: "Can play",
  maybe: "Maybe",
  cant_play: "Can't play",
};

export default function ProposalsPanel({ ownerType, ownerId, ownerLabel }: ProposalsPanelProps) {
  const { user } = useAuth();
  const [proposals, setProposals] = useState<PlayingProposal[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);

  useEffect(() => {
    if (!ownerId) {
      setProposals([]);
      return;
    }
    const request =
      ownerType === "group"
        ? playingProposalsApi.listForGroup(ownerId)
        : playingProposalsApi.listForOrganisation(ownerId);
    request
      .then((list) => {
        setProposals(list);
        setError(null);
      })
      .catch((loadError: unknown) =>
        setError(loadError instanceof Error ? loadError.message : "Could not load proposals."));
  }, [ownerId, ownerType]);

  const replaceProposal = useCallback((next: PlayingProposal) => {
    setProposals((current) =>
      (current ?? []).map((proposal) => (proposal.id === next.id ? next : proposal)),
    );
  }, []);

  const respond = useCallback(
    async (proposal: PlayingProposal, response: PlayingProposalResponseValue) => {
      setSavingId(proposal.id);
      setError(null);
      setNotice(null);
      try {
        replaceProposal(await playingProposalsApi.setResponse(proposal.id, response));
        setNotice("Response saved.");
      } catch (respondError) {
        // proposal_full and friends: the server's wording is the product.
        setError(respondError instanceof Error ? respondError.message : "Could not save the response.");
      } finally {
        setSavingId(null);
      }
    },
    [replaceProposal],
  );

  const withdraw = useCallback(
    async (proposal: PlayingProposal) => {
      setSavingId(proposal.id);
      setError(null);
      setNotice(null);
      try {
        replaceProposal(await playingProposalsApi.withdrawResponse(proposal.id));
        setNotice("Response withdrawn.");
      } catch (withdrawError) {
        setError(withdrawError instanceof Error ? withdrawError.message : "Could not withdraw the response.");
      } finally {
        setSavingId(null);
      }
    },
    [replaceProposal],
  );

  const cancel = useCallback(
    async (proposal: PlayingProposal) => {
      setSavingId(proposal.id);
      setError(null);
      try {
        replaceProposal(await playingProposalsApi.cancel(proposal.id));
        setNotice("Proposal cancelled.");
      } catch (cancelError) {
        setError(cancelError instanceof Error ? cancelError.message : "Could not cancel the proposal.");
      } finally {
        setSavingId(null);
      }
    },
    [replaceProposal],
  );

  async function create(input: {
    title: string;
    date: string;
    startTime: string;
    endTime: string;
    locationText: string;
    maxPlayers: string;
    description: string;
  }): Promise<boolean> {
    if (!ownerId) return false;
    setError(null);
    const payload = {
      title: input.title,
      description: input.description || null,
      location_text: input.locationText || null,
      starts_at: new Date(`${input.date}T${input.startTime}`).toISOString(),
      ends_at: new Date(`${input.date}T${input.endTime}`).toISOString(),
      max_players: input.maxPlayers.trim() === "" ? null : Number(input.maxPlayers),
    };
    try {
      const created =
        ownerType === "group"
          ? await playingProposalsApi.createForGroup(ownerId, payload)
          : await playingProposalsApi.createForOrganisation(ownerId, payload);
      setProposals((current) =>
        [...(current ?? []), created].sort((a, b) => a.starts_at.localeCompare(b.starts_at)),
      );
      setShowForm(false);
      setNotice("Proposal created.");
      return true;
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Could not create the proposal.");
      return false;
    }
  }

  if (!user) {
    return <EmptyState title="Sign in required" description="Sign in to see game proposals." />;
  }

  if (proposals === null) {
    return <LoadingState />;
  }

  return (
    <>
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

      <section className="pa-schedule-list" aria-label="Game proposals">
        <div>
          <button type="button" className="admin-btn" onClick={() => setShowForm((open) => !open)}>
            {showForm ? "Cancel" : "Propose a game"}
          </button>
        </div>

        {showForm && (
          <ProposeForm
            ownerLabel={ownerLabel ?? (ownerType === "group" ? "this group" : "this organisation")}
            submitting={savingId !== null}
            onCreate={create}
          />
        )}

        {proposals.length === 0 ? (
          <EmptyState
            title="No proposals yet"
            description="Propose a day and time to play — members can then say whether they are in."
          />
        ) : (
          proposals.map((proposal) => (
            <div key={proposal.id} className="pa-proposal">
              <div className="pa-proposal__head">
                <span className="pa-schedule-title">{proposal.title}</span>
                <span
                  className={`pa-hub__type-badge${proposal.status === "cancelled" ? " pa-proposal__badge--cancelled" : ""}`}
                >
                  {proposal.status_label}
                </span>
              </div>
              <div className="pa-proposal__slot">{formatSlot(proposal)}</div>
              {proposal.location_text && (
                <div className="pa-proposal__meta">📍 {proposal.location_text}</div>
              )}
              {proposal.description && <p className="pa-proposal__meta">{proposal.description}</p>}

              <div className="pa-proposal__counts">
                <strong>
                  {proposal.can_play_count}
                  {proposal.max_players ? ` / ${proposal.max_players}` : ""} can play
                </strong>
                <span>
                  {" "}
                  · {proposal.maybe_count} maybe · {proposal.cant_play_count} can't
                </span>
                {proposal.is_full && proposal.my_response !== "can_play" && (
                  <span className="pa-proposal__full"> · Full — all places are taken</span>
                )}
              </div>

              {proposal.status === "open" && (
                <div className="pa-proposal__actions" role="group" aria-label="Your response">
                  {(["can_play", "maybe", "cant_play"] as const).map((value) => (
                    <button
                      key={value}
                      type="button"
                      className={`admin-btn${proposal.my_response === value ? " pa-proposal__btn--active" : ""}`}
                      disabled={savingId === proposal.id}
                      aria-pressed={proposal.my_response === value}
                      onClick={() => void respond(proposal, value)}
                    >
                      {RESPONSE_LABELS[value]}
                    </button>
                  ))}
                  {proposal.my_response && (
                    <button
                      type="button"
                      className="admin-btn"
                      disabled={savingId === proposal.id}
                      onClick={() => void withdraw(proposal)}
                    >
                      Withdraw response
                    </button>
                  )}
                  {proposal.can_edit && (
                    <button
                      type="button"
                      className="admin-btn"
                      disabled={savingId === proposal.id}
                      onClick={() => void cancel(proposal)}
                    >
                      Cancel proposal
                    </button>
                  )}
                </div>
              )}

              <div className="pa-proposal__rosters">
                {(["can_play", "maybe", "cant_play"] as const).map((key) =>
                  proposal.rosters[key].length > 0 ? (
                    <p key={key} className="pa-schedule-meta">
                      <strong>{RESPONSE_LABELS[key]}:</strong>{" "}
                      {proposal.rosters[key].map((entry) => entry.name).join(", ")}
                    </p>
                  ) : null,
                )}
              </div>
            </div>
          ))
        )}
      </section>
    </>
  );
}

function ProposeForm({
  ownerLabel,
  submitting,
  onCreate,
}: {
  ownerLabel: string;
  submitting: boolean;
  onCreate: (input: {
    title: string;
    date: string;
    startTime: string;
    endTime: string;
    locationText: string;
    maxPlayers: string;
    description: string;
  }) => Promise<boolean>;
}) {
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState("18:00");
  const [endTime, setEndTime] = useState("20:00");
  const [locationText, setLocationText] = useState("");
  const [maxPlayers, setMaxPlayers] = useState("");
  const [description, setDescription] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (endTime <= startTime) {
      setFormError("The end time must be after the start time.");
      return;
    }
    setFormError(null);
    const ok = await onCreate({ title, date, startTime, endTime, locationText, maxPlayers, description });
    if (ok) {
      setTitle("");
      setLocationText("");
      setMaxPlayers("");
      setDescription("");
    }
  }

  return (
    <form className="pa-form" onSubmit={(event) => void handleSubmit(event)}>
      <h3>Propose a game</h3>
      <p className="pa-schedule-meta">Owner: {ownerLabel}</p>
      <div className="pa-form-row">
        <label>
          Title
          <input
            value={title}
            required
            maxLength={120}
            placeholder="e.g. Saturday 9am at Brighton"
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
        <label>
          Date
          <input type="date" value={date} required onChange={(event) => setDate(event.target.value)} />
        </label>
      </div>
      <div className="pa-form-row">
        <label>
          Starts
          <input type="time" value={startTime} required onChange={(event) => setStartTime(event.target.value)} />
        </label>
        <label>
          Ends
          <input type="time" value={endTime} required onChange={(event) => setEndTime(event.target.value)} />
        </label>
        <label>
          Max players (blank = unlimited)
          <input
            type="number"
            min={1}
            value={maxPlayers}
            placeholder="unlimited"
            onChange={(event) => setMaxPlayers(event.target.value)}
          />
        </label>
      </div>
      <label>
        Location
        <input
          value={locationText}
          maxLength={120}
          placeholder="e.g. Brighton Beach, north end"
          onChange={(event) => setLocationText(event.target.value)}
        />
      </label>
      <label>
        Description (optional)
        <textarea
          value={description}
          rows={2}
          maxLength={1000}
          onChange={(event) => setDescription(event.target.value)}
        />
      </label>
      {formError && (
        <p className="pa-error" role="alert">
          {formError}
        </p>
      )}
      <div>
        <button type="submit" className="admin-btn" disabled={submitting || title.trim() === ""}>
          {submitting ? "Creating…" : "Create proposal"}
        </button>
      </div>
    </form>
  );
}