import { useMemo, useState } from "react";
import type { PortfolioEntry } from "../../api";
import EmptyState from "../EmptyState";

function formatDate(value?: string | null) {
  if (!value) return null;
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString(undefined, { year: "numeric", month: "short" });
}
function dateRange(entry: PortfolioEntry) {
  const start = formatDate(entry.starts_on);
  const end = entry.current ? "Present" : formatDate(entry.ends_on);
  return [start, end].filter(Boolean).join(" – ");
}

export function PortfolioTimeline({
  entries,
  role,
}: {
  entries: PortfolioEntry[];
  role: "player" | "coach";
}) {
  const [source, setSource] = useState<"all" | "official" | "self_reported">(
    "all",
  );
  const visible = useMemo(
    () =>
      source === "all"
        ? entries
        : entries.filter((entry) => entry.source === source),
    [entries, source],
  );

  return (
    <section
      className="portfolio-timeline"
      aria-label={`${role} sporting history`}
    >
      <div className="portfolio-timeline__heading">
        <div>
          <h2>{role === "player" ? "Player portfolio" : "Coach portfolio"}</h2>
          <p>{entries.length} visible records · official data is read-only</p>
        </div>
        <div className="portfolio-filters" aria-label="Filter by record source">
          {(["all", "official", "self_reported"] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={source === value}
              className={source === value ? "active" : ""}
              onClick={() => setSource(value)}
            >
              {value === "all"
                ? "All"
                : value === "official"
                  ? "Official"
                  : "Self-reported"}
            </button>
          ))}
        </div>
      </div>
      {!visible.length ? (
        <EmptyState
          title="No visible history in this filter"
          description="This does not mean there is no sporting experience; private and unshared records are excluded."
        />
      ) : (
        <ol className="portfolio-entry-list">
          {visible.map((entry) => (
            <li key={`${entry.source}-${entry.id}`} className="portfolio-entry">
              <div className="portfolio-entry__top">
                <span className="portfolio-kind">
                  {entry.kind.replaceAll("_", " ")}
                </span>
                <span
                  className={`provenance-badge provenance-badge--${entry.source}`}
                >
                  {entry.source === "official"
                    ? "Official BVBH record"
                    : "Self-reported — not official"}
                </span>
              </div>
              <h3>{entry.title}</h3>
              {entry.profile_name && (
                <p className="portfolio-profile-name">{entry.profile_name}</p>
              )}
              <div className="portfolio-entry__meta">
                {entry.role && <span>{entry.role}</span>}
                {entry.division_label && <span>{entry.division_label}</span>}
                {entry.result && <span>Result: {entry.result}</span>}
                {entry.status && <span>{entry.status}</span>}
                {entry.organisation_name && (
                  <span>{entry.organisation_name}</span>
                )}
              </div>
              {dateRange(entry) && <time>{dateRange(entry)}</time>}
              {entry.notes && <p>{entry.notes}</p>}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
