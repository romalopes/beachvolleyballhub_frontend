import { useState } from "react";
import type { ChangeEvent } from "react";
import { AlertCircle, ShieldCheck } from "lucide-react";

type SkillLevelSourceToggleProps = {
  /** Which kind of source this is — only used for labels and test hooks. */
  sourceType: "AssessmentSession" | "RankingConsolidation";
  sourceId: number;
  sourceName: string;
  /** Current persisted value of `eligible_for_skill_level_calculation`. */
  eligible: boolean;
  /**
   * Persist the new value. Reject (throw) to leave the checkbox on its old
   * value: the checkbox is controlled, so a failed request reverts on its own
   * and the error is shown here.
   */
  onToggle: (eligible: boolean) => Promise<void>;
  /** True when the viewer may neither edit the draft nor toggle eligibility. */
  disabled?: boolean;
  /** Explains *why* the control is disabled, for screen readers and sight. */
  disabledReason?: string;
};

/**
 * IDENTITY-270: the eligibility switch for a skill-level calculation source.
 *
 * Toggling this changes only whether the source may be *selected* by a future
 * calculation. It never calculates anything and never touches a player's
 * recorded level — the helper text says so, because the checkbox sits next to
 * the "Calculate skill level" action and could otherwise read as a trigger.
 */
export default function SkillLevelSourceToggle({
  sourceType,
  sourceId,
  sourceName,
  eligible,
  onToggle,
  disabled = false,
  disabledReason,
}: SkillLevelSourceToggleProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fieldId = `skill-level-eligible-${sourceType.toLowerCase()}-${sourceId}`;
  const hintId = `${fieldId}-hint`;

  const handleChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const next = event.target.checked;
    if (next === eligible || saving) return;

    setSaving(true);
    setError(null);
    try {
      await onToggle(next);
    } catch (err) {
      // The checkbox stays on the persisted value; surface why the change failed.
      setError(err instanceof Error ? err.message : "Could not update eligibility.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-field skill-level-eligibility">
      <label htmlFor={fieldId} className="skill-level-eligibility-label">
        <input
          id={fieldId}
          type="checkbox"
          checked={eligible}
          onChange={(e) => void handleChange(e)}
          disabled={disabled || saving}
          aria-describedby={hintId}
          data-testid={`skill-level-eligible-${sourceType.toLowerCase()}-${sourceId}`}
        />
        <span>
          Available as a skill-level calculation source
          {saving ? " — saving…" : ""}
        </span>
        {eligible && (
          <span className="skill-level-eligibility-state" aria-hidden="true">
            <ShieldCheck size={14} />
          </span>
        )}
      </label>
      <p className="field-hint" id={hintId}>
        {disabled && disabledReason ? (
          disabledReason
        ) : (
          <>
            {`Marking "${sourceName}" eligible only makes it selectable when someone later
            calculates a player's skill level. It does not calculate anything now.`}
          </>
        )}
      </p>
      {error && (
        <p className="field-hint skill-level-eligibility-error" role="alert">
          <AlertCircle size={14} /> {error}
        </p>
      )}
    </div>
  );
}
