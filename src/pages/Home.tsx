import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  api,
  type Discipline,
  type Drill,
  type Skill,
  type Tournament,
  type TrainingSession,
  type WeatherResponse,
  type PeopleAccountSummary,
} from "../api";
import {
  Building2,
  CalendarDays,
  ClipboardList,
  Dumbbell,
  PlayCircle,
  Target,
  Trophy,
  FileText,
  ArrowRight,
  Search,
  UserPlus,
  UserCheck,
} from "lucide-react";
import HomeLocationPanel from "../components/locations/HomeLocationPanel";
import PlacesToPlay from "../components/home/PlacesToPlay";
import NearbyLocations from "../components/home/NearbyLocations";
import WeatherWidget from "../components/weather/WeatherWidget";
import MonthAgendaCalendar from "../components/calendar/MonthAgendaCalendar";
import AnalysisCard from "../components/home/AnalysisCard";
import { AccountCard } from "../components/social/AccountCard";
import { SocialSection } from "../components/social/SocialSection";
import { adaptTrainingSession, adaptTournament } from "../utils/calendarEvent";
import type { CalendarEventItem } from "../utils/calendarEvent";
import {
  addDays,
  monthGridDays,
  toISODate,
  weekGridDays,
} from "../utils/calendar";
import { fetchAllTournamentPages, isAbortError } from "../utils/tournaments";
import { WEATHER_PREFERENCE_CHANGED_EVENT } from "../utils/weatherAdvisorPreferences";
import { useAuth } from "../auth/AuthContext";
import { writeAppearanceLocation } from "../theme/appearanceLocation";

interface IpLocation {
  status: string;
  lat?: number;
  lon?: number;
  city?: string;
  country?: string;
  message?: string;
}

interface DetectedLocation {
  lat: number;
  lon: number;
  city: string | null;
  country: string | null;
  source: "browser" | "ip";
}

type WeatherRequest =
  | { key: string; status: "success"; data: WeatherResponse }
  | { key: string; status: "error"; message: string };

type AgendaRange = "month" | "week";

/** Radius of the agenda's "Within 25 km" location filter, in kilometres. */
const LOCAL_EVENT_RADIUS_KM = 25;

/** The agenda's server-side radius filter, spread into both event queries. */
type AgendaRadiusFilter = {
  latitude?: number;
  longitude?: number;
  radius_km?: number;
};

/**
 * Stable empty filter. Returning this shared object rather than a fresh `{}`
 * keeps an inactive location filter from changing identity, which would refetch
 * the agenda as soon as the detected location arrives.
 */
const NO_RADIUS_FILTER: AgendaRadiusFilter = {};

type LocalEventRadius = "all" | "25km";

const FALLBACK_VENUE: DetectedLocation = {
  lat: -33.919655,
  lon: 151.258574,
  city: null,
  country: null,
  source: "ip",
};

const sections = [
  {
    title: "Skills",
    path: "/skills",
    icon: Target,
    description:
      "Browse all beach volleyball skills organised by discipline. Each skill includes descriptions and related drills.",
  },
  {
    title: "Drills",
    path: "/drills",
    icon: Dumbbell,
    description:
      "Search and filter drills by difficulty, training stage, and player range. Each drill links to the skills it develops.",
  },
  {
    title: "Videos",
    path: "/videos",
    icon: PlayCircle,
    description:
      "Watch skill demonstrations, drill walkthroughs, and training footage from the video library.",
  },
  {
    title: "Training",
    path: "/training",
    icon: ClipboardList,
    description:
      "View training sessions that combine multiple drills and skills into structured practice plans.",
  },
  {
    title: "Schedule",
    path: "/schedule",
    icon: CalendarDays,
    description:
      "See upcoming training sessions and plan your practice calendar.",
  },
  {
    title: "Tournaments",
    path: "/tournaments",
    icon: Trophy,
    description:
      "Browse upcoming tournaments near you and across the country. Each tournament shows divisions, participants, and results.",
  },
  {
    title: "Organisations",
    path: "/organisations",
    icon: Building2,
    description:
      "Browse volleyball organisations across Australia. View details, locations, and upcoming events for each club.",
  },
  {
    title: "Analysis",
    path: "/analyses",
    icon: FileText,
    description:
      "Review past match and player analysis reports or order a new analysis for your team.",
  },
  {
    title: "Assessment sessions",
    path: "/assessment-sessions",
    icon: CalendarDays,
    description:
      "Record and review player skill assessment sessions to track progress and identify areas for improvement.",
  },
  {
    path: "/ranking-consolidations",
    title: "Ranking consolidations",
    icon: Trophy,
    description:
      "View consolidated player rankings compiled from tournament results and assessment sessions.",
  },
  {
    path: "/assessment-definitions",
    title: "Assessment definitions",
    icon: ClipboardList,
    description:
      "Manage the assessment disciplines and weightings used to evaluate player skills consistently.",
  },
];

