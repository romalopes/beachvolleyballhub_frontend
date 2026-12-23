import { ExternalLink } from "lucide-react";
import type { PublicProfileData } from "../../api";
import {
  PLAYER_POSITION_LABELS,
  PLAYER_FUNCTION_LABELS,
} from "../../constants/player";
import EmptyState from "../EmptyState";

const ROLE_LABELS = {
  origin: "Origin",
  base: "Home base",
  current: "Current location",
} as const;

const SOCIAL_LABELS: Record<string, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  youtube: "YouTube",
  facebook: "Facebook",
};

export function ProfileAbout({
  profile,
  locationsOnly = false,
}: {
  profile: PublicProfileData;
  locationsOnly?: boolean;
}) {
  const hasDetails =
    profile.bio ||
    profile.languages ||
    profile.website ||
    profile.years_experience != null ||
    (profile.social_links &&
      Object.values(profile.social_links).some(Boolean)) ||
    profile.player_profiles?.some(Boolean) ||
    profile.coach_profiles?.some(Boolean);
  if (locationsOnly && !profile.locations?.length) {
    return (
      <EmptyState
        title="No public locations"
        description="Only locations explicitly marked public appear here."
      />
    );
  }
  if (!locationsOnly && !hasDetails && !profile.locations?.length) {
    return (
      <EmptyState
        title="No public introduction yet"
        description="The owner has not shared profile details."
      />
    );
  }

  return (
    <div className="public-profile-about">
      {!locationsOnly && (
        <>
          {profile.bio && (
            <section>
              <h2>About</h2>
              <p className="public-profile-bio">{profile.bio}</p>
            </section>
          )}
          <dl className="public-profile-details">
            {profile.languages && (
              <>
                <dt>Languages</dt>
                <dd>{profile.languages}</dd>
              </>
            )}
            {profile.years_experience != null && (
              <>
                <dt>Experience</dt>
                <dd>{profile.years_experience} years</dd>
              </>
            )}
            {profile.website && (
              <>
                <dt>Website</dt>
                <dd>
                  <a
                    href={profile.website}
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    {profile.website}{" "}
                    <ExternalLink size={14} aria-hidden="true" />
                  </a>
                </dd>
              </>
            )}
            {profile.social_links && (
              <>
                <dt>Social media</dt>
                <dd>
                  <ul className="public-profile-socials">
                    {Object.entries(profile.social_links).map(
                      ([platform, url]) => {
                        if (!url) return null;
                        const label = SOCIAL_LABELS[platform] || platform;
                        return (
                          <li key={platform} className="public-profile-social">
                            <a
                              href={url}
                              target="_blank"
                              rel="noreferrer noopener"
                              aria-label={label}
                            >
                              <ExternalLink size={16} aria-hidden="true" />
                              <span className="social-label">{label}</span>
                            </a>
                          </li>
                        );
                      },
                    )}
                  </ul>
                </dd>
              </>
            )}
          </dl>
          {(profile.player_profiles?.length ?? 0) > 0 && (
            <section className="public-profile-player">
              <h2>Player</h2>
              <dl className="public-profile-details">
                {(profile.player_profiles ?? []).map((p) => (
                  <div key={p.id} className="public-profile-role-card">
                    <p className="public-profile-role-name">{p.display_name}</p>
                    {p.preferred_position && (
                      <>
                        <dt>Preferred side</dt>
                        <dd>
                          {PLAYER_POSITION_LABELS[p.preferred_position] ??
                            p.preferred_position}
                        </dd>
                      </>
                    )}
                    {p.preferred_function && (
                      <>
                        <dt>Preferred function</dt>
                        <dd>
                          {PLAYER_FUNCTION_LABELS[p.preferred_function] ??
                            p.preferred_function}
                        </dd>
                      </>
                    )}
                    {p.self_reported_level && (
                      <>
                        <dt>Self-reported level</dt>
                        <dd>{p.self_reported_level}</dd>
                      </>
                    )}
                    {p.official_skill_level && (
                      <>
                        <dt>Official skill level</dt>
                        <dd>
                          {p.official_skill_level}
                          {p.official_skill_level_score != null &&
                            ` · ${p.official_skill_level_score}/100`}
                        </dd>
                      </>
                    )}
                  </div>
                ))}
              </dl>
            </section>
          )}
          {(profile.coach_profiles?.length ?? 0) > 0 && (
            <section className="public-profile-coach">
              <h2>Coach</h2>
              <dl className="public-profile-details">
                {(profile.coach_profiles ?? []).map((p) => (
                  <div key={p.id} className="public-profile-role-card">
                    <p className="public-profile-role-name">{p.display_name}</p>
                    {p.coaching_level && (
                      <>
                        <dt>Coaching level</dt>
                        <dd>{p.coaching_level}</dd>
                      </>
                    )}
                    {p.qualifications && (
                      <>
                        <dt>Qualifications</dt>
                        <dd>{p.qualifications}</dd>
                      </>
                    )}
                  </div>
                ))}
              </dl>
            </section>
          )}
        </>
      )}
      {!!profile.locations?.length && (
        <section>
          <h2>Locations</h2>
          <p className="form-hint">
            Only active locations explicitly marked public are shown.
            Friends/private locations remain hidden.
          </p>
          <ul className="public-location-list">
            {profile.locations.map((item) => (
              <li key={item.id}>
                <strong>{ROLE_LABELS[item.role]}</strong>
                <span>{item.location.name}</span>
                <span>
                  {[
                    item.location.locality,
                    item.location.administrative_area,
                    item.location.country?.name ?? item.location.country_code,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
