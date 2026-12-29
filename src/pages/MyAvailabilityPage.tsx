// "My availability" hub (IDENTITY-293 follow-up): a Doodle-style list of every
// group and organisation the account belongs to, with the selected owner's
// availability board mounted beside it. One page answers "where can I play
// this week?" across all of the caller's memberships instead of one page per
// group. The boards themselves are the same AvailabilityBoard the per-owner
// pages mount — no second scheduling implementation.
import { useEffect, useState } from "react";
import { api, playingAvailabilityApi, type Group, type Organisation, type PaginatedResponse, type PlayingScheduleSummary } from "../api";
import { useAuth } from "../auth/AuthContext";
import EmptyState from "../components/EmptyState";
import LoadingState from "../components/LoadingState";
import AvailabilityBoard from "../components/playingAvailability/AvailabilityBoard";
import ProposalsPanel from "../components/playingAvailability/ProposalsPanel";

type AvailabilityOwner = {
  key: string;
  ownerType: "group" | "organisation";
  ownerId: string;
  name: string;
  schedules: PlayingScheduleSummary[];
};

/** First owner with an open schedule wins; otherwise the first owner at all. */
function pickDefaultOwner(owners: AvailabilityOwner[]): string | null {
  const withOpen = owners.find((owner) => owner.schedules.some((s) => s.status === "open"));
  return (withOpen ?? owners[0])?.key ?? null;
}

export default function MyAvailabilityPage() {
  const { user } = useAuth();
  const [owners, setOwners] = useState<AvailabilityOwner[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  // Two lenses on the same membership list: one-off game proposals (Doodle)
  // and the recurring weekly grid (When2Meet-style overlap discovery).
  const [tab, setTab] = useState<"proposals" | "grid">("proposals");

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    // Memberships first, then each owner's schedules in parallel. A failing
    // owner (e.g. a 404 for a membership the board disallows) must not sink
    // the whole hub, so every schedule fetch is settled independently.
    Promise.all([
      api.groups({ mine: true, status: "active" }).catch(() => []),
      api.organisations("active", undefined, false, true).catch(() => []),
    ])
      .then(async ([groups, organisations]) => {
        // Both catalogue answers carry { data, meta }. Normalise either shape so
        // the hub is robust whichever convention an endpoint follows.
        const groupList: Group[] = Array.isArray(groups)
          ? (groups as Group[])
          : ((groups as PaginatedResponse<Group>).data ?? []);
        const organisationList: Organisation[] = Array.isArray(organisations)
          ? (organisations as Organisation[])
          : ((organisations as PaginatedResponse<Organisation>).data ?? []);
        const candidates = [
          ...groupList.map((group) => ({
            key: `group:${group.id}`,
            ownerType: "group" as const,
            ownerId: String(group.id),
            name: group.name,
          })),
          ...organisationList.map((organisation) => ({
            key: `organisation:${organisation.id}`,
            ownerType: "organisation" as const,
            ownerId: String(organisation.id),
            name: organisation.name,
          })),
        ];
        const settled = await Promise.allSettled(
          candidates.map((candidate) =>
            candidate.ownerType === "group"
              ? playingAvailabilityApi.listForGroup(candidate.ownerId)
              : playingAvailabilityApi.listForOrganisation(candidate.ownerId),
          ),
        );
        const resolved: AvailabilityOwner[] = candidates.map((candidate, index) => ({
          ...candidate,
          schedules: settled[index].status === "fulfilled" ? settled[index].value : [],
        }));
        if (cancelled) return;
        setOwners(resolved);
        setSelectedKey(pickDefaultOwner(resolved));
      })
      .catch((hubError: unknown) => {
        if (cancelled) return;
        setLoadError(
          hubError instanceof Error
            ? hubError.message
            : "Could not load your groups and organisations.",
        );
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  if (!user) {
    return (
      <div className="page-container">
        <EmptyState title="Sign in required" description="Sign in to see your availability boards." />
      </div>
    );
  }

  const selected = owners?.find((owner) => owner.key === selectedKey) ?? null;

  return (
    <div className="page-container">
      <header className="page-header">
        <h1>My availability</h1>
        <p className="pa-schedule-meta">
          Pick a group or organisation, then mark when you may be able to play. Availability is not
          a confirmed game.
        </p>
      </header>

      {loadError && (
        <div className="pa-banner" role="alert">
          {loadError}
        </div>
      )}

      {owners === null ? (
        <LoadingState />
      ) : owners.length === 0 ? (
        <EmptyState
          title="Nothing to show yet"
          description="Once you join a group or organisation, its availability board appears here."
        />
      ) : (
        <div className="pa-hub">
          <nav className="pa-hub__aside" aria-label="Your groups and organisations">
            {owners.map((owner) => {
              const openCount = owner.schedules.filter((s) => s.status === "open").length;
              return (
                <button
                  key={owner.key}
                  type="button"
                  className={`pa-hub__owner${owner.key === selectedKey ? " pa-hub__owner--selected" : ""}`}
                  aria-pressed={owner.key === selectedKey}
                  onClick={() => setSelectedKey(owner.key)}
                >
                  <span className="pa-hub__owner-name">{owner.name}</span>
                  <span className="pa-hub__owner-meta">
                    <span className="pa-hub__type-badge">
                      {owner.ownerType === "group" ? "Group" : "Organisation"}
                    </span>
                    {owner.schedules.length > 0 && (
                      <span>
                        {owner.schedules.length} schedule{owner.schedules.length === 1 ? "" : "s"}
                        {openCount > 0 ? ` · ${openCount} open` : ""}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </nav>
          <div className="pa-hub__board">
            {selected && (
              <>
                <div className="pa-tabs" role="tablist" aria-label="Availability view">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === "proposals"}
                    className={`pa-tab${tab === "proposals" ? " pa-tab--active" : ""}`}
                    onClick={() => setTab("proposals")}
                  >
                    Propose a game
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === "grid"}
                    className={`pa-tab${tab === "grid" ? " pa-tab--active" : ""}`}
                    onClick={() => setTab("grid")}
                  >
                    Weekly grid
                  </button>
                </div>
                {tab === "proposals" ? (
                  <ProposalsPanel
                    key={`proposals-${selected.key}`}
                    ownerType={selected.ownerType}
                    ownerId={selected.ownerId}
                    ownerLabel={selected.name}
                  />
                ) : (
                  <AvailabilityBoard
                    key={`grid-${selected.key}`}
                    ownerType={selected.ownerType}
                    ownerId={selected.ownerId}
                    ownerLabel={selected.name}
                  />
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}