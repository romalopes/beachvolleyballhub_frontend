import type { AssessmentSessionVisibility } from "../../api";

interface VisibilityBadgeProps {
  visibility: AssessmentSessionVisibility;
  size?: "sm" | "md" | "lg";
  showLabel?: boolean;
}

const visibilityLabels: Record<AssessmentSessionVisibility, string> = {
  public: "Public",
  unlisted: "Unlisted",
  internal: "Internal",
  private: "Private",
};


/*
 * Badge for an assessment session visibility.
 *
 * The previous version returned Tailwind utility classes (text-green-700,
 * bg-green-100, rounded-full, ...) - the project ships no Tailwind, so every
 * badge rendered unstyled. The semantic class below maps each visibility to a
 * theme-aware chip defined in App.css.
 */
export function VisibilityBadge({
  visibility,
  size = "md",
  showLabel = true,
}: VisibilityBadgeProps) {
  const label = visibilityLabels[visibility];
  if (label === undefined) return null;

  return (
    <span
      className={["visibility-badge", "visibility-badge--" + visibility, "visibility-badge--" + size].join(" ")}
      title={label}
    >
      {showLabel && <span>{label}</span>}
    </span>
  );
}

export function VisibilityIcon({ visibility }: { visibility: AssessmentSessionVisibility }) {
  const label = visibilityLabels[visibility];
  if (label === undefined) return null;
  return (
    <span
      className={"visibility-badge__icon visibility-badge__icon--" + visibility}
      aria-hidden="true"
    />
  );
}
