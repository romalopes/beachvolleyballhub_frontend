import { ExternalLink } from "lucide-react";
import type { PublicProfileData } from "../../api";
import EmptyState from "../EmptyState";

const ROLE_LABELS = { origin: "Origin", base: "Home base", current: "Current location" } as const;

const SOCIAL_LABELS: Record<string, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  youtube: "YouTube",
  facebook: "Facebook",
};

export function ProfileAbout({ profile, locationsOnly = false }: { profile: PublicProfileData; locationsOnly?: boolean }) {
  const hasDetails =
    profile.bio ||
    profile.languages ||
    profile.website ||
    profile.years_experience != null ||
    (profile.social_links && Object.values(profile.social_links).some(Boolean));
  if (locationsOnly && !profile.locations?.length) {
    return <EmptyState title="No public locations" description="Only locations explicitly marked public appear here." />;
  }
  if (!locationsOnly && !hasDetails && !profile.locations?.length) {
    return <EmptyState title="No public introduction yet" description="The owner has not shared profile details." />;
  }

  return (
    <div className="public-profile-about">
      {!locationsOnly && (
        <>
          {profile.bio && <section><h2>About</h2><p className="public-profile-bio">{profile.bio}</p></section>}
          <dl className="public-profile-details">
            {profile.languages && <><dt>Languages</dt><dd>{profile.languages}</dd></>}
            {profile.years_experience != null && <><dt>Experience</dt><dd>{profile.years_experience} years</dd></>}
            {profile.website && (
              <><dt>Website</dt><dd><a href={profile.website} target="_blank" rel="noreferrer noopener">
                {profile.website} <ExternalLink size={14} aria-hidden="true" />
              </a></dd></>
            )}
            {profile.social_links && (
              <>
                <dt>Social media</dt>
                <dd>
                  <ul className="public-profile-socials">
                    {Object.entries(profile.social_links).map(([platform, url]) => {
                      if (!url) return null;
                      const label = SOCIAL_LABELS[platform] || platform;
                      return (
                        <li key={platform} className="public-profile-social">
                          <a href={url} target="_blank" rel="noreferrer noopener" aria-label={label}>
                            <ExternalLink size={16} aria-hidden="true" />
                            <span className="social-label">{label}</span>
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                </dd>
              </>
            )}
          </dl>
        </>
      )}
      {!!profile.locations?.length && (
        <section>
          <h2>Locations</h2>
          <p className="form-hint">Only active locations explicitly marked public are shown. Friends/private locations remain hidden.</p>
          <ul className="public-location-list">
            {profile.locations.map((item) => (
              <li key={item.id}>
                <strong>{ROLE_LABELS[item.role]}</strong>
                <span>{item.location.name}</span>
                <span>{[item.location.locality, item.location.administrative_area, item.location.country_code].filter(Boolean).join(", ")}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
