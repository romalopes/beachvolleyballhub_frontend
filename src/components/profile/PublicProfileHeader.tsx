import { Link } from "react-router-dom";
import { MapPin, Settings, User } from "lucide-react";
import type { PublicProfileData } from "../../api";
import { AuthorizedImage } from "./AuthorizedImage";

const ROLE_LABELS = { origin: "From", base: "Home base", current: "Currently in" } as const;

export function PublicProfileHeader({ profile, isOwner }: { profile: PublicProfileData; isOwner: boolean }) {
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
