import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, Pencil } from "lucide-react";
import { api, type ProfileResponse } from "../api";
import LibraryHero from "../components/LibraryHero";

/** Dedicated page for viewing the signed-in user's public profile.
 *
 * Surfaces the public profile summary and offers a primary action to open the
 * full public profile page (`/profiles/:slug`), plus a shortcut to edit it.
 */
export default function PublicProfileViewPage() {
  const [profile, setProfile] =
    useState<ProfileResponse["profile"] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    api
      .myPublicProfile()
      .then((response) => {
        if (!cancelled) setProfile(response.profile);
      })
      .catch((err: unknown) => {
        if (!cancelled)
          setError(
            err instanceof Error ? err.message : "Failed to load public profile.",
          );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const viewSlug =
    (profile as { slug?: string | null; account_id?: number })?.slug ??
    (profile as { account_id?: number })?.account_id;

  const openProfile = () => {
    if (viewSlug != null) navigate(`/profiles/${viewSlug}`);
  };

  if (loading)
    return (
      <div className="page">
        <p role="status">Loading public profile…</p>
      </div>
    );
  if (error) {
    return (
      <div className="page">
        <div className="auth-flash auth-flash-error" role="alert">
          {error}
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <LibraryHero
        eyebrow="Your public profile"
        title="View public profile"
        description="See how your profile appears to other users and open your public profile page."
        highlights={[
          { icon: Eye, label: "Visible to others" },
          { icon: Pencil, label: "Edit when ready" },
        ]}
        highlightsLabel="Public profile"
      />
      {error && <div className="auth-flash auth-flash-error">{error}</div>}
      <section className="detail-section">
        <h2>Public profile</h2>
        <p>
          Visibility:{" "}
          <strong>{profile?.profile_visibility ?? "private"}</strong>{" "}
          {profile?.display_name ? `· Showing as "${profile.display_name}"` : "· No display name yet"}
        </p>
        <p>View and manage how your profile appears to other users.</p>
        <div className="profile-actions" style={{ marginTop: "1rem" }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={openProfile}
            disabled={!viewSlug}
          >
            <Eye size={16} /> Open public profile
          </button>{" "}
          <Link
            to="/public-profile/edit"
            className="btn btn-secondary"
            style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem" }}
          >
            <Pencil size={16} /> Edit public profile
          </Link>
        </div>
      </section>
    </div>
  );
}
