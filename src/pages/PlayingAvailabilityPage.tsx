// Playing Availability page (IDENTITY-293): a thin route wrapper that resolves
// the owner from the URL and mounts the shared AvailabilityBoard. The
// "My availability" hub mounts the same board for a picked group/org.
import { useMemo } from "react";
import { useParams } from "react-router-dom";
import AvailabilityBoard, {
  describeAvailabilityLoadError,
} from "../components/playingAvailability/AvailabilityBoard";

// Re-exported for the existing unit tests and any caller that imported it
// from here before the board was extracted.
export { describeAvailabilityLoadError };

export default function PlayingAvailabilityPage() {
  const params = useParams<{ orgSlugGroupSlug?: string; id?: string }>();
  const ownerType: "group" | "organisation" = window.location.pathname.startsWith("/organisations")
    ? "organisation"
    : "group";
  // Groups are addressed by their compound "orgSlug--groupSlug" slug; the
  // board only needs the group's own slug (or id) from it.
  const ownerId = useMemo(() => {
    if (ownerType === "organisation") return params.id ?? null;
    const compound = params.orgSlugGroupSlug ?? "";
    const separator = compound.indexOf("--");
    return separator === -1 ? compound : compound.slice(separator + 2);
  }, [ownerType, params]);

  return (
    <div className="page-container">
      <header className="page-header">
        <h1>Playing availability</h1>
        <p className="pa-schedule-meta">
          Mark when you may be able to play. Availability is not a confirmed game.
        </p>
      </header>
      <AvailabilityBoard ownerType={ownerType} ownerId={ownerId ?? ""} />
    </div>
  );
}