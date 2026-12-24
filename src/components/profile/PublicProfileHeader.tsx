import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { MapPin, MessageCircle, RotateCcw, Settings, User } from "lucide-react";
import type { PublicProfileData, RelationshipState, CountryRef } from "../../api";
import { AuthorizedImage } from "./AuthorizedImage";
import { SocialActions } from "./SocialActions";
import { api } from "../../api";
import { useAuth } from "../../auth/AuthContext";

const ROLE_LABELS = {
  origin: "From",
  base: "Home base",
  current: "Currently in",
} as const;

/** Extract display string from nationality (CountryRef object or legacy string) */
function getNationalityDisplay(nationality: CountryRef | string | null | undefined): string | null {
  if (!nationality) return null;
  if (typeof nationality === "string") return nationality;
  return nationality.name;
}

/** Extract flag emoji from nationality (CountryRef object) */
function getNationalityFlag(nationality: CountryRef | string | null | undefined): string | null {
  if (!nationality || typeof nationality === "string") return null;
  return nationality.flag_emoji ?? null;
}

export function PublicProfileHeader({
  profile,
  isOwner,
}: {
  profile: PublicProfileData;
  isOwner: boolean;
}) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isAuthenticated = !!user;

  const [relationship, setRelationship] = useState<RelationshipState | null>(
    profile.viewer_relationship ?? null,
  );
  const [loading, setLoading] = useState(
    !profile.viewer_relationship && isAuthenticated,
  );
  const [loadError, setLoadError] = useState(false);
  const [startingChat, setStartingChat] = useState(false);

  // Opens (or resumes) the private conversation with this account and deep-links
  // to it by the OTHER participant's slug — the same slug as this profile page.
  // The API enforces the friend-only rule; a forbidden response is surfaced as
  // an error rather than a silent failure.
  const handleMessage = async () => {
    if (!profile.account_id || startingChat) return;
    setStartingChat(true);
    try {
      const { conversation } = await api.startConversation(profile.account_id);
      navigate(`/messages/${conversation.other_participant?.slug}`);
    } catch (err: unknown) {
      window.alert(err instanceof Error ? err.message : "Could not open the conversation");
    } finally {
      setStartingChat(false);
    }
  };

  // Fetch relationship state if not already loaded. The same loader is reused
  // for the retry button shown after a failed fetch.
  const load = useCallback(() => {
    if (profile.viewer_relationship || !profile.account_id || !isAuthenticated) return;

    let cancelled = false;
    setLoading(true);
    setLoadError(false);
    api
      .getRelationship(profile.account_id)
      .then((res) => {
        if (!cancelled) setRelationship(res.relationship);
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [profile.account_id, profile.viewer_relationship, isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated) {
      load();
    }
  }, [load, isAuthenticated]);

  return (
    <header className="public-profile-header">
      {profile.cover_image_url && (
        <AuthorizedImage
          path={profile.cover_image_url}
          alt=""
          className="public-profile-cover"
        />
      )}
      <div className="public-profile-header__main">
        <AuthorizedImage
          path={profile.avatar_url}
          alt={`${profile.display_name} profile photo`}
          className="public-profile-avatar"
          fallback={<User size={40} aria-hidden="true" />}
        />
        <div className="public-profile-header__identity">
          <h1>{profile.display_name}</h1>
          <div className="public-profile-badges" aria-label="Sport roles">
            {!!profile.player_profiles?.length && (
              <span className="profile-role-badge">Player</span>
            )}
            {!!profile.coach_profiles?.length && (
              <span className="profile-role-badge">Coach</span>
            )}
          </div>
          {getNationalityDisplay(profile.nationality) && (
            <p>
              {getNationalityFlag(profile.nationality) && (
                <span aria-hidden="true">{getNationalityFlag(profile.nationality)} </span>
              )}
              {getNationalityDisplay(profile.nationality)}
            </p>
          )}
          {profile.years_experience != null && (
            <p>{profile.years_experience} years of experience</p>
          )}
        </div>
        {isOwner && (
          <Link className="btn btn-secondary" to="/public-profile/edit">
            <Settings size={16} aria-hidden="true" /> Manage public profile
          </Link>
        )}
        {!isOwner && relationship?.is_friend && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleMessage}
            disabled={startingChat || undefined}
          >
            <MessageCircle size={16} aria-hidden="true" />
            {startingChat ? "Opening…" : "Message"}
          </button>
        )}
        {!isOwner && !loading && relationship && (
          <SocialActions
            profileAccountId={profile.account_id}
            relationship={relationship}
            isOwner={false}
            onRelationshipChange={setRelationship}
          />
        )}
        {!isOwner && loadError && !loading && (
          <p className="relationship-load-error" role="status">
            <span>Couldn't load your connection status.</span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={load}
            >
              <RotateCcw size={14} aria-hidden="true" /> Retry
            </button>
          </p>
        )}
      </div>
      {!!profile.locations?.length && (
        <ul className="public-profile-locations" aria-label="Public locations">
          {profile.locations.map((item) => (
            <li key={item.id}>
              <MapPin size={15} aria-hidden="true" />
              <span>
                {ROLE_LABELS[item.role]}: <strong>{item.location.name}</strong>
              </span>
              <span>
                {[item.location.locality, item.location.country?.name ?? item.location.country_code]
                  .filter(Boolean)
                  .join(", ")}
              </span>
            </li>
          ))}
        </ul>
      )}
    </header>
  );
}
