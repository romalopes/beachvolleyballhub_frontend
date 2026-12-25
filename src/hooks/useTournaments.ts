import { useCallback, useEffect, useState } from 'react';
import { fetchAllTournamentPages, fetchAllTrainingSessions } from '../utils/tournaments';
import { api, type Tournament, type TournamentFilters } from '../api';
import { adaptTrainingSession, adaptTournament } from '../utils/calendarEvent';
import type { CalendarEventItem } from '../utils/calendarEvent';

export type TournamentFilter = 'all' | 'my';

/**
 * Fetch a page of tournaments for the given filters.
 *
 * `enabled` lets a caller that already receives its data from a parent (see
 * TournamentList's `tournaments` prop) call the hook unconditionally — hooks
 * cannot be conditionally invoked — without firing a redundant, unfiltered
 * request in the background.
 */
export function useTournaments(
  filter: TournamentFilter,
  baseFilters: TournamentFilters,
  enabled = true,
) {
  const [tournaments, setTournaments] = useState<Tournament[] | null>(null);
  // When the parent supplies the data there is nothing to load, so the hook
  // starts (and stays) idle instead of flipping loading inside the effect.
  const [loading, setLoading] = useState<boolean>(enabled);
  const [error, setError] = useState<string | null>(null);

  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey(key => key + 1), []);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();

    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const filterObj = filter === 'my' ? { mine: true } : {};
        const finalFilters = { ...baseFilters, ...filterObj };
        const loaded = await fetchAllTournamentPages(finalFilters, controller.signal, api.tournaments);
        if (!controller.signal.aborted) setTournaments(loaded);
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : 'Failed to load tournaments');
        setTournaments([]);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    // The async loader owns request state; rerun when filters or retry change.
    void load();

    return () => controller.abort();
  }, [filter, baseFilters, reloadKey, enabled]);

  return { tournaments, loading, error, reload };
}

export function useCalendarEvents(
  filter: TournamentFilter,
  baseFilters: TournamentFilters & {
    starts_at: string;
    ends_at: string;
    /** Training-session-only filters from the page URL. Ignored by tournaments. */
    status?: string;
    organisation?: string;
    training_series_id?: number;
  }
) {
  const [calendarEvents, setCalendarEvents] = useState<CalendarEventItem[] | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey(key => key + 1), []);

  useEffect(() => {
    const controller = new AbortController();

    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const filterObj = filter === 'my' ? { mine: true } : {};
        const finalFilters = { ...baseFilters, ...filterObj };

        // Transform filters for each API:
        // - Tournaments: uses starts_at, ends_at (half-open overlap)
        // - Training sessions: uses starts_at_from, starts_at_to (start-date only)
        // The status/organisation/series filters only exist on the training
        // endpoint. `TournamentFilters` does not declare them, so the shared
        // keys are picked explicitly and the training-only ones never leak
        // into the tournament request.
        const tournamentFilters: TournamentFilters = {
          search: finalFilters.search,
          scope: finalFilters.scope,
          organisation_id: finalFilters.organisation_id,
          organisation_ids: finalFilters.organisation_ids,
          division_scheme: finalFilters.division_scheme,
          letter_levels: finalFilters.letter_levels,
          division_numbers: finalFilters.division_numbers,
          location: finalFilters.location,
          temporal_status: finalFilters.temporal_status,
          relationship: finalFilters.relationship,
          following_organisations: finalFilters.following_organisations,
          publication_state: finalFilters.publication_state,
          starts_at: finalFilters.starts_at,
          ends_at: finalFilters.ends_at,
        };
        if (finalFilters.mine !== undefined) tournamentFilters.mine = finalFilters.mine;
        const trainingFilters: {
          starts_at_from: string;
          starts_at_to: string;
          mine?: boolean;
          status?: string;
          organisation?: string;
          training_series_id?: number;
        } = {
          starts_at_from: finalFilters.starts_at,
          starts_at_to: finalFilters.ends_at,
        };
        if (finalFilters.mine !== undefined) trainingFilters.mine = finalFilters.mine;
        if (finalFilters.status) trainingFilters.status = finalFilters.status;
        if (finalFilters.organisation) trainingFilters.organisation = finalFilters.organisation;
        if (finalFilters.training_series_id !== undefined) {
          trainingFilters.training_series_id = finalFilters.training_series_id;
        }

        // Fetch both Tournaments and Training Sessions
        const [tournamentsResponse, trainingSessionsResponse] = await Promise.all([
          fetchAllTournamentPages(tournamentFilters, controller.signal, api.tournaments),
          fetchAllTrainingSessions(trainingFilters, controller.signal, api.trainingSessions),
        ]);

        const tournaments = tournamentsResponse || [];
        const trainingSessions = trainingSessionsResponse || [];

        // Normalize all events
        const normalizedEvents: CalendarEventItem[] = [
          ...tournaments.map(adaptTournament),
          ...trainingSessions.map(adaptTrainingSession),
        ];

        if (!controller.signal.aborted) {
          setCalendarEvents(normalizedEvents);
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : 'Failed to load calendar events');
        setCalendarEvents([]);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    void load();

    return () => controller.abort();
  }, [filter, baseFilters, reloadKey]);

  return { calendarEvents, loading, error, reload };
}
