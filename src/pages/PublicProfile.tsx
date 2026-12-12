import { useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import { useParams, useSearchParams } from "react-router-dom";
import {
  API_BASE_URL,
  api,
  type PortfolioEntry,
  type ProfilePhoto,
  type ProfileResponse,
  type PublicProfileDashboard as DashboardData,
  type VideoReference,
} from "../api";
import { useAuth } from "../auth/AuthContext";
import { ProfileTabs } from "../components/profile/ProfileTabs";
import { PublicProfileHeader } from "../components/profile/PublicProfileHeader";
import { ProfileAbout } from "../components/profile/ProfileAbout";
import { PortfolioTimeline } from "../components/profile/PortfolioTimeline";
import { PublicProfileDashboard } from "../components/profile/PublicProfileDashboard";
import { PhotoGallery } from "../components/profile/PhotoGallery";
import { VideoGallery } from "../components/profile/VideoGallery";

export default function PublicProfile() {
  const { slug = "" } = useParams();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [data, setData] = useState<ProfileResponse | null>(null);
  const [requestedTab, setRequestedTab] = useState(
    searchParams.get("tab") || "profile",
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tabLoading, setTabLoading] = useState(
    !["profile", "about"].includes(requestedTab),
  );
  const [tabError, setTabError] = useState<string | null>(null);
  const [entries, setEntries] = useState<PortfolioEntry[]>([]);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [photos, setPhotos] = useState<ProfilePhoto[]>([]);
  const [videos, setVideos] = useState<VideoReference[]>([]);

  useEffect(() => {
    let cancelled = false;
    api
      .publicProfile(slug)
      .then((response) => {
        if (!cancelled) setData(response);
      })
      .catch((reason: unknown) => {
        if (cancelled) return;
        const status = (reason as { response?: { status?: number } })?.response
          ?.status;
        setError(
          status === 404
            ? "Public profile not found. It may be private."
            : "Failed to load public profile.",
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const profile = data?.profile;
  const tabs = data?.tabs ?? [];
  const activeTab =
    data && !tabs.some((tab) => tab.available && tab.key === requestedTab)
      ? "profile"
      : requestedTab;

  useEffect(() => {
    if (!profile || activeTab === "profile" || activeTab === "about") return;
    let cancelled = false;
    const request =
      activeTab === "player"
        ? api.publicPlayerPortfolio(slug).then((r) => setEntries(r.player))
        : activeTab === "coach"
          ? api.publicCoachPortfolio(slug).then((r) => setEntries(r.coach))
          : activeTab === "dashboard"
            ? api
                .publicProfileDashboard(slug)
                .then((r) => setDashboard(r.dashboard))
            : activeTab === "photos"
              ? api.publicProfilePhotos(slug).then((r) => setPhotos(r.photos))
              : activeTab === "videos"
                ? api.publicProfileVideos(slug).then((r) => setVideos(r.videos))
                : Promise.resolve();
    request
      .catch(() => {
        if (!cancelled) setTabError("This section could not be loaded.");
      })
      .finally(() => {
        if (!cancelled) setTabLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug, activeTab, profile]);

  if (loading)
    return (
      <main className="page">
        <p role="status">Loading public profile…</p>
      </main>
    );
  if (error || !profile || !data) {
    return (
      <main className="page public-profile-page">
        <div className="public-profile-error">
          <p className="auth-flash auth-flash-error">{error}</p>
        </div>
      </main>
    );
  }

  const selectTab = (key: string) => {
    setRequestedTab(key);
    setTabLoading(!["profile", "about"].includes(key));
    setTabError(null);
    setSearchParams(key === "profile" ? {} : { tab: key }, { replace: true });
  };
  const isOwner =
    data.viewer?.is_owner ??
    (user?.account_id != null && user.account_id === profile.account_id);
  const canonical = `${window.location.origin}/profiles/${profile.slug || profile.account_id}`;
  const ogImage =
    profile.avatar_url && profile.profile_visibility !== "private"
      ? new URL(
          `${API_BASE_URL}${profile.avatar_url}`,
          window.location.origin,
        ).toString()
      : null;
  const sectionLoading =
    !["profile", "about"].includes(activeTab) && tabLoading;
  const ready = !sectionLoading && !tabError;

  return (
    <main className="page public-profile-page">
      <Helmet>
        <title>{profile.display_name} | BeachVolleyballHub</title>
        <meta
          name="description"
          content={
            profile.bio ||
            `${profile.display_name}'s beach volleyball public profile.`
          }
        />
        <meta
          name="robots"
          content={
            profile.profile_visibility === "private"
              ? "noindex,nofollow"
              : "index,follow"
          }
        />
        <link rel="canonical" href={canonical} />
        <meta property="og:title" content={profile.display_name} />
        <meta
          property="og:description"
          content={profile.bio || "Beach volleyball public profile"}
        />
        <meta property="og:type" content="profile" />
        <meta property="og:url" content={canonical} />
        {ogImage && <meta property="og:image" content={ogImage} />}
        <meta
          name="twitter:card"
          content={ogImage ? "summary_large_image" : "summary"}
        />
      </Helmet>
      <PublicProfileHeader profile={profile} isOwner={isOwner} />
      <ProfileTabs tabs={tabs} activeTab={activeTab} onSetTab={selectTab} />
      {isOwner && profile.profile_visibility === "private" && (
        <p className="owner-preview-notice">
          This profile is private. Only you and authorized managers can see this
          page.
        </p>
      )}
      <section
        id="public-profile-tab-panel"
        role="tabpanel"
        aria-labelledby={`public-profile-tab-${activeTab}`}
        className="public-profile-tab-panel"
        aria-live="polite"
      >
        {sectionLoading && <p role="status">Loading section…</p>}
        {tabError && <p className="auth-flash auth-flash-error">{tabError}</p>}
        {ready && activeTab === "profile" && <ProfileAbout profile={profile} />}
        {ready && activeTab === "about" && (
          <ProfileAbout profile={profile} locationsOnly />
        )}
        {ready && activeTab === "player" && (
          <PortfolioTimeline entries={entries} role="player" />
        )}
        {ready && activeTab === "coach" && (
          <PortfolioTimeline entries={entries} role="coach" />
        )}
        {ready && activeTab === "dashboard" && dashboard && (
          <PublicProfileDashboard dashboard={dashboard} />
        )}
        {ready && activeTab === "photos" && <PhotoGallery photos={photos} />}
        {ready && activeTab === "videos" && <VideoGallery videos={videos} />}
      </section>
    </main>
  );
}

export function PublicProfileRoute() {
  const { slug = "" } = useParams();
  return <PublicProfile key={slug} />;
}
