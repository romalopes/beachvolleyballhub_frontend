import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth/AuthContext";
import EmptyState from "../components/EmptyState";
import { ProfileTabs } from "../components/profile/ProfileTabs";
import { PublicProfileHeader } from "../components/profile/PublicProfileHeader";

interface TabMetaLocal {
  key: string;
  label: string;
  available: boolean;
}

interface Props {
  match: { params: { slug: string } };
}

export default function PublicProfile({ match }: Props) {
  const { user } = useAuth();
  const [, setSearchParams] = useSearchParams();
  void setSearchParams;
  const [tab, setTab] = useState<string>("profile");
  const [profile, setProfile] = useState<Record<string, unknown> | null>(null);
  const [tabs, setTabs] = useState<TabMetaLocal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .publicProfile(match.params.slug)
      .then((response: { profile: Record<string, unknown>; tabs: TabMetaLocal[] }) => {
        if (cancelled) return;
        setProfile(response.profile);
        setTabs(response.tabs);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          const e = err as { response?: { status?: number; data?: { error?: string } } };
          setError(
            e?.response?.status === 404
              ? "Public profile not found. It may be set to private."
              : e?.response?.data?.error || "Failed to load profile."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [match.params.slug]);

  if (loading) return <div className="loading">Loading public profile…</div>;
  if (error) return <div className="auth-flash auth-flash-error">{error}</div>;

  const isOwner =
    user != null &&
    (user as { account_id?: number | null }).account_id != null &&
    (user as { account_id?: number | null }).account_id ===
      (profile as { account_id?: number } | null)?.account_id;

  const currentTab = (profile as { tab?: string } | null)?.tab;

  return (
    <div className="page">
      <PublicProfileHeader profile={profile as never} tabs={tabs} onTabChange={setTab} isOwner={isOwner} />

      <ProfileTabs
        tabs={tabs.map((t) => ({ ...t, content: undefined }))}
        activeTab={tab}
        onSetTab={setTab}
        isOwner={isOwner}
      />

      {currentTab && currentTab !== "profile" ? (
        <div className="tab-content" id={`tab-${currentTab}`}>
          {currentTab === "player" && (
            <div>
              <h2>Player Portfolio</h2>
              {(profile as { player_profiles?: unknown[] } | null)?.player_profiles?.length
                ? null
                : <EmptyState title="No player profile" />}
            </div>
          )}
          {currentTab === "coach" && (
            <div>
              <h2>Coach Portfolio</h2>
              {(profile as { coach_profiles?: unknown[] } | null)?.coach_profiles?.length
                ? null
                : <EmptyState title="No coach profile" />}
            </div>
          )}
        </div>
      ) : null}

      {isOwner && (
        <section className="owner-actions">
          <p>
            Your profile is set to{" "}
            <strong>{(profile as { profile_visibility?: string } | null)?.profile_visibility || "private"}</strong> visibility.
          </p>
          <p>Change visibility in your account settings.</p>
        </section>
      )}
    </div>
  );
}

export function PublicProfileRoute() {
  const { slug } = { slug: window.location.pathname.split("/").pop() ?? "" };
  return <PublicProfile match={{ params: { slug } }} />;
}
