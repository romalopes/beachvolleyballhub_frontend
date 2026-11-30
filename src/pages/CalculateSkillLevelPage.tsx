import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Calculator, CheckCircle2 } from "lucide-react";
import { api, type Player, type SkillLevelSources } from "../api";
import PageHeader from "../components/PageHeader";
import EmptyState from "../components/EmptyState";

type SourceType = "AssessmentSession" | "RankingConsolidation";

interface SourceChoice {
  id: number;
  label: string;
  detail: string;
}

/**
 * Calculate a player's official skill level (IDENTITY-270).
 *
 * The authorised user picks a published source — an assessment session that
 * ranked the player, or a ranking consolidation that includes the player — and
 * the server derives the official level from that source's score. The
 * coach-entered `level` is never touched; only `official_skill_level*` fields
 * are written.
 */
export default function CalculateSkillLevelPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const playerId = Number(id);
  const validPlayerId = Number.isFinite(playerId);

  const [player, setPlayer] = useState<Player | null>(null);
  const [sources, setSources] = useState<SkillLevelSources | null>(null);
  const [selection, setSelection] = useState("");
  const [loading, setLoading] = useState(validPlayerId);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    level: string;
    score: number | null;
    calculatedAt: string | null;
  } | null>(null);

  useEffect(() => {
    if (!validPlayerId) return;
    let cancelled = false;
    (async () => {
      try {
        const [playerData, sourcesData] = await Promise.all([
          api.player(playerId),
          api.skillLevelSources(playerId),
        ]);
        if (cancelled) return;
        setPlayer(playerData);
        setSources(sourcesData);
      } catch (err) {
        if (!cancelled)
          setError(err instanceof Error ? err.message : "Failed to load data");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [playerId, validPlayerId]);

  /** Published sessions whose ranking includes this player. */
  const sessionChoices = useMemo<SourceChoice[]>(() => {
    return (sources?.assessment_sessions ?? []).map((s) => ({
      id: s.id,
      label: s.name || `Session #${s.id}`,
      detail: [s.scheduled_on, s.coach_name ?? s.coach_account_name]
        .filter(Boolean)
        .join(" · "),
    }));
  }, [sources]);

  /** Published consolidations whose frozen rows include this player. */
  const consolidationChoices = useMemo<SourceChoice[]>(() => {
    return (sources?.ranking_consolidations ?? []).map((c) => ({
      id: c.id,
      label: c.name || `Ranking #${c.id}`,
      detail: `${c.session_count} session${c.session_count === 1 ? "" : "s"}`,
    }));
  }, [sources]);

  /** The `Type:id` selection parsed back into a typed source reference. */
  const selected = useMemo(() => {
    if (!selection) return null;
    const [type, rawId] = selection.split(":");
    const id = Number(rawId);
    if (
      !Number.isFinite(id) ||
      (type !== "AssessmentSession" && type !== "RankingConsolidation")
    ) {
      return null;
    }
    return { type: type as SourceType, id };
  }, [selection]);

  const handleCalculate = async () => {
    if (!selected) return;
    setWorking(true);
    setError(null);
    try {
      const updated = await api.calculateSkillLevel(
        playerId,
        selected.type,
        selected.id,
      );
      setResult({
        level: updated.official_skill_level,
        score: updated.official_skill_level_score,
        calculatedAt: updated.official_skill_level_calculated_at,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Calculation failed");
    } finally {
      setWorking(false);
    }
  };


  const playerName =
    player?.display_name ||
    player?.full_name ||
    (player ? `Player #${player.id}` : "this player");

  if (!validPlayerId) {
    return (
      <div className="page">
        <EmptyState
          title="Player not found"
          description="The player id in the URL is not valid."
        />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="page">
        <div className="loading">Loading…</div>
      </div>
    );
  }

  return (
    <div className="page">
      <button
        className="back-link"
        onClick={() => navigate(`/players/${playerId}`)}
      >
        <ArrowLeft size={16} />
        Back to Player
      </button>

      <PageHeader
        title="Calculate Skill Level"
        description={`Derive ${playerName}'s official skill level from a published assessment source. The coach-entered level is left untouched.`}
      />

      {result && (
        <div className="card" style={{ marginBottom: "1.5rem" }}>
          <p style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <CheckCircle2 size={18} />
            <strong>Official skill level: {result.level}</strong>
          </p>
          {result.score !== null && (
            <p style={{ color: "var(--text-muted)" }}>
              Source score: {result.score}
            </p>
          )}
          {result.calculatedAt && (
            <p style={{ color: "var(--text-muted)" }}>
              Calculated at {new Date(result.calculatedAt).toLocaleString()}
            </p>
          )}
          <Link className="back-link" to={`/players/${playerId}`}>
            View player profile
          </Link>
        </div>
      )}

      {error && (
        <div className="error-banner" role="alert" style={{ marginBottom: "1rem" }}>
          {error}
        </div>
      )}

      {player?.official_skill_level && !result && (
        <p style={{ color: "var(--text-muted)", marginBottom: "1rem" }}>
          Current official skill level:{" "}
          <strong>{player.official_skill_level}</strong>
          {player.official_skill_level_calculated_at
            ? ` (calculated ${new Date(
                player.official_skill_level_calculated_at,
              ).toLocaleString()})`
            : ""}
        </p>
      )}

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Choose the published source</h2>
        {sessionChoices.length === 0 && consolidationChoices.length === 0 ? (
          <EmptyState
            title="No published sources for this player"
            description="Publish an assessment session that ranks this player, or a ranking consolidation that includes them, and come back."
          />
        ) : (
          <select
            aria-label="Published source"
            value={selection}
            onChange={(e) => setSelection(e.target.value)}
            disabled={working}
            style={{ width: "100%" }}
          >
            <option value="">Select a source…</option>
            {sessionChoices.length > 0 && (
              <optgroup label="Assessment sessions">
                {sessionChoices.map((choice) => (
                  <option
                    key={`session-${choice.id}`}
                    value={`AssessmentSession:${choice.id}`}
                  >
                    {choice.label}
                    {choice.detail ? ` — ${choice.detail}` : ""}
                  </option>
                ))}
              </optgroup>
            )}
            {consolidationChoices.length > 0 && (
              <optgroup label="Ranking consolidations">
                {consolidationChoices.map((choice) => (
                  <option
                    key={`ranking-${choice.id}`}
                    value={`RankingConsolidation:${choice.id}`}
                  >
                    {choice.label}
                    {choice.detail ? ` — ${choice.detail}` : ""}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        )}

        <div className="admin-actions-bar" style={{ marginTop: "1.5rem" }}>
          <button
            type="button"
            className="admin-btn admin-btn-add"
            onClick={handleCalculate}
            disabled={working || !selected}
          >
            <Calculator size={14} />
            {working ? "Calculating…" : "Calculate Skill Level"}
          </button>
        </div>
      </div>
    </div>
  );
}

