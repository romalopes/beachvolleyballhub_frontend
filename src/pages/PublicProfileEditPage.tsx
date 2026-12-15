import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth/AuthContext";
import LibraryHero from "../components/LibraryHero";
import PageHeader from "../components/PageHeader";
import { Eye, Pencil } from "lucide-react";
import { ProfileHistoryManager } from "../components/profile/ProfileHistoryManager";
import { ProfileImageFields } from "../components/profile/ProfileImageFields";
import { ProfilePhotoManager } from "../components/profile/ProfilePhotoManager";
import { ProfileVideoManager } from "../components/profile/ProfileVideoManager";
import "./PublicProfileEditPage.css";

type Visibility = "public" | "private";

interface PublicProfileForm {
  display_name: string;
  bio: string;
  nationality: string;
  languages: string;
  years_experience: string;
  website: string;
  profile_visibility: Visibility;
}

const TABS = [
  { key: "profile", label: "Profile" },
  { key: "privacy", label: "Privacy" },
  { key: "portfolio", label: "Portfolio" },
  { key: "media", label: "Media" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

interface PublicProfileState {
  profile_visibility?: Visibility;
  section_visibility?: Record<string, Visibility>;
}

export default function PublicProfileEditPage() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<PublicProfileState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>("profile");

  const viewSlug =
    (profile as unknown as { slug?: string })?.slug || user?.account_id;

  const [form, setForm] = useState<PublicProfileForm>({
    display_name: "",
    bio: "",
    nationality: "",
    languages: "",
    years_experience: "",
    website: "",
    profile_visibility: "private",
  });

  useEffect(() => {
    const cancelled = false;
    api
      .myPublicProfile()
      .then((response) => {
        if (!cancelled) {
          setProfile(response.profile as PublicProfileState);
          setForm({
            display_name: response.profile?.display_name || "",
            bio: response.profile?.bio || "",
            nationality: response.profile?.nationality || "",
            languages: response.profile?.languages || "",
            years_experience:
              response.profile?.years_experience != null
                ? String(response.profile?.years_experience)
                : "",
            website: response.profile?.website || "",
            profile_visibility: (response.profile?.profile_visibility ??
              "private") as Visibility,
          });
        }
      })
      .catch((err: unknown) => {
        if (!cancelled)
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load public profile.",
          );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
  }, []);

  const updateField = (key: keyof PublicProfileForm, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setError(null);
    setSuccess(null);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      await api.updateMyPublicProfile({
        profile_visibility: form.profile_visibility,
        display_name: form.display_name || null,
        bio: form.bio || null,
        nationality: form.nationality || null,
        languages: form.languages || null,
        years_experience: form.years_experience
          ? parseInt(form.years_experience, 10)
          : null,
        website: form.website || null,
      });
      setSuccess("Public profile saved successfully.");
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to save public profile.",
      );
    } finally {
      setSaving(false);
    }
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
        title="Edit public profile"
        description="Update every aspect of your public profile: details, visibility, portfolio history and media."
        highlights={[{ icon: Pencil, label: "Edit profile details" }]}
        highlightsLabel="Public profile editing"
      />

      {error && <div className="auth-flash auth-flash-error">{error}</div>}
      {success && <div className="auth-flash auth-flash-notice">{success}</div>}

      <PageHeader
        title="Edit public profile"
        description="Manage your public profile across Profile, Privacy, Portfolio and Media tabs."
      />

      <form className="auth-form profile-editor-form" onSubmit={handleSubmit}>
        <div className="modal-tabs" role="tablist" aria-label="Editor sections">
          {TABS.map((tab) => (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === tab.key}
              className={`modal-tab${activeTab === tab.key ? " active" : ""}`}
              onClick={() => setActiveTab(tab.key)}
              key={tab.key}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="profile-editor-body">
          {activeTab === "profile" && (
            <div className="modal-tab-panel" role="tabpanel">
              <h2>Profile details</h2>
              <div className="form-grid">
                <div className="auth-field">
                  <label htmlFor="pe_display_name">Display name</label>
                  <input
                    id="pe_display_name"
                    type="text"
                    maxLength={100}
                    value={form.display_name}
                    onChange={(e) =>
                      updateField("display_name", e.target.value)
                    }
                    placeholder="Your public display name"
                  />
                </div>
                <div className="auth-field full-width">
                  <label htmlFor="pe_bio">Bio</label>
                  <textarea
                    id="pe_bio"
                    name="bio"
                    rows={4}
                    value={form.bio}
                    onChange={(e) => updateField("bio", e.target.value)}
                    placeholder="Tell others about yourself..."
                  />
                </div>
                <div className="auth-field">
                  <label htmlFor="pe_nationality">Nationality</label>
                  <input
                    id="pe_nationality"
                    type="text"
                    maxLength={100}
                    value={form.nationality}
                    onChange={(e) => updateField("nationality", e.target.value)}
                    placeholder="e.g., Brazil"
                  />
                </div>
                <div className="auth-field">
                  <label htmlFor="pe_languages">Languages</label>
                  <input
                    id="pe_languages"
                    type="text"
                    maxLength={200}
                    value={form.languages}
                    onChange={(e) => updateField("languages", e.target.value)}
                    placeholder="e.g., Portuguese, English"
                  />
                </div>
                <div className="auth-field">
                  <label htmlFor="pe_years">Years of experience</label>
                  <input
                    id="pe_years"
                    type="number"
                    min="0"
                    max="80"
                    value={form.years_experience}
                    onChange={(e) =>
                      updateField("years_experience", e.target.value)
                    }
                    placeholder="e.g., 10"
                  />
                </div>
                <div className="auth-field full-width">
                  <label htmlFor="pe_website">Website</label>
                  <input
                    id="pe_website"
                    type="url"
                    maxLength={255}
                    value={form.website}
                    onChange={(e) => updateField("website", e.target.value)}
                    placeholder="https://your-website.com"
                  />
                </div>
              </div>
            </div>
          )}
          {activeTab === "privacy" && (
            <div className="modal-tab-panel" role="tabpanel">
              <h2>Visibility</h2>
              <p className="form-hint">
                Choose who can view your public profile. Private profiles are
                only visible to you and authorized managers.
              </p>
              <div className="radio-group">
                <label className="radio-option">
                  <input
                    type="radio"
                    name="profile_visibility"
                    value="public"
                    checked={form.profile_visibility === "public"}
                    onChange={() => updateField("profile_visibility", "public")}
                  />
                  <span>Public</span>
                  <span className="radio-description">
                    Visible to everyone on the internet
                  </span>
                </label>
                <label className="radio-option">
                  <input
                    type="radio"
                    name="profile_visibility"
                    value="private"
                    checked={form.profile_visibility === "private"}
                    onChange={() =>
                      updateField("profile_visibility", "private")
                    }
                  />
                  <span>Private</span>
                  <span className="radio-description">Only visible to you</span>
                </label>
              </div>
              <div className="form-group" style={{ marginTop: "1.5rem" }}>
                <h4>Section visibility</h4>
                <p className="form-hint">
                  Each section inherits the profile visibility unless
                  overridden.
                </p>
                <label className="section-visibility-option">
                  <input
                    type="checkbox"
                    name="section_profile"
                    checked={
                      profile?.section_visibility?.profile === "public" ||
                      (!profile?.section_visibility?.profile &&
                        form.profile_visibility === "public")
                    }
                    onChange={(e) =>
                      setProfile((prev) => ({
                        ...prev,
                        section_visibility: {
                          ...prev!.section_visibility,
                          profile: e.target.checked ? "public" : "private",
                        },
                      }))
                    }
                  />
                  <span>Profile tab</span>
                </label>
                <label className="section-visibility-option">
                  <input
                    type="checkbox"
                    name="section_player"
                    checked={
                      profile?.section_visibility?.player === "public" ||
                      (!profile?.section_visibility?.player &&
                        form.profile_visibility === "public")
                    }
                    onChange={(e) =>
                      setProfile((prev) => ({
                        ...prev,
                        section_visibility: {
                          ...prev!.section_visibility,
                          player: e.target.checked ? "public" : "private",
                        },
                      }))
                    }
                  />
                  <span>Player portfolio</span>
                </label>
                <label className="section-visibility-option">
                  <input
                    type="checkbox"
                    name="section_coach"
                    checked={
                      profile?.section_visibility?.coach === "public" ||
                      (!profile?.section_visibility?.coach &&
                        form.profile_visibility === "public")
                    }
                    onChange={(e) =>
                      setProfile((prev) => ({
                        ...prev,
                        section_visibility: {
                          ...prev!.section_visibility,
                          coach: e.target.checked ? "public" : "private",
                        },
                      }))
                    }
                  />
                  <span>Coach portfolio</span>
                </label>
                <label className="section-visibility-option">
                  <input
                    type="checkbox"
                    name="section_dashboard"
                    checked={
                      profile?.section_visibility?.dashboard === "public" ||
                      (!profile?.section_visibility?.dashboard &&
                        form.profile_visibility === "public")
                    }
                    onChange={(e) =>
                      setProfile((prev) => ({
                        ...prev,
                        section_visibility: {
                          ...prev!.section_visibility,
                          dashboard: e.target.checked ? "public" : "private",
                        },
                      }))
                    }
                  />
                  <span>Dashboard</span>
                </label>
                <label className="section-visibility-option">
                  <input
                    type="checkbox"
                    name="section_photos"
                    checked={
                      profile?.section_visibility?.photos === "public" ||
                      (!profile?.section_visibility?.photos &&
                        form.profile_visibility === "public")
                    }
                    onChange={(e) =>
                      setProfile((prev) => ({
                        ...prev,
                        section_visibility: {
                          ...prev!.section_visibility,
                          photos: e.target.checked ? "public" : "private",
                        },
                      }))
                    }
                  />
                  <span>Photos gallery</span>
                </label>
                <label className="section-visibility-option">
                  <input
                    type="checkbox"
                    name="section_videos"
                    checked={
                      profile?.section_visibility?.videos === "public" ||
                      (!profile?.section_visibility?.videos &&
                        form.profile_visibility === "public")
                    }
                    onChange={(e) =>
                      setProfile((prev) => ({
                        ...prev,
                        section_visibility: {
                          ...prev!.section_visibility,
                          videos: e.target.checked ? "public" : "private",
                        },
                      }))
                    }
                  />
                  <span>Videos gallery</span>
                </label>
                <label className="section-visibility-option">
                  <input
                    type="checkbox"
                    name="section_about"
                    checked={
                      profile?.section_visibility?.about === "public" ||
                      (!profile?.section_visibility?.about &&
                        form.profile_visibility === "public")
                    }
                    onChange={(e) =>
                      setProfile((prev) => ({
                        ...prev,
                        section_visibility: {
                          ...prev!.section_visibility,
                          about: e.target.checked ? "public" : "private",
                        },
                      }))
                    }
                  />
                  <span>About section</span>
                </label>
                <label className="section-visibility-option">
                  <input
                    type="checkbox"
                    name="section_training"
                    checked={
                      profile?.section_visibility?.training === "public" ||
                      (!profile?.section_visibility?.training &&
                        form.profile_visibility === "public")
                    }
                    onChange={(e) =>
                      setProfile((prev) => ({
                        ...prev,
                        section_visibility: {
                          ...prev!.section_visibility,
                          training: e.target.checked ? "public" : "private",
                        },
                      }))
                    }
                  />
                  <span>Official training history (explicit opt-in)</span>
                </label>
              </div>
            </div>
          )}
          {activeTab === "portfolio" && (
            <div className="modal-tab-panel" role="tabpanel">
              <ProfileHistoryManager profile={profile as never} />
            </div>
          )}
          {activeTab === "media" && (
            <div className="modal-tab-panel" role="tabpanel">
              <ProfileImageFields
                profile={profile as never}
                onUpdated={(updated) => setProfile(updated as never)}
              />
              <ProfilePhotoManager />
              <ProfileVideoManager />
            </div>
          )}
        </div>

        <div className="profile-actions" style={{ marginTop: "1rem" }}>
          {viewSlug && (
            <Link
              to={`/profiles/${viewSlug}`}
              className="btn btn-primary"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.5rem",
              }}
            >
              <Eye size={16} /> View public profile
            </Link>
          )}
          <button
            type="submit"
            className="btn btn-primary"
            disabled={saving}
            style={{ marginLeft: "0.5rem" }}
          >
            {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>
    </div>
  );
}