export default function Home() {
  const [disciplines, setDisciplines] = useState<Discipline[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [drills, setDrills] = useState<Drill[]>([]);
  const [loading, setLoading] = useState(true);
  const [trainingSessions, setTrainingSessions] = useState<TrainingSession[]>(
    [],
  );
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [showMyTournaments] = useState(false);
  const [showMyTraining] = useState(false);
  const [localEventRadius, setLocalEventRadius] =
    useState<LocalEventRadius>("all");
  const [agendaRange, setAgendaRange] = useState<AgendaRange>("month");
  const [agendaCursor, setAgendaCursor] = useState(() => new Date());
  const [detectedLocation, setDetectedLocation] =
    useState<DetectedLocation | null>(null);
  const [locationLoading, setLocationLoading] = useState(true);
  const [weatherRequest, setWeatherRequest] = useState<WeatherRequest | null>(
    null,
  );
  const [weatherPreferenceRevision, setWeatherPreferenceRevision] = useState(0);
  const [locationSearch, setLocationSearch] = useState("");
  const [searchedLocation, setSearchedLocation] = useState<string | null>(null);
  const [searchedCoords, setSearchedCoords] = useState<{
    lat: number;
    lon: number;
  } | null>(null);
  const [searchCoordsError, setSearchCoordsError] = useState<string | null>(
    null,
  );

  // Social state
  const { user } = useAuth();
  const isAuthenticated = !!user;
  const [friends, setFriends] = useState<PeopleAccountSummary[]>([]);
  const [friendsLoading, setFriendsLoading] = useState(false);
  const [friendsError, setFriendsError] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<PeopleAccountSummary[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [suggestionsError, setSuggestionsError] = useState<string | null>(null);
  const [pendingRequestsCount, setPendingRequestsCount] = useState<
    number | null
  >(null);
  const [pendingRequestsLoading, setPendingRequestsLoading] = useState(false);
  const [peopleSearchQuery, setPeopleSearchQuery] = useState("");
  const [peopleSearchResults, setPeopleSearchResults] = useState<
    PeopleAccountSummary[]
  >([]);
  const [peopleSearchLoading, setPeopleSearchLoading] = useState(false);
  const [peopleSearchError, setPeopleSearchError] = useState<string | null>(
    null,
  );

  const agendaDays = useMemo(
    () =>
      agendaRange === "month"
        ? monthGridDays(agendaCursor)
        : weekGridDays(agendaCursor),
    [agendaCursor, agendaRange],
  );
  const agendaRangeStart = toISODate(agendaDays[0]);
  const agendaRangeEnd = toISODate(
    addDays(agendaDays[agendaDays.length - 1], 1),
  );

  useEffect(() => {
    const refreshAssessment = () =>
      setWeatherPreferenceRevision((revision) => revision + 1);
    window.addEventListener(
      WEATHER_PREFERENCE_CHANGED_EVENT,
      refreshAssessment,
    );
    return () =>
      window.removeEventListener(
        WEATHER_PREFERENCE_CHANGED_EVENT,
        refreshAssessment,
      );
  }, []);

  useEffect(() => {
    Promise.all([api.disciplines(), api.skills(), api.drills()])
      .then(([cats, sks, drs]) => {
        setDisciplines(cats);
        setSkills(sks);
        setDrills(drs);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  // Fetch friends preview (max 8)
  useEffect(() => {
    if (!isAuthenticated) return;

    let cancelled = false;
    setFriendsLoading(true);
    setFriendsError(null);

    api
      .getFriendships({ page: 1, per_page: 8 })
      .then((response) => {
        if (cancelled) return;
        // Transform FriendshipSummary to PeopleAccountSummary
        const friendAccounts = response.data.map((friendship) => {
          const other = friendship.viewer_is_requester
            ? friendship.recipient
            : friendship.requester;
          return {
            ...other,
            roles: [], // We don't have role info from friendships endpoint
            location: null,
            relationship_state: {
              is_friend: true,
              friendship_status: "accepted",
              pending_friendship: null,
              is_following: false,
              is_followed_by: false,
              is_blocked: false,
              has_blocked_viewer: false,
              can_send_friend_request: false,
            },
          };
        });
        setFriends(friendAccounts);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const message =
          err instanceof Error ? err.message : "Failed to load friends";
        setFriendsError(message);
        console.error("Unable to load friends:", err);
      })
      .finally(() => {
        if (!cancelled) setFriendsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  // Fetch friends-of-friends suggestions (max 5)
  //
  // A transient failure (the API restarting, a dropped connection, a reseed
  // truncating the tables) must not leave the section stuck on "API Error:
  // 500" until the next full page load. The fetch is retryable, the section
  // offers a "Try again" button, and one automatic retry heals the common case
  // without the reader doing anything.
  const suggestionsRetried = useRef(false);

  const fetchSuggestions = useCallback(() => {
    if (!isAuthenticated) return;

    setSuggestionsLoading(true);
    setSuggestionsError(null);

    api
      .getPeopleSuggestions({ per_page: 5 })
      .then((response) => {
        setSuggestions(response.data);
      })
      .catch((err: unknown) => {
        const status = (err as { status?: number } | null)?.status;
        setSuggestionsError(
          typeof status === "number" && status >= 500
            ? "We couldn't load suggestions right now. Please try again."
            : err instanceof Error
              ? err.message
              : "Failed to load suggestions",
        );
        console.error("Unable to load suggestions:", err);
      })
      .finally(() => {
        setSuggestionsLoading(false);
      });
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return;

    fetchSuggestions();
  }, [fetchSuggestions]);

  // One automatic retry. The manual "Try again" button is the way out if even
  // that fails; the guard keeps a permanent failure from looping.
  useEffect(() => {
    if (!suggestionsError || suggestionsRetried.current) return;

    suggestionsRetried.current = true;
    const timer = window.setTimeout(() => {
      setSuggestionsError(null);
      fetchSuggestions();
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [suggestionsError, fetchSuggestions]);

  const retrySuggestions = useCallback(() => {
    suggestionsRetried.current = false;
    setSuggestionsError(null);
    fetchSuggestions();
  }, [fetchSuggestions]);

  // Fetch pending friend requests count
  useEffect(() => {
    if (!isAuthenticated) return;

    let cancelled = false;
    setPendingRequestsLoading(true);

    api
      .getPendingFriendRequestCount()
      .then((response) => {
        if (cancelled) return;
        setPendingRequestsCount(response.count);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        console.error("Unable to load pending requests count:", err);
        setPendingRequestsCount(0);
      })
      .finally(() => {
        if (!cancelled) setPendingRequestsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  // The location filter measures from the same point the weather panel uses:
  // the searched location when there is one, otherwise the detected location,
  // otherwise the featured venue. While a search is still geocoding there is no
  // point to measure from, so the filter waits for the coordinates rather than
  // silently matching nothing.
  const agendaRadiusFilter = useMemo<AgendaRadiusFilter>(() => {
    if (localEventRadius !== "25km") return NO_RADIUS_FILTER;

    const target =
      searchedLocation !== null
        ? searchedCoords
        : (detectedLocation ?? FALLBACK_VENUE);

    return target === null
      ? NO_RADIUS_FILTER
      : {
          latitude: target.lat,
          longitude: target.lon,
          radius_km: LOCAL_EVENT_RADIUS_KM,
        };
  }, [detectedLocation, localEventRadius, searchedCoords, searchedLocation]);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    Promise.all([
      api.trainingSessions({
        starts_at_from: agendaRangeStart,
        starts_at_to: agendaRangeEnd,
        status: "scheduled",
        mine: showMyTraining,
        ...agendaRadiusFilter,
      }),
      fetchAllTournamentPages(
        {
          publication_state: "active",
          mine: showMyTournaments,
          starts_at: agendaRangeStart,
          ends_at: agendaRangeEnd,
          ...agendaRadiusFilter,
        },
        controller.signal,
        api.tournaments,
      ),
    ])
      .then(([sessions, upcomingTournaments]) => {
        if (cancelled) return;
        setTrainingSessions(sessions);
        setTournaments(upcomingTournaments);
      })
      .catch((error: unknown) => {
        if (cancelled || isAbortError(error)) return;
        console.error("Unable to load upcoming events:", error);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [
    agendaRangeEnd,
    agendaRangeStart,
    agendaRadiusFilter,
    showMyTraining,
    showMyTournaments,
  ]);

  useEffect(() => {
    const weatherLocation =
      searchedLocation !== null
        ? searchedCoords
        : (detectedLocation ?? FALLBACK_VENUE);
    if (!weatherLocation) return;

    const controller = new AbortController();
    const requestKey = `${weatherLocation.lat},${weatherLocation.lon}`;

    api
      .weather(weatherLocation.lat, weatherLocation.lon, controller.signal)
      .then((data) =>
        setWeatherRequest({ key: requestKey, status: "success", data }),
      )
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError")
          return;
        setWeatherRequest({
          key: requestKey,
          status: "error",
          message:
            error instanceof Error
              ? error.message
              : "Unable to load the forecast.",
        });
      });

    return () => controller.abort();
  }, [
    detectedLocation,
    searchedLocation,
    searchedCoords,
    weatherPreferenceRevision,
  ]);

  useEffect(() => {
    let cancelled = false;

    const detectBrowserLocation = (): Promise<DetectedLocation> => {
      return new Promise((resolve, reject) => {
        if (!navigator.geolocation) {
          reject(new Error("Geolocation is not supported by your browser."));
          return;
        }
        const timeoutId = setTimeout(() => {
          reject(new Error("Location request timed out."));
        }, 10000);
        navigator.geolocation.getCurrentPosition(
          (position) => {
            clearTimeout(timeoutId);
            resolve({
              lat: position.coords.latitude,
              lon: position.coords.longitude,
              city: null,
              country: null,
              source: "browser",
            });
          },
          (error) => {
            clearTimeout(timeoutId);
            reject(error);
          },
          { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
        );
      });
    };

    const detectIpLocation = (): Promise<DetectedLocation> => {
      return fetch("https://extreme-ip-lookup.com/json/")
        .then((response) => response.json())
        .then((data: IpLocation) => {
          if (
            data.status === "success" &&
            data.lat != null &&
            data.lon != null
          ) {
            return {
              lat: data.lat,
              lon: data.lon,
              city: data.city ?? null,
              country: data.country ?? null,
              source: "ip",
            };
          }
          throw new Error(
            data.message ??
              "IP location lookup returned no usable coordinates.",
          );
        });
    };

    const runDetection = async () => {
      try {
        const loc = await detectBrowserLocation();
        if (!cancelled) {
          setDetectedLocation(loc);
        }
      } catch (browserError) {
        console.warn("Browser geolocation failed:", browserError);
        try {
          const loc = await detectIpLocation();
          if (!cancelled) {
            setDetectedLocation(loc);
          }
        } catch (ipError) {
          // IP lookup failed — silently fall back to featured venue (Coogee Beach).
          // The feature venue is used as the default location when both browser
          // geolocation and IP lookup are unavailable (e.g., blocked by ad blocker,
          // network restriction, etc.).
          if (!cancelled) {
            console.debug(
              "IP geolocation failed, using featured venue:",
              ipError,
            );
          }
        }
      } finally {
        if (!cancelled) {
          setLocationLoading(false);
        }
      }
    };

    runDetection();
    return () => {
      cancelled = true;
    };
  }, []);

  // Publish the location Home has already resolved so the Automatic appearance
  // preference can compute sunrise/sunset without initiating any new
  // geolocation request. Only real detections are published (not the fallback
  // venue), and a cleared detection clears the shared value.
  useEffect(() => {
    if (!detectedLocation) return;
    writeAppearanceLocation({
      lat: detectedLocation.lat,
      lon: detectedLocation.lon,
    });
  }, [detectedLocation]);

  if (loading) return <div className="loading">Loading...</div>;

  const venue = detectedLocation ?? FALLBACK_VENUE;
  const effectiveCoordinates =
    searchedLocation !== null
      ? searchedCoords
      : (detectedLocation ?? FALLBACK_VENUE);
  const weatherKey = effectiveCoordinates
    ? `${effectiveCoordinates.lat},${effectiveCoordinates.lon}`
    : null;
  const weatherLoading =
    weatherKey !== null && weatherRequest?.key !== weatherKey;
  const searchCoordsPending =
    weatherKey === null && searchedLocation !== null && !searchCoordsError;
  const weatherLocationName =
    searchedLocation !== null
      ? searchedLocation
      : detectedLocation?.city
        ? [detectedLocation.city, detectedLocation.country]
            .filter(Boolean)
            .join(", ")
        : "Coogee Beach, Sydney";
  const weather =
    weatherRequest?.key === weatherKey && weatherRequest.status === "success"
      ? weatherRequest.data
      : null;
  const weatherError =
    weatherRequest?.key === weatherKey && weatherRequest.status === "error"
      ? weatherRequest.message
      : null;
  const showingSearchedLocation = searchedLocation !== null;
  const detectedLocationName = detectedLocation?.city
    ? [detectedLocation.city, detectedLocation.country]
        .filter(Boolean)
        .join(", ")
    : venue.lat === FALLBACK_VENUE.lat && venue.lon === FALLBACK_VENUE.lon
      ? "Coogee Beach"
      : "Your location";
  const detectedLocationQuery = detectedLocation?.city
    ? [detectedLocation.city, detectedLocation.country]
        .filter(Boolean)
        .join(", ")
    : venue.lat === FALLBACK_VENUE.lat && venue.lon === FALLBACK_VENUE.lon
      ? "Coogee Beach, Sydney, NSW, Australia"
      : `${venue.lat},${venue.lon}`;
  const locationHeading = showingSearchedLocation
    ? "Location Search"
    : detectedLocation
      ? "Near You"
      : "Featured Venue";
  const locationDescription = searchedLocation
    ? `Showing Google Maps results for ${searchedLocation}.`
    : detectedLocation?.source === "ip" && detectedLocation.city
      ? `Train near ${detectedLocation.city}, ${detectedLocation.country}.`
      : detectedLocation?.source === "browser"
        ? `Your current location (${venue.lat.toFixed(4)}, ${venue.lon.toFixed(4)}).`
        : "Train at Coogee Beach, one of Sydney’s iconic beach volleyball spots.";

  const handleLocationSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = locationSearch.trim();
    if (!query) return;

    setSearchedLocation(query);
    setSearchedCoords(null);
    setSearchCoordsError(null);

    api
      .geocode(query)
      .then((result) =>
        setSearchedCoords({ lat: result.latitude, lon: result.longitude }),
      )
      .catch((error: unknown) => {
        setSearchCoordsError(
          error instanceof Error
            ? error.message
            : "Unable to find that location.",
        );
      });
  };

  const useDetectedLocation = () => {
    setLocationSearch("");
    setSearchedLocation(null);
    setSearchedCoords(null);
    setSearchCoordsError(null);
  };

  const handlePeopleSearch = async (query: string) => {
    const trimmed = query.trim();
    setPeopleSearchQuery(trimmed);
    if (trimmed.length < 2) {
      setPeopleSearchResults([]);
      setPeopleSearchError(null);
      return;
    }

    setPeopleSearchLoading(true);
    setPeopleSearchError(null);

    try {
      const response = await api.searchPeople({ q: trimmed });
      setPeopleSearchResults(response.data);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Search failed";
      setPeopleSearchError(message);
      setPeopleSearchResults([]);
    } finally {
      setPeopleSearchLoading(false);
    }
  };

  const handlePeopleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = peopleSearchQuery.trim();
    if (query.length >= 2) {
      // Navigate to full people page with search query
      window.location.href = `/people?q=${encodeURIComponent(query)}`;
    }
  };

  return (
    <div className="page">
      <section className="home-hero">
        <h1>BEACH VOLLEYBALL HUB</h1>
      </section>
      <section className="home-location">
        <div className="home-location-content">
          <HomeLocationPanel
            heading={locationHeading}
            searchValue={locationSearch}
            onSearchValueChange={setLocationSearch}
            onSearch={handleLocationSearch}
            showUseMyLocation={showingSearchedLocation}
            onUseMyLocation={useDetectedLocation}
            loading={locationLoading && !showingSearchedLocation}
            description={locationDescription}
            mapName={searchedLocation ?? detectedLocationName}
            mapLatitude={showingSearchedLocation ? null : venue.lat}
            mapLongitude={showingSearchedLocation ? null : venue.lon}
            mapQuery={searchedLocation ?? detectedLocationQuery}
          />
          <WeatherWidget
            weather={weather}
            loading={weatherLoading}
            error={weatherError}
            findingLocation={searchCoordsPending}
            searchError={
              searchCoordsError && searchedLocation !== null
                ? searchCoordsError
                : null
            }
            locationName={weatherLocationName}
          />

          {/* {effectiveCoordinates && (
            <>
              <PlacesToPlay
                latitude={effectiveCoordinates.lat}
                longitude={effectiveCoordinates.lon}
              />
              <NearbyLocations
                latitude={effectiveCoordinates.lat}
                longitude={effectiveCoordinates.lon}
              />
            </>
          )} */}
          {/* <AnalysisCard /> */}
        </div>
      </section>
      <section>
        <AnalysisCard />
      </section>
      <section>
        {effectiveCoordinates && (
          <PlacesToPlay
            latitude={effectiveCoordinates.lat}
            longitude={effectiveCoordinates.lon}
          />
        )}
      </section>
      <section>
        {effectiveCoordinates && (
          <NearbyLocations
            latitude={effectiveCoordinates.lat}
            longitude={effectiveCoordinates.lon}
          />
        )}
      </section>

      {/* People & Connections Social Section */}
      <section className="home-social" aria-labelledby="social-heading">
        <h2 id="social-heading" className="home-social__title">
          People & Connections
        </h2>
        <div className="home-social__grid">
          {/* My Friends */}
          <SocialSection
            title="My Friends"
            total={friends.length}
            loading={friendsLoading}
            error={friendsError}
            emptyMessage="No friends yet"
            emptyAction={
              <Link to="/people" className="btn btn-primary btn-sm">
                <UserPlus size={14} aria-hidden="true" />
                <span>Find People</span>
              </Link>
            }
            seeAllHref="/friends"
            seeAllLabel="See all"
            maxItems={8}
            items={friends.map((friend) => (
              <AccountCard
                key={friend.id}
                account={friend}
                compact
                showAction={false}
              />
            ))}
            skeletonRows={4}
          />

          {/* People You May Know */}
          <SocialSection
            title="People You May Know"
            total={suggestions.length}
            loading={suggestionsLoading}
            error={suggestionsError}
            onRetry={retrySuggestions}
            emptyMessage={
              friends.length === 0
                ? "Add friends to get suggestions"
                : "No suggestions at this time"
            }
            emptyAction={
              friends.length === 0 ? (
                <Link to="/people" className="btn btn-primary btn-sm">
                  <UserPlus size={14} aria-hidden="true" />
                  <span>Find People</span>
                </Link>
              ) : null
            }
            seeAllHref="/people"
            seeAllLabel="See all"
            maxItems={5}
            items={suggestions.map((suggestion) => (
              <AccountCard
                key={suggestion.id}
                account={suggestion}
                compact
                showMutualFriends
                showAction
                onAction={(person) =>
                  setSuggestions((current) =>
                    current.filter((row) => row.id !== person.id),
                  )
                }
              />
            ))}
            skeletonRows={3}
          />

          {/* Find People Search */}
          <div className="home-social__search-section">
            <h3 className="home-social__search-title">Find People</h3>
            <form
              onSubmit={handlePeopleSearchSubmit}
              className="home-social__search-form"
            >
              <div className="home-social__search-input-wrapper">
                <Search
                  size={18}
                  aria-hidden="true"
                  className="home-social__search-icon"
                />
                <input
                  type="search"
                  placeholder="Search by name or username…"
                  value={peopleSearchQuery}
                  onChange={(e) => handlePeopleSearch(e.target.value)}
                  className="home-social__search-input"
                  aria-label="Search people"
                />
                {peopleSearchLoading && (
                  <span
                    className="home-social__search-spinner"
                    aria-hidden="true"
                  />
                )}
              </div>
            </form>
            {peopleSearchResults.length > 0 && (
              <div className="home-social__search-results">
                {peopleSearchResults.map((person) => (
                  <AccountCard
                    key={person.id}
                    account={person}
                    compact
                    showAction
                  />
                ))}
              </div>
            )}
            {peopleSearchError && (
              <p className="home-social__search-error" role="alert">
                {peopleSearchError}
              </p>
            )}
            <Link to="/people" className="home-social__search-link">
              <UserPlus size={14} aria-hidden="true" />
              <span>Browse all people</span>
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>

          {/* Friend Requests Preview */}
          {isAuthenticated && (
            <div className="home-social__requests-section">
              <h3 className="home-social__requests-title">
                Friend Requests
                {pendingRequestsLoading ? (
                  <span
                    className="home-social__requests-spinner"
                    aria-hidden="true"
                  />
                ) : pendingRequestsCount !== null &&
                  pendingRequestsCount > 0 ? (
                  <span className="home-social__requests-badge">
                    {pendingRequestsCount}
                  </span>
                ) : null}
              </h3>
              {pendingRequestsCount !== null && pendingRequestsCount > 0 ? (
                <Link
                  to="/friend-requests"
                  className="btn btn-primary btn-sm home-social__requests-link"
                >
                  <UserCheck size={14} aria-hidden="true" />
                  <span>
                    {pendingRequestsCount} pending request
                    {pendingRequestsCount !== 1 ? "s" : ""}
                  </span>
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              ) : (
                <p className="home-social__requests-empty">
                  No pending requests
                </p>
              )}
            </div>
          )}
        </div>
      </section>

      <section className="home-sections">
        <MonthAgendaCalendar
          className="month-agenda-calendar--fullwidth"
          cursor={agendaCursor}
          onCursorChange={setAgendaCursor}
          events={
            [
              ...trainingSessions.map(adaptTrainingSession),
              ...tournaments.map(adaptTournament),
            ] as CalendarEventItem[]
          }
          onDaySelect={(dateKey) => {
            // Update cursor to the selected date
            const newCursor = new Date(dateKey + "T00:00:00");
            setAgendaCursor(newCursor);
          }}
          onViewAll={() => {
            // Navigate to combined schedule view
            // Could open a modal or navigate to schedule page
          }}
          onRangeChange={(range) => setAgendaRange(range)}
          showMyTournaments={showMyTournaments}
          showMyTraining={showMyTraining}
          localEventRadius={localEventRadius}
          onLocalEventRadiusChange={setLocalEventRadius}
          range={agendaRange}
        />
      </section>
      <section className="home-stats">
        <div className="home-stat">
          <span className="home-stat-value">{disciplines.length}</span>
          <span className="home-stat-label">Disciplines</span>
        </div>
        <div className="home-stat">
          <span className="home-stat-value">{skills.length}</span>
          <span className="home-stat-label">Skills</span>
        </div>
        <div className="home-stat">
          <span className="home-stat-value">{drills.length}</span>
          <span className="home-stat-label">Drills</span>
        </div>
      </section>

      <section className="home-sections">
        {sections.map((section) => {
          const Icon = section.icon;
          return (
            <Link
              key={section.path}
              to={section.path}
              className="home-section-card"
            >
              <div className="home-section-card-header">
                <Icon className="home-section-card-icon" size={20} />
                <h3>{section.title}</h3>
              </div>
              <p>{section.description}</p>
              <span className="home-section-link">
                Explore {section.title} <ArrowRight size={14} />
              </span>
            </Link>
          );
        })}
      </section>
    </div>
  );
}
