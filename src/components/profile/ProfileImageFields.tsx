import { useState } from "react";
import { api, type PublicProfileData } from "../../api";
import { AuthorizedImage } from "./AuthorizedImage";

function ImageField({ kind, profile, onUpdated }: {
  kind: "avatar" | "cover"; profile: PublicProfileData; onUpdated: (profile: PublicProfileData) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const path = kind === "avatar" ? profile.avatar_url : profile.cover_image_url;
  const upload = async () => {
    if (!file) return; setSaving(true); setError(null);
    try { const r = kind === "avatar" ? await api.uploadMyProfileAvatar(file) : await api.uploadMyProfileCover(file);
      onUpdated(r.profile); setFile(null);
    } catch (e) { setError(e instanceof Error ? e.message : "Upload failed"); }
    finally { setSaving(false); }
  };
  const remove = async () => {
    setSaving(true);
    try { if (kind === "avatar") await api.deleteMyProfileAvatar(); else await api.deleteMyProfileCover();
      onUpdated({ ...profile, [kind === "avatar" ? "avatar_url" : "cover_image_url"]: null });
    } catch (e) { setError(e instanceof Error ? e.message : "Remove failed"); }
    finally { setSaving(false); }
  };
  return <div className="profile-image-field">
    <h4>{kind === "avatar" ? "Profile photo" : "Cover image"}</h4>
    {path && <AuthorizedImage path={path} alt={kind} />}
    <input aria-label={`${kind} file`} type="file" accept="image/jpeg,image/png,image/webp"
      onChange={(e) => setFile(e.target.files?.[0] || null)} />
    <button type="button" className="btn btn-secondary" disabled={!file || saving} onClick={upload}>Upload</button>
    {path && <button type="button" className="btn btn-secondary" disabled={saving} onClick={remove}>Remove</button>}
    {error && <p className="auth-flash auth-flash-error">{error}</p>}
  </div>;
}

export function ProfileImageFields({ profile, onUpdated }: {
  profile: PublicProfileData; onUpdated: (profile: PublicProfileData) => void;
}) {
  return <section className="profile-image-fields"><h3>Header images</h3>
    <p className="form-hint">Images are validated and served through authorized profile endpoints.</p>
    <ImageField kind="avatar" profile={profile} onUpdated={onUpdated} />
    <ImageField kind="cover" profile={profile} onUpdated={onUpdated} />
  </section>;
}
