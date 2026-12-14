import { useState } from "react";
import { Building2 } from "lucide-react";

interface Props {
  /** The organisation's logo URL, if available. */
  logoUrl: string | null;
  /** Whether the organisation has a logo attached (regardless of URL availability). */
  logoAttached: boolean;
  /** The organisation's canonical acronym (e.g., "FIVB"), or null. */
  acronym: string | null;
  /** Optional additional CSS classes. */
  className?: string;
}

/**
 * Renders an organisation's identity mark: logo → acronym → generic icon.
 * Handles broken images gracefully by falling back through the same chain.
 * The mark is always 24×24 and sits immediately beside the organisation name.
 */
export default function OrganisationIdentity({
  logoUrl,
  logoAttached,
  acronym,
  className,
}: Props) {
  const [imageError, setImageError] = useState(false);

  // Priority: logo → acronym → Building2 icon
  if (!imageError && logoAttached && logoUrl) {
    return (
      <img
        src={logoUrl}
        alt=""
        className={`organisation-identity__logo ${className ?? ""}`}
        width={24}
        height={24}
        onError={() => setImageError(true)}
        aria-hidden="true"
      />
    );
  }

  if (acronym) {
    return (
      <span className={`organisation-identity__acronym ${className ?? ""}`} aria-hidden="true">
        {acronym}
      </span>
    );
  }

  return (
    <span
      className={`organisation-identity__fallback ${className ?? ""}`}
      aria-hidden="true"
      data-testid="organisation-identity-fallback"
    >
      <Building2 size={15} />
    </span>
  );
}