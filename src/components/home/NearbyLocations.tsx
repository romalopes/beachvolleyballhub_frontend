import { useCallback, useEffect, useState } from "react";
import { ArrowRight, MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import { api, type NearbyLocation } from "../../api";

interface NearbyLocationsProps {
  latitude: number;
  longitude: number;
  radiusKm?: number;
  limit?: number;
}

type RequestState =
  | { key: string; status: "success"; locations: NearbyLocation[]; error: null }
  | { key: string; status: "error"; locations: NearbyLocation[]; error: string };

const DEFAULT_RADIUS_KM = 25;
const DEFAULT_LIMIT = 6;

function locationDescription(location: NearbyLocation): string {
  return (
    location.formatted_address ||
    [location.locality, location.administrative_area, location.country?.name ?? location.country_code]
      .filter(Boolean)
      .join(", ") ||
    location.name
  );
}

function fallbackLabel(location: NearbyLocation): string {
  // Take first two alphabetic characters for a clean fallback.
  const letters = location.name.match(/[A-Za-z]/g) || [];
  return letters.slice(0, 2).join("").toUpperCase() || location.name.slice(0, 2).toUpperCase();
}

export default function NearbyLocations({
  latitude,
  longitude,
  radiusKm = DEFAULT_RADIUS_KM,
  limit = DEFAULT_LIMIT,
}: NearbyLocationsProps) {
  const [retryKey, setRetryKey] = useState(0);
  const [request, setRequest] = useState<RequestState | null>(null);
  const requestKey = `${latitude},${longitude},${radiusKm},${limit},${retryKey}`;
  const state = request?.key === requestKey ? request : null;

  const retry = useCallback(() => setRetryKey((current) => current + 1), []);

  useEffect(() => {
    const controller = new AbortController();

    api
      .nearbyLocations(
        { latitude, longitude, radius_km: radiusKm, limit },
        controller.signal,
      )
      .then((response) => {
        setRequest({
          key: requestKey,
          status: "success",
          locations: response.locations,
          error: null,
        });
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        setRequest({
          key: requestKey,
          status: "error",
          locations: [],
          error:
            reason instanceof Error
              ? reason.message
              : "Unable to load nearby locations.",
        });
      });

    return () => controller.abort();
  }, [latitude, limit, longitude, radiusKm, requestKey, retryKey]);

  return (
    <section className="nearby-locations" aria-labelledby="nearby-locations-heading">
      <header className="nearby-locations-header">
        <div>
          <span className="nearby-locations-eyebrow">Within {radiusKm} km</span>
          <h2 id="nearby-locations-heading">Locations to play</h2>
        </div>
        <MapPin aria-hidden="true" />
      </header>

      {state === null && (
        <p className="nearby-locations-state" role="status">
          Finding beach volleyball locations nearby…
        </p>
      )}

      {state?.status === "error" && (
        <div className="nearby-locations-state" role="alert">
          <p>{state.error}</p>
          <button type="button" className="admin-btn" onClick={retry}>
            Try again
          </button>
        </div>
      )}

      {state?.status === "success" && state.locations.length === 0 && (
        <p className="nearby-locations-state">
          No curated locations with verified venues were found nearby.
        </p>
      )}

      {state?.status === "success" && state.locations.length > 0 && (
        <div className="nearby-locations-grid">
          {state.locations.map((location) => (
            <article className="nearby-locations-card" key={location.id}>
              <span
                className="nearby-locations-logo nearby-locations-logo-fallback"
                aria-hidden="true"
                data-testid="location-fallback"
              >
                {fallbackLabel(location)}
              </span>
              <div className="nearby-locations-copy">
                <span className="nearby-locations-type">
                  {location.location_type.replaceAll("_", " ")}
                </span>
                <h3>{location.name}</h3>
                <p className="nearby-locations-venue">
                  <strong>{location.name}</strong>
                  <span>{locationDescription(location)}</span>
                </p>
                <div className="nearby-locations-counts">
                  <span>Organisations: {location.organisations_count}</span>
                  <span>Independent groups: {location.independent_groups_count}</span>
                </div>
                <div className="nearby-locations-card-footer">
                  <span>{location.distance_km.toFixed(1)} km away</span>
                  <Link to={`/locations/${location.slug ?? location.id}`}>
                    View location <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}