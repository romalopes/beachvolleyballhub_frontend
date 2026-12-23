import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { api, type Location, type WeatherResponse, type Group } from "../api";
import { useAuth } from "../auth/AuthContext";
import {
  ArrowLeft,
  MapPin,
  ShieldCheck,
  AlertCircle,
  Archive,
  Building2,
  Users,
} from "lucide-react";
import LocationMap from "../components/locations/LocationMap";
import LibraryHero from "../components/LibraryHero";
import WeatherWidget from "../components/weather/WeatherWidget";

export default function LocationDetail() {
  const { slug } = useParams<{ slug: string }>();
  const { user } = useAuth();
  const [result, setResult] = useState<{
    slug: string | null;
    location: Location | null;
    error: string | null;
  }>({ slug: null, location: null, error: null });
  const [weather, setWeather] = useState<WeatherResponse | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [groupsLoading, setGroupsLoading] = useState(false);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    api
      .location(slug)
      .then((loaded) => {
        if (!cancelled) setResult({ slug, location: loaded, error: null });
      })
      .catch((requestError: Error) => {
        if (!cancelled) {
          setResult({ slug, location: null, error: requestError.message });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const loading = Boolean(slug) && result.slug !== slug;
  const location = result.slug === slug ? result.location : null;
  const error = result.slug === slug ? result.error : null;

  // Fetch weather data when location is loaded
  useEffect(() => {
    let cancelled = false;
    let timeoutId: ReturnType<typeof setTimeout>;

    if (
      !location ||
      location.latitude === null ||
      location.longitude === null
    ) {
      // Set state asynchronously to avoid synchronous state update in effect
      timeoutId = setTimeout(() => {
        if (!cancelled) {
          setWeather(null);
          setWeatherError(null);
        }
      }, 0);
      return;
    }
    const lat = location.latitude;
    const lon = location.longitude;
    if (lat === null || lon === null) {
      // Set state asynchronously to avoid synchronous state update in effect
      timeoutId = setTimeout(() => {
        if (!cancelled) {
          setWeather(null);
          setWeatherError(null);
        }
      }, 0);
      return;
    }
    // Set loading state asynchronously to avoid synchronous state update in effect
    timeoutId = setTimeout(() => {
      if (!cancelled) setWeatherLoading(true);
    }, 0);
    api
      .weather(lat as number, lon as number)
      .then((weatherData) => {
        if (!cancelled) {
          setWeather(weatherData);
          setWeatherLoading(false);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setWeatherLoading(false);
          setWeatherError(
            error instanceof Error ? error.message : "Failed to load weather",
          );
        }
      });
    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
    };
  }, [location?.latitude, location?.longitude, location?.slug]);

  // Fetch independent groups (no organisation) that have this location as default
  useEffect(() => {
    if (!location) return;
    let cancelled = false;
    // Set loading state asynchronously to avoid synchronous state update in effect
    const timeoutId = setTimeout(() => {
      if (!cancelled) setGroupsLoading(true);
    }, 0);
    api
      .groups({ status: "active" })
      .then((response) => {
        if (!cancelled) {
          const allGroups = response.data ?? [];
          const independentGroups = allGroups.filter(
            (g) =>
              g.default_location?.id === location.id &&
              g.organisation === null
          );
          setGroups(independentGroups);
          setGroupsLoading(false);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setGroupsLoading(false);
          console.error("Failed to load groups:", error);
        }
      });
    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
    };
  }, [location?.id]);

  if (loading) return <div className="loading">Loading...</div>;

  if (!slug || error || !location) {
    return (
      <div className="page">
        <h2>Location not found</h2>
        <p>{error ?? `The location "${slug ?? ""}" could not be found.`}</p>
        <Link to="/locations" className="admin-btn">
          Back to locations
        </Link>
      </div>
    );
  }

  const isAdminOrCurator =
    user?.roles?.includes("admin") || user?.roles?.includes("curator");
  const isOwner = location.proposed_by_account_id === user?.account_id;
  const canEdit =
    isAdminOrCurator ||
    (isOwner && location.verification_status !== "verified");

  // Build highlights for the hero
  const highlights = [
    {
      icon:
        location.verification_status === "verified"
          ? ShieldCheck
          : location.verification_status === "rejected"
            ? AlertCircle
            : Archive,
      label:
        location.verification_status.charAt(0).toUpperCase() +
        location.verification_status.slice(1),
    },
    {
      icon: MapPin,
      label: location.status.charAt(0).toUpperCase() + location.status.slice(1),
    },
    {
      icon: ShieldCheck,
      label: location.is_place_to_play ? "Place to play" : "Not a place to play",
    },
  ];

  // Build hero action - admin actions on the right
  const heroAction =
    isAdminOrCurator || canEdit ? (
      <div style={{ display: "flex", gap: "0.75rem" }}>
        {canEdit && (
          <Link
            to={`/locations/${location.slug ?? location.id}/edit`}
            className="btn-primary"
            style={{ padding: "0.625rem 1.25rem" }}
          >
            Edit
          </Link>
        )}
        <Link
          to="/locations"
          className="admin-btn"
          style={{ padding: "0.625rem 1.25rem" }}
        >
          Back to locations
        </Link>
      </div>
    ) : (
      <Link
        to="/locations"
        className="admin-btn"
        style={{ padding: "0.625rem 1.25rem" }}
      >
        Back to locations
      </Link>
    );

  // Address parts for description
  const addressParts = [
    location.formatted_address,
    location.locality,
    location.administrative_area,
    location.country?.name ?? location.country_code,
  ]
    .filter(Boolean)
    .join(", ");

  const coordinateInfo =
    location.latitude !== null && location.longitude !== null
      ? `Coordinates: ${location.latitude}, ${location.longitude}`
      : null;

  return (
    <div className="page">
      <LibraryHero
        eyebrow="Venue"
        title={location.name}
        description={addressParts || "No address information available"}
        highlights={highlights}
        highlightsLabel="Location status"
        action={heroAction}
      />

      <section className="detail-section">
        <h3>Details</h3>
        <div className="location-details-grid">
          {location.formatted_address && (
            <div className="detail-item">
              <strong>Address:</strong> {location.formatted_address}
            </div>
          )}
          {location.locality && (
            <div className="detail-item">
              <strong>Locality:</strong> {location.locality}
            </div>
          )}
          {location.administrative_area && (
            <div className="detail-item">
              <strong>Administrative area:</strong>{" "}
              {location.administrative_area}
            </div>
          )}
          {location.country && (
            <div className="detail-item">
              <strong>Country:</strong>{" "}
              {location.country.flag_emoji && (
                <span aria-hidden="true">{location.country.flag_emoji} </span>
              )}
              {location.country.name}
            </div>
          )}
          {location.timezone && (
            <div className="detail-item">
              <strong>Timezone:</strong> {location.timezone}
            </div>
          )}
          {coordinateInfo && (
            <div className="detail-item">
              <strong>{coordinateInfo}</strong>
            </div>
          )}
          {location.map_url && (
            <div className="detail-item">
              <strong>Map URL:</strong>{" "}
              <a
                href={location.map_url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {location.map_url}
              </a>
            </div>
          )}
        </div>
      </section>

      {(location.organisations?.length ?? 0) > 0 && (
        <section className="detail-section">
          <h3>Organisations</h3>
          <ul className="location-organisations" aria-label="Organisations at this location">
            {location.organisations!.map((org) => (
              <li key={org.id} className="location-organisation-row">
                <span className="location-organisation-identity" aria-hidden="true">
                  {org.acronym || <Building2 size={14} />}
                </span>
                <Link
                  to={`/organisations/${org.slug}`}
                  className="location-organisation-name"
                >
                  {org.name}
                </Link>
                <span className="location-organisation-type">
                  {org.organisation_type.replace(/_/g, " ")}
                </span>
                {org.status === "archived" && (
                  <span className="location-organisation-status">Archived</span>
                )}
              </li>
            ))}
          </ul>
          {(location.default_organisations?.length ?? 0) > 0 && (
            <p className="location-organisation-note">
              {location.default_organisations!.length === 1
                ? `${location.default_organisations![0].name} uses this as its default venue.`
                : location.default_organisations!
                    .map((org) => org.name)
                    .join(", ") + " use this as their default venue."}
            </p>
          )}
        </section>
      )}

      {(groups.length ?? 0) > 0 && (
        <section className="detail-section">
          <h3>Independent Groups</h3>
          {groupsLoading && <p className="loading">Loading groups...</p>}
          <ul className="location-organisations" aria-label="Independent groups at this location">
            {groups.map((group) => (
              <li key={group.id} className="location-organisation-row">
                <span className="location-organisation-identity" aria-hidden="true">
                  <Users size={14} />
                </span>
                <Link
                  to={`/groups/${group.slug}`}
                  className="location-organisation-name"
                >
                  {group.name}
                </Link>
                <span className="location-organisation-type">
                  {group.requires_approval ? "Private" : "Open"}
                </span>
                {group.status === "archived" && (
                  <span className="location-organisation-status">Archived</span>
                )}
              </li>
            ))}
          </ul>
          {(groups.length ?? 0) > 0 && (
            <p className="location-organisation-note">
              {groups.length === 1
                ? `${groups[0].name} uses this as its default venue.`
                : `${groups.map((g) => g.name).join(", ")} use this as their default venue.`}
            </p>
          )}
        </section>
      )}

      {(location.map_url ||
        (location.latitude !== null && location.longitude !== null)) && (
        <section className="detail-section">
          <h3>Map</h3>
          <LocationMap
            name={location.name}
            latitude={location.latitude}
            longitude={location.longitude}
            externalUrl={location.map_url}
          />
        </section>
      )}

      {weather && (
        <section className="detail-section">
          <h3>Weather</h3>
          <WeatherWidget
            weather={weather}
            loading={weatherLoading}
            error={weatherError}
            locationName={location.name}
          />
        </section>
      )}

      <footer className="page-footer">
        <Link to="/locations" className="related-item-meta">
          <ArrowLeft size={12} aria-hidden="true" />
          Back to locations
        </Link>
      </footer>
    </div>
  );
}
