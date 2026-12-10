import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchAllTournamentPages, fetchAllTrainingSessions } from '../utils/tournaments';
import { api, type Tournament, type TournamentFilters } from '../api';
import { adaptTrainingSession, adaptTournament } from '../utils/calendarEvent';
import type { CalendarEventItem } from '../utils/calendarEvent';

export type TournamentFilter = 'all' | 'my';

export function useTournaments(filter: TournamentFilter, baseFilters: TournamentFilters) {
  const [tournaments, setTournaments] = useState<Tournament[] | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey(key => key + 1), []);

  // Create a stable key for the filters to prevent unnecessary re-fetches
  const filtersKey = useRef<string>('');

  useEffect(() => {
    const newKey = JSON.stringify({ filter, baseFilters });
    if (filtersKey.current === newKey && reloadKey === 0) return;
    filtersKey.current = newKey;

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
  }, [filter, baseFilters, reloadKey]);

  return { tournaments, loading, error, reload };
}

export function useCalendarEvents(
  filter: TournamentFilter,
  baseFilters: { starts_at: string; ends_at: string }
) {
  const [calendarEvents, setCalendarEvents] = useState<CalendarEventItem[] | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey(key => key + 1), []);

  // Use a ref to track the previous filters key for deduplication
  const filtersKey = useRef<string>('');

  useEffect(() => {
    const newKey = JSON.stringify({ filter, baseFilters });
    // Skip if filters haven't changed and no explicit reload requested
    if (filtersKey.current === newKey && reloadKey === 0) {
      return;
    }
    filtersKey.current = newKey;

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
        const tournamentFilters = { ...finalFilters };
        const trainingFilters = {
          ...finalFilters,
          starts_at_from: finalFilters.starts_at,
          starts_at_to: finalFilters.ends_at,
        };
        delete trainingFilters.starts_at;
        delete trainingFilters.ends_at;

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
