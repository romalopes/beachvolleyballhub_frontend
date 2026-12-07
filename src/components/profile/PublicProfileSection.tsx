// PublicProfileSection - owner view of their public profile, mounted in Identity page.
import { useCallback, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { api, type ProfileResponse } from "../../api";
import { useAuth } from "../../auth/AuthContext";
import { Eye, Pencil } from "lucide-react";
import { PublicProfileEditor } from "./PublicProfileEditor";

export default function PublicProfileSection() {
  const { user } = useAuth();
  const location = useLocation();
  const [profile, setProfile] = useState<ProfileResponse["profile"] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    api
      .myPublicProfile()
      .then((r) => {
        setProfile(r.profile);
        setError(null);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Failed to load public profile."))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (location.hash === "#public-profile") {
      setEditorOpen(true);
    }
  }, [location.hash]);

  if (!user?.account_id) return null;

  const viewSlug = (profile as unknown as { slug?: string })?.slug || user.account_id;

  return (
    <section className="detail-section" id="public-profile">
      <h2>Public profile</h2>
      {loading && <p>Loading public profile…</p>}
      {error && <p className="auth-flash auth-flash-error">{error}</p>}
      {!loading && !error && profile && (
        <>
          <p>
            Visibility: <strong>{profile.profile_visibility}</strong>
            {profile.display_name ? ` · Showing as "${profile.display_name}"` : " · No display name yet"}
          </p>
          <p>View and manage how your profile appears to other users.</p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => window.open(`/profiles/${viewSlug}`, "_blank")}
          >
            <Eye size={16} /> View public profile
          </button>{" "}
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setEditorOpen(true)}
          >
            <Pencil size={16} /> Edit public profile
          </button>
          {editorOpen && (
            <PublicProfileEditor
              profile={profile}
              onClose={() => setEditorOpen(false)}
              onSave={(updated) => {
                setProfile(updated);
                setEditorOpen(false);
              }}
            />
          )}
        </>
      )}
    </section>
  );
}