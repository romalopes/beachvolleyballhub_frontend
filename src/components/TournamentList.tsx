import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import TournamentCard from "./TournamentCard";
import { useTournaments } from "../hooks/useTournaments";
import type { Tournament, TournamentFilters } from "../api";
import LoadingState from "./LoadingState";
import ErrorState from "./ErrorState";
import EmptyState from "./EmptyState";
import GroupedWeekList from "./GroupedWeekList";
import { tournamentsByWeek } from "../utils/tournaments";

type TournamentListProps = {
  filter: "all" | "my";
  baseFilters: TournamentFilters;
  className?: string;
  /** Optional override: if provided, internal fetching is skipped and these tournaments are rendered instead. */
  tournaments?: Tournament[] | null;
  /** Group the tournaments into calendar weeks, the way the training list does. */
  groupByWeek?: boolean;
};

export default function TournamentList({
  filter,
  baseFilters,
  className = "",
  tournaments: propTournaments,
  groupByWeek = false,
}: TournamentListProps) {
  const navigate = useNavigate();
  
  // Only use the hook for fetching when propTournaments is NOT provided.
  // The hook is still called (rules of hooks) but disabled, so a parent that
  // supplies its own page of tournaments does not trigger a second, unfiltered
  // request in the background.
  const useInternalFetch = propTournaments === undefined;
  const { tournaments, loading, error, reload } = useTournaments(
    filter,
    baseFilters,
    useInternalFetch,
  );

  // If a parent supplies tournaments (e.g. admin with pagination), use those instead of fetching.
  const data = propTournaments ?? tournaments;

  const containerClass = filter === "my" ? "my-tournaments" : "tournament-list";
  const classNames = [containerClass, className].filter(Boolean).join(" ");

  const weekGroups = useMemo(
    () => (groupByWeek ? tournamentsByWeek(data ?? []) : []),
    [data, groupByWeek],
  );

  const renderCard = (tournament: Tournament) => (
    <TournamentCard
      key={tournament.id}
      tournament={tournament}
      onClick={() => navigate(`/tournaments/${tournament.slug}`)}
    />
  );

  // When propTournaments is provided, ignore internal loading/error states
  const isLoading = useInternalFetch ? loading : false;
  const isError = useInternalFetch ? error : null;

  return (
    <div className={classNames}>
      {isLoading ? (
        <LoadingState />
      ) : isError ? (
        <ErrorState error={isError} onRetry={reload} />
      ) : data && data.length > 0 ? (
        groupByWeek ? (
          <GroupedWeekList
            groups={weekGroups}
            variant="tournament"
            getItems={(group) => group.tournaments}
            renderItem={renderCard}
          />
        ) : (
          <div className="tournaments-grid">
            {data.map(renderCard)}
          </div>
        )
      ) : (
        <EmptyState
          title={
            filter === "my" ? "No tournaments yet" : "No tournaments found"
          }
          description={
            filter === "my"
              ? "You haven't marked any tournaments as yours."
              : "No tournaments match your filters."
          }
        />
      )}
    </div>
  );
}
