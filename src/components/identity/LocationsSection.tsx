import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { api, type AccountLocation, type AccountLocationInput } from "../../api";
import LocationCard from "./LocationCard";

type Role = "origin" | "base" | "current";

export default function LocationsSection() {
  const [locations, setLocations] = useState<AccountLocation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const loadLocations = async () => {
    setIsLoading(true);
    try {
      const data = await api.accountLocations();
      setLocations(data);
      setErrors({});
    } catch (e) {
      setErrors({ load: e instanceof Error ? e.message : "Failed to load locations" });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadLocations();
  }, []);

  const handleSave = async (data: { role: Role; location_id: number; visibility: "public" | "friends" | "private" }) => {
    setErrors((prev) => ({ ...prev, [data.role]: "" }));
    try {
      const existing = locations.find((l) => l.role === data.role && !l.ended_at);
      if (existing) {
        await api.updateAccountLocation(existing.id, data);
      } else {
        await api.createAccountLocation(data as AccountLocationInput);
      }
      await loadLocations();
    } catch (e) {
      setErrors((prev) => ({ ...prev, [data.role]: e instanceof Error ? e.message : "Failed to save" }));
    }
  };

  const handleRemove = async (id: number) => {
    const loc = locations.find((l) => l.id === id);
    if (!loc) return;
    setErrors((prev) => ({ ...prev, [loc.role]: "" }));
    try {
      await api.deleteAccountLocation(id);
      await loadLocations();
    } catch (e) {
      setErrors((prev) => ({ ...prev, [loc.role]: e instanceof Error ? e.message : "Failed to remove" }));
    }
  };

  if (isLoading) {
    return (
      <section className="detail-section" aria-labelledby="locations-heading">
        <h2 id="locations-heading">Locations</h2>
        <div className="account-locations-loading">
          <Loader2 size={24} className="account-locations-spinner" />
          <p>Loading locations…</p>
        </div>
      </section>
    );
  }

  return (
    <section className="detail-section" aria-labelledby="locations-heading">
      <h2 id="locations-heading">Locations</h2>
      <p className="account-locations-intro">
        Manage your Origin, Base, and Current locations. Each uses a canonical venue from the shared catalogue.
        Visibility defaults to Private.
      </p>

      <div className="account-locations-grid">
        <LocationCard
          role="origin"
          title="Origin"
          description="Where you come from (city/town)"
          currentLocation={locations.find((l) => l.role === "origin" && !l.ended_at) ?? null}
          onSave={handleSave}
          onRemove={handleRemove}
          isLoading={isLoading}
          error={errors.origin ?? null}
        />
        <LocationCard
          role="base"
          title="Base / Main Location"
          description="Where you usually play or train"
          currentLocation={locations.find((l) => l.role === "base" && !l.ended_at) ?? null}
          onSave={handleSave}
          onRemove={handleRemove}
          isLoading={isLoading}
          error={errors.base ?? null}
        />
        <LocationCard
          role="current"
          title="Current Location"
          description="Where you're currently playing or staying"
          currentLocation={locations.find((l) => l.role === "current" && !l.ended_at) ?? null}
          onSave={handleSave}
          onRemove={handleRemove}
          isLoading={isLoading}
          error={errors.current ?? null}
        />
      </div>
    </section>
  );
}