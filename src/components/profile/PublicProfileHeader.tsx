import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { MapPin, Settings, User } from "lucide-react";
import type { PublicProfileData, RelationshipState } from "../../api";
import { AuthorizedImage } from "./AuthorizedImage";
import { SocialActions } from "./SocialActions";
import { api } from "../../api";

const ROLE_LABELS = { origin: "From", base: "Home base", current: "Currently in" } as const;

export function PublicProfileHeader({ profile, isOwner }: { profile: PublicProfileData; isOwner: boolean }) {
  const [relationship, setRelationship] = useState<RelationshipState | null>(profile.viewer_relationship ?? null);
  const [loading, setLoading] = useState(!profile.viewer_relationship);

  // Fetch relationship state if not already loaded
  useEffect(() => {
    if (profile.viewer_relationship) return;
    if (!profile.account_id) return;

    let cancelled = false;
    setLoading(true);
    api.getRelationship(profile.account_id).then((res) => {
      if (!cancelled) setRelationship(res.relationship);
    }).catch(() => {
      // Silently fail - social actions will just not render
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => { cancelled = true; };
  }, [profile.account_id, profile.viewer_relationship]);

  return (
    <header className="public-profile-header">
      {profile.cover_image_url && <AuthorizedImage path={profile.cover_image_url} alt="" className="public-profile-cover" />}
      <div className="public-profile-header__main">
        <AuthorizedImage path={profile.avatar_url} alt={`${profile.display_name} profile photo`}
          className="public-profile-avatar" fallback={<User size={40} aria-hidden="true" />} />
        <div className="public-profile-header__identity">
          <h1>{profile.display_name}</h1>
          <div className="public-profile-badges" aria-label="Sport roles">
            {!!profile.player_profiles?.length && <span className="profile-role-badge">Player</span>}
            {!!profile.coach_profiles?.length && <span className="profile-role-badge">Coach</span>}
          </div>
          {profile.nationality && <p>{profile.nationality}</p>}
          {profile.years_experience != null && <p>{profile.years_experience} years of experience</p>}
        </div>
        {isOwner && <Link className="btn btn-secondary" to="/identity#public-profile">
          <Settings size={16} aria-hidden="true" /> Manage public profile
        </Link>}
        {!isOwner && !loading && relationship && (
          <SocialActions
            profileAccountId={profile.account_id}
            relationship={relationship}
            isOwner={false}
            onRelationshipChange={setRelationship}
          />
        )}
      </div>
      {!!profile.locations?.length && (
        <ul className="public-profile-locations" aria-label="Public locations">
          {profile.locations.map((item) => <li key={item.id}>
            <MapPin size={15} aria-hidden="true" />
            <span>{ROLE_LABELS[item.role]}: <strong>{item.location.name}</strong></span>
            <span>{[item.location.locality, item.location.country_code].filter(Boolean).join(", ")}</span>
          </li>)}
        </ul>
      )}
    </header>
  );
}
