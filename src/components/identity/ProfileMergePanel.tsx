import { useEffect, useState } from "react";
import { api, type Coach, type Player, type MergeConflict } from "../../api";

type Kind = "player" | "coach";
type Candidate =
  | (Pick<Player, "id" | "full_name" | "display_name"> & {
      account_id: number | null;
    })
  | (Pick<Coach, "id" | "full_name" | "display_name"> & {
      account_id: number | null;
    });

interface Props {
  kind: Kind;
  sourceId: number;
  sourceName: string;
  onMerged: (canonicalId: number) => void;
  accountId?: number;
}

/** Explicit, reviewed same-type merge controls. The backend remains authoritative. */
export default function ProfileMergePanel({
  kind,
  sourceId,
  sourceName,
  onMerged,
  accountId,
}: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [targetId, setTargetId] = useState("");
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<MergeConflict[] | null>(null);
  /**
   * Resolution of merge conflicts, keyed by conflict type, then by the source
   * record's id: `{ "assessment_session_participants": { "12": "keep_source" } }`.
   * Sent to the merge endpoint verbatim (see api.mergePlayerProfile), so the
   * shape here must stay `Record<string, Record<string, string>>`.
   */
  const [resolutions, setResolutions] = useState<Record<string, Record<string, string>>>({});
  const [showingConflicts, setShowingConflicts] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const params = {
      q: query.trim() || undefined,
      status: "active" as const,
      include_private: true,
      include_duplicates: 1,
      page: 1,
      per_page: 100,
    };
    const request =
      kind === "player" ? api.players(params) : api.coaches(params);
    request
      .then((response) => {
        if (!cancelled) {
          setCandidates(
            response.data
              .filter(
                (profile) =>
                  profile.id !== sourceId &&
                  (accountId == null || profile.account?.id === accountId),
              )
              .map((profile) => ({
                id: profile.id,
                full_name: profile.full_name,
                display_name: profile.display_name,
                account_id: profile.account?.id ?? null,
              })),
          );
          setTargetId("");
        }
      })
      .catch((err: unknown) => {
        if (!cancelled)
          setError(
            err instanceof Error
              ? err.message
              : "Could not load active profiles.",
          );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [kind, open, query, sourceId, accountId]);

  const merge = async () => {
    const canonicalId = Number(targetId);
    if (!canonicalId || !reason.trim() || !confirmed) return;
    setWorking(true);
    setError(null);
    setConflicts(null);
    try {
      if (kind === "player")
        await api.mergePlayerProfile(sourceId, canonicalId, reason.trim(), resolutions);
      else await api.mergeCoachProfile(sourceId, canonicalId, reason.trim(), resolutions);
      onMerged(canonicalId);
      setOpen(false);
    } catch (err: unknown) {
      const apiErr = err as Error & {
        status?: number;
        conflicts?: MergeConflict[];
      };
      if (
        apiErr.status === 409 &&
        apiErr.conflicts &&
        apiErr.conflicts.length > 0
      ) {
        setConflicts(apiErr.conflicts);
        setShowingConflicts(true);
        setError(null);
      } else {
        setError(
          err instanceof Error
            ? err.message
            : "Profile merge was not completed.",
        );
      }
    } finally {
      setWorking(false);
    }
  };

  const setResolution = (
    conflictType: string,
    sessionId: string | number,
    action: string,
  ) => {
    setResolutions((prev) => ({
      ...prev,
      [conflictType]: { ...(prev[conflictType] ?? {}), [String(sessionId)]: action },
    }));
  };

  const clearResolutions = () => {
    setResolutions({});
    setConflicts(null);
    setShowingConflicts(false);
  };

  const hasUnresolvedConflicts = () => {
    if (!conflicts) return false;
    return conflicts.some((c) => {
      const typeResolutions = resolutions[c.type] || {};
      return c.details.some((d) => {
        const id = "session_id" in d ? d.session_id : d.consolidation_id;
        return !typeResolutions[String(id)];
      });
    });
  };

  return (
    <section className="detail-section profile-merge-panel">
      <h2>Merge duplicate profile</h2>
      {!open ? (
        <button
          type="button"
          className="admin-btn"
          onClick={() => {
            setLoading(true);
            setOpen(true);
            setError(null);
          }}
        >
          Choose a profile to merge into
        </button>
      ) : (
        <>
          <p>
            Merge <strong>{sourceName}</strong> into another active {kind}{" "}
            profile. The source record is retained as an archived redirect, and
            its profile history is moved where records can be safely combined.
            This cannot be undone here.
          </p>
          {error && (
            <div className="admin-error" role="alert">
              {error}
            </div>
          )}
          <label className="auth-field">
            Find active {kind} profiles
            <input
              aria-label={`Search ${kind} merge targets`}
              value={query}
              onChange={(event) => {
                setLoading(true);
                setQuery(event.target.value);
              }}
            />
          </label>
          <label className="auth-field">
            Merge into
            <select
              aria-label={`Merge ${kind} into`}
              value={targetId}
              onChange={(event) => {
                setTargetId(event.target.value);
                setConfirmed(false);
              }}
              disabled={loading || working}
            >
              <option value="">Choose a target profile</option>
              {candidates.map((profile) => (
                <option key={profile.id} value={profile.id}>
                  {profile.full_name ||
                    profile.display_name ||
                    `${kind} profile #${profile.id}`}{" "}
                  · #{profile.id}
                </option>
              ))}
            </select>
          </label>
          {loading && <p role="status">Loading active profiles…</p>}
          {!loading && candidates.length === 0 && (
            <p>No other active profiles match this search.</p>
          )}
          <label className="auth-field">
            Reason for merge
            <textarea
              aria-label="Reason for profile merge"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={2000}
            />
          </label>
          <label className="profile-merge-confirm">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(event) => setConfirmed(event.target.checked)}
            />{" "}
            I confirm the selected profile is the record to keep. The source
            will be archived and linked to it.
          </label>
          <div className="admin-form-actions">
            <button
              type="button"
              className="admin-btn admin-btn-remove"
              disabled={
                working || loading || !targetId || !reason.trim() || !confirmed
              }
              onClick={() => void merge()}
            >
              {working ? "Merging…" : "Confirm merge"}
            </button>
            <button
              type="button"
              className="admin-btn"
              disabled={working}
              onClick={() => setOpen(false)}
            >
              Cancel
            </button>
          </div>
        </>
      )}
      {showingConflicts && conflicts && (
        <div
          className="admin-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Resolve merge conflicts"
        >
          <div className="admin-modal">
            <h2>Resolve merge conflicts</h2>
            <p>
              The merge is blocked because both profiles are referenced in the
              same sessions. Choose how to resolve each conflict:
            </p>
            {conflicts.map((conflict) => {
              const autoResolved = conflict.auto_resolved;
              const typeLabel =
                {
                  training_session_participants:
                    "Training session participants",
                  assessment_session_participants:
                    "Assessment session participants",
                  ranking_consolidation_rows: "Ranking consolidation rows",
                  player_coaches: "Player-coach relationships",
                }[conflict.type] ?? conflict.type;
              return (
                <div key={conflict.type} className="conflict-group">
                  <h3>
                    {typeLabel}
                    {autoResolved && (
                      <span className="tag tag--info">Auto-resolved</span>
                    )}
                  </h3>
                  <p className="conflict-description">
                    {autoResolved
                      ? "Different inclusion statuses — both records will be kept."
                      : "Same inclusion status — choose which record to keep."}
                  </p>
                  <ul className="conflict-list">
                    {conflict.details.map((detail) => {
                      const id =
                        "session_id" in detail
                          ? detail.session_id
                          : detail.consolidation_id;
                      const name =
                        "session_name" in detail
                          ? detail.session_name
                          : detail.consolidation_name;
                      const existing = resolutions[conflict.type]?.[String(id)];
                      return (
                        <li key={id} className="conflict-item">
                          <div className="conflict-item-info">
                            <strong>{name}</strong>
                            {"source_inclusion" in detail &&
                              "canonical_inclusion" in detail && (
                                <span className="related-item-meta">
                                  Source: {detail.source_inclusion} · Canonical:{" "}
                                  {detail.canonical_inclusion}
                                </span>
                              )}
                          </div>
                          <div className="conflict-item-actions">
                            {autoResolved ? (
                              <span className="tag tag--info">
                                Will keep both
                              </span>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  className={`admin-btn admin-btn-sm ${existing === "keep_canonical" ? "admin-btn--active" : ""}`}
                                  onClick={() =>
                                    setResolution(
                                      conflict.type,
                                      id,
                                      "keep_canonical",
                                    )
                                  }
                                >
                                  Keep canonical's record
                                </button>
                                <button
                                  type="button"
                                  className={`admin-btn admin-btn-sm ${existing === "keep_source" ? "admin-btn--active" : ""}`}
                                  onClick={() =>
                                    setResolution(
                                      conflict.type,
                                      id,
                                      "keep_source",
                                    )
                                  }
                                >
                                  Keep source's record
                                </button>
                                {conflict.type ===
                                  "assessment_session_participants" && (
                                  <button
                                    type="button"
                                    className={`admin-btn admin-btn-sm ${existing === "make_excluded" ? "admin-btn--active" : ""}`}
                                    onClick={() =>
                                      setResolution(
                                        conflict.type,
                                        id,
                                        "make_excluded",
                                      )
                                    }
                                  >
                                    Make source excluded
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
            <div className="admin-form-actions">
              <button
                type="button"
                className="admin-btn"
                disabled={working || hasUnresolvedConflicts()}
                onClick={clearResolutions}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-btn admin-btn-remove"
                disabled={working || hasUnresolvedConflicts()}
                onClick={() => {
                  setShowingConflicts(false);
                  void merge();
                }}
              >
                {working ? "Resolving…" : "Resolve and retry merge"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
