import { useEffect, useState } from "react";
import { MapPin, Loader2, Plus, X, Settings, AlertCircle } from "lucide-react";
import { api, type AccountLocation, type Location } from "../../api";
import LocationMap from "../locations/LocationMap";

type Role = "origin" | "base" | "current";
type Visibility = "public" | "friends" | "private";

interface LocationCardProps {
  role: Role;
  title: string;
  description: string;
  currentLocation: AccountLocation | null;
  onSave: (data: { role: Role; location_id: number; visibility: Visibility }) => Promise<void>;
  onRemove: (id: number) => Promise<void>;
  isLoading: boolean;
  error: string | null;
}

export default function LocationCard({
  role,
  title,
  description,
  currentLocation,
  onSave,
  onRemove,
  isLoading,
  error,
}: LocationCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Location[]>([]);
  const [showResults, setShowResults] = useState(false);
  const [selectedLocation, setSelectedLocation] = useState<Location | null>(currentLocation?.location ?? null);
  const [visibility, setVisibility] = useState<Visibility>(currentLocation?.visibility ?? "private");
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [proposing, setProposing] = useState(false);

  useEffect(() => {
    const timeout = setTimeout(async () => {
      if (searchQuery.trim().length < 2) { setSearchResults([]); return; }
      setIsSearching(true);
      setSearchError(null);
      try {
        const response = await api.locations({ q: searchQuery, verification_status: "verified", per_page: 10 });
        setSearchResults(response.data);
      } catch { setSearchError("Failed to search locations"); }
      finally { setIsSearching(false); }
    }, 300);
    return () => clearTimeout(timeout);
  }, [searchQuery]);

  const handleSave = async () => {
    if (!selectedLocation) { setSearchError("Please select a location"); return; }
    setIsEditing(false); setShowResults(false);
    await onSave({ role, location_id: selectedLocation.id, visibility });
  };

  const handleRemove = async () => { if (!currentLocation) return; await onRemove(currentLocation.id); };

  const handlePropose = async () => {
    if (searchQuery.trim().length < 2) return;
    setProposing(true);
    try {
      const newLocation = await api.createLocation({ name: searchQuery, location_type: "other" });
      setSelectedLocation(newLocation);
      setSearchResults([]); setSearchQuery(""); setShowResults(false);
    } catch (e) { setSearchError(e instanceof Error ? e.message : "Failed to propose location"); }
    finally { setProposing(false); }
  };

  const loc = currentLocation?.location;

  return (
    <div className="account-location-card">
      <div className="account-location-header">
        <MapPin size={24} className="account-location-icon" aria-hidden="true" />
        <div className="account-location-title"><h3>{title}</h3><p>{description}</p></div>
      </div>
      {error && <div className="account-location-error" role="alert"><AlertCircle size={16} /> {error}</div>}
      {isEditing ? (
        <div className="account-location-edit">
          <div className="account-location-search">
            <label htmlFor={"location-search-" + role}>Search for a location</label>
            <input id={"location-search-" + role} type="search" value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setShowResults(true); }}
              onFocus={() => setShowResults(true)} placeholder="City, suburb, beach, or address" autoComplete="off" />
            {isSearching && <Loader2 size={18} className="account-location-spinner" />}
          </div>
          {searchError && <p className="account-location-search-error" role="alert">{searchError}</p>}
          {showResults && (
            <div className="account-location-results">
              {searchResults.length > 0 ? (
                <ul>{searchResults.map((r) => <li key={r.id} onClick={() => { setSelectedLocation(r); setShowResults(false); }}>
                  <strong>{r.name}</strong><span>{r.locality}, {r.administrative_area}, {r.country_code?.toUpperCase()}</span>
                </li>)}</ul>
              ) : searchQuery.length >= 2 && !isSearching && !proposing ? (
                <button onClick={handlePropose} disabled={proposing} className="account-location-propose">
                  {proposing ? <Loader2 size={16} /> : <Plus size={16} />}
                  Propose "{searchQuery}" as a new location
                </button>
              ) : searchQuery.length < 2 ? <p>Type at least 2 characters to search</p> : null}
            </div>
          )}
          <div className="account-location-visibility">
            <label>Visibility</label>
            <select value={visibility} onChange={(e) => setVisibility(e.target.value as "public" | "friends" | "private")}>
              <option value="private">Private</option><option value="public">Public</option>
              <option value="friends" disabled>Friends (coming later)</option>
            </select>
            <p className="account-location-visibility-hint">Default is Private. Friends visibility will be available when the Friends feature launches.</p>
          </div>
          <div className="account-location-actions">
            <button onClick={handleSave} disabled={!selectedLocation || isLoading} className="admin-btn admin-btn-add">
              {isLoading ? <Loader2 size={16} /> : "Save"}
            </button>
            <button onClick={() => setIsEditing(false)} className="admin-btn">Cancel</button>
          </div>
        </div>
      ) : loc ? (
        <div className="account-location-display">
          <div className="account-location-info">
            <strong>{loc.name}</strong>
            {loc.locality && <span>{loc.locality}, {loc.administrative_area}, {loc.country_code?.toUpperCase()}</span>}
            <div className="account-location-meta">
              <span className={"visibility-badge visibility-" + currentLocation?.visibility}>{currentLocation?.visibility}</span>
            </div>
          </div>
          <LocationMap name={loc.name} latitude={loc.latitude} longitude={loc.longitude} externalUrl={loc.map_url}
            query={loc.formatted_address ?? loc.locality + ", " + loc.administrative_area + ", " + loc.country_code} />
          <div className="account-location-actions">
            <button onClick={() => setIsEditing(true)} className="admin-btn"><Settings size={16} /> Change</button>
            <button onClick={handleRemove} className="admin-btn admin-btn-danger"><X size={16} /> Remove</button>
          </div>
        </div>
      ) : (
        <div className="account-location-empty">
          <MapPin size={32} className="account-location-empty-icon" aria-hidden="true" />
          <p>No {title.toLowerCase()} set</p>
          <button onClick={() => setIsEditing(true)} className="admin-btn admin-btn-add"><Plus size={16} /> Add {title}</button>
        </div>
      )}
    </div>
  );
}