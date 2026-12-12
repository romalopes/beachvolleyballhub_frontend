import { useEffect, useRef, useState } from "react";
import { api, type ProfileResponse } from "../../api";
import { X, Eye } from "lucide-react";
import { ProfileHistoryManager } from "./ProfileHistoryManager";
import { ProfilePhotoManager } from "./ProfilePhotoManager";
import { ProfileVideoManager } from "./ProfileVideoManager";
import { ProfileImageFields } from "./ProfileImageFields";

interface PublicProfileEditorProps {
  profile: ProfileResponse["profile"];
  onClose: () => void;
  onSave: (updated: ProfileResponse["profile"]) => void;
}

const SECTION_KEYS = [
  { key: "profile", label: "Profile tab" },
  { key: "player", label: "Player portfolio" },
  { key: "coach", label: "Coach portfolio" },
  { key: "dashboard", label: "Dashboard" },
  { key: "photos", label: "Photos gallery" },
  { key: "videos", label: "Videos gallery" },
  { key: "about", label: "About section" },
  { key: "training", label: "Official training history (explicit opt-in)" },
] as const;

export function PublicProfileEditor({
  profile,
  onClose,
  onSave,
}: PublicProfileEditorProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState(0);
  const modalRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const focusable = () =>
      Array.from(
        modalRef.current?.querySelectorAll<HTMLElement>(
          "button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]",
        ) || [],
      ).filter((element) => element.offsetParent !== null);
    focusable()[0]?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusable();
      if (!items.length) return;
      const first = items[0],
        last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previous?.focus();
    };
  }, [onClose]);
  const [formData, setFormData] = useState({
    display_name: profile.display_name || "",
    bio: profile.bio || "",
    nationality: profile.nationality || "",
    languages: profile.languages || "",
    years_experience:
      profile.years_experience != null ? String(profile.years_experience) : "",
    website: profile.website || "",
    profile_visibility: profile.profile_visibility || "private",
    section_visibility: { ...(profile.section_visibility || {}) } as Record<
      string,
      "public" | "private"
    >,
  });

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    const { name, value, type, checked } = e.target as HTMLInputElement;
    if (name.startsWith("section_")) {
      const sectionKey = name.replace("section_", "");
      setFormData((prev) => ({
        ...prev,
        section_visibility: {
          ...prev.section_visibility,
          [sectionKey]:
            type === "checkbox"
              ? checked
                ? "public"
                : "private"
              : (value as "public" | "private"),
        },
      }));
    } else {
      setFormData((prev) => ({ ...prev, [name]: value }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        profile_visibility: formData.profile_visibility,
        display_name: formData.display_name || null,
        bio: formData.bio || null,
        nationality: formData.nationality || null,
        languages: formData.languages || null,
        years_experience: formData.years_experience
          ? parseInt(formData.years_experience, 10)
          : null,
        website: formData.website || null,
        section_visibility: formData.section_visibility,
      };
      const response = await api.updateMyPublicProfile(payload);
      onSave(response.profile);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save profile.");
    } finally {
      setSaving(false);
    }
  };

  const handlePreview = () => {
    const slug =
      (profile as { slug?: string; account_id?: number }).slug ||
      (profile as { account_id?: number }).account_id;
    if (slug) window.open(`/profiles/${slug}`, "_blank");
  };

  return (
    <div className="profile-editor-modal-overlay" onClick={onClose}>
      <div
        ref={modalRef}
        className="profile-editor-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="public-profile-editor-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="modal-header">
          <h2 id="public-profile-editor-title">Edit public profile</h2>
          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={24} />
          </button>
        </header>
        {error && <div className="modal-error">{error}</div>}
        <div className="profile-editor-body">
          <div
            className="modal-tabs"
            role="tablist"
            aria-label="Editor sections"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 0}
              className={"modal-tab" + (activeTab === 0 ? " active" : "")}
              onClick={() => setActiveTab(0)}
            >
              Profile
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 1}
              className={"modal-tab" + (activeTab === 1 ? " active" : "")}
              onClick={() => setActiveTab(1)}
            >
              Privacy
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 2}
              className={"modal-tab" + (activeTab === 2 ? " active" : "")}
              onClick={() => setActiveTab(2)}
            >
              Portfolio
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 3}
              className={"modal-tab" + (activeTab === 3 ? " active" : "")}
              onClick={() => setActiveTab(3)}
            >
              Media
            </button>
          </div>
          {activeTab <= 1 && (
            <form onSubmit={handleSubmit}>
              <div className="modal-content">
                {activeTab === 0 && (
                  <div className="modal-tab-panel" role="tabpanel">
                    <div className="form-grid">
                      <div className="form-group">
                        <label htmlFor="pe_display_name">Display name</label>
                        <input
                          id="pe_display_name"
                          type="text"
                          name="display_name"
                          value={formData.display_name}
                          onChange={handleChange}
                          placeholder="Your public display name"
                        />
                      </div>
                      <div className="form-group">
                        <label htmlFor="pe_nationality">Nationality</label>
                        <input
                          id="pe_nationality"
                          type="text"
                          name="nationality"
                          value={formData.nationality}
                          onChange={handleChange}
                          placeholder="e.g., Brazil"
                        />
                      </div>
                      <div className="form-group">
                        <label htmlFor="pe_languages">Languages</label>
                        <input
                          id="pe_languages"
                          type="text"
                          name="languages"
                          value={formData.languages}
                          onChange={handleChange}
                          placeholder="e.g., Portuguese, English"
                        />
                      </div>
                      <div className="form-group">
                        <label htmlFor="pe_years">Years of experience</label>
                        <input
                          id="pe_years"
                          type="number"
                          name="years_experience"
                          value={formData.years_experience}
                          onChange={handleChange}
                          min="0"
                          max="80"
                          placeholder="e.g., 10"
                        />
                      </div>
                      <div className="form-group full-width">
                        <label htmlFor="pe_bio">Bio</label>
                        <textarea
                          id="pe_bio"
                          name="bio"
                          value={formData.bio}
                          onChange={handleChange}
                          rows={4}
                          placeholder="Tell others about yourself..."
                        />
                      </div>
                      <div className="form-group full-width">
                        <label htmlFor="pe_website">Website</label>
                        <input
                          id="pe_website"
                          type="url"
                          name="website"
                          value={formData.website}
                          onChange={handleChange}
                          placeholder="https://your-website.com"
                        />
                      </div>
                    </div>
                  </div>
                )}
                {activeTab === 1 && (
                  <div className="modal-tab-panel" role="tabpanel">
                    <div className="form-group">
                      <span className="form-label">Profile visibility</span>
                      <div className="radio-group">
                        <label className="radio-option">
                          <input
                            type="radio"
                            name="profile_visibility"
                            value="public"
                            checked={formData.profile_visibility === "public"}
                            onChange={handleChange}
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
                            checked={formData.profile_visibility === "private"}
                            onChange={handleChange}
                          />
                          <span>Private</span>
                          <span className="radio-description">
                            Only visible to you
                          </span>
                        </label>
                      </div>
                    </div>
                    <div className="form-group">
                      <h4>Section visibility</h4>
                      <p className="form-hint">
                        Each section inherits the profile visibility unless
                        overridden.
                      </p>
                      {SECTION_KEYS.map((section) => (
                        <label
                          key={section.key}
                          className="section-visibility-option"
                        >
                          <input
                            type="checkbox"
                            name={"section_" + section.key}
                            checked={
                              formData.section_visibility[section.key] ===
                                "public" ||
                              (!formData.section_visibility[section.key] &&
                                formData.profile_visibility === "public")
                            }
                            onChange={handleChange}
                          />
                          <span>{section.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={onClose}
                >
                  <X size={16} /> Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handlePreview}
                >
                  <Eye size={16} /> Preview
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={saving}
                >
                  {saving ? "Saving..." : "Save changes"}
                </button>
              </div>
            </form>
          )}
          {activeTab === 2 && (
            <div className="modal-content" role="tabpanel">
              <ProfileHistoryManager profile={profile} />
            </div>
          )}
          {activeTab === 3 && (
            <div className="modal-content" role="tabpanel">
              <ProfileImageFields profile={profile} onUpdated={onSave} />
              <ProfilePhotoManager />
              <ProfileVideoManager />
            </div>
          )}
          {activeTab >= 2 && (
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onClose}
              >
                Close
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handlePreview}
              >
                <Eye size={16} /> Preview
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
