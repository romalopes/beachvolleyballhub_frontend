import { useEffect, useState } from "react";
import { api, type PublicProfileVisibility as ProfileVisibility, type ProfilePhoto } from "../../api";
import { AuthorizedImage } from "./AuthorizedImage";

export function ProfilePhotoManager() {
  const [photos, setPhotos] = useState<ProfilePhoto[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [caption, setCaption] = useState("");
  const [visibility, setVisibility] = useState<ProfileVisibility>("private");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { api.myProfilePhotos().then((r) => setPhotos(r.photos))
    .catch((e: Error) => setError(e.message)).finally(() => setLoading(false)); }, []);

  const upload = async (event?: React.SyntheticEvent) => {
    event?.preventDefault(); if (!file) return;
    setSaving(true); setError(null);
    try { const r = await api.uploadProfilePhoto(file, { caption: caption || null, visibility });
      setPhotos((old) => [...old, r.photo]); setFile(null); setCaption("");
    } catch (e) { setError(e instanceof Error ? e.message : "Upload failed"); }
    finally { setSaving(false); }
  };
  const update = async (id: number, body: { visibility?: ProfileVisibility; featured?: boolean }) => {
    try { const r = await api.updateProfilePhoto(id, body);
      setPhotos((old) => old.map((p) => p.id === id ? r.photo : body.featured ? { ...p, featured: false } : p));
    } catch (e) { setError(e instanceof Error ? e.message : "Update failed"); }
  };
  const remove = async (id: number) => {
    if (!window.confirm("Remove this photo from the gallery?")) return;
    await api.deleteProfilePhoto(id); setPhotos((old) => old.filter((p) => p.id !== id));
  };
  const move = async (index: number, offset: number) => {
    const next = [...photos], target = index + offset;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setPhotos(next);
    try { const r = await api.reorderProfilePhotos(next.map((p) => p.id)); setPhotos(r.photos); }
    catch (e) { setError(e instanceof Error ? e.message : "Reorder failed"); }
  };

  return <section className="profile-media-manager"><h3>Photo gallery</h3>
    <p className="form-hint">JPEG, PNG or WebP, up to 10 MB. New photos default to private. Maximum 30 photos.</p>
    {error && <p className="auth-flash auth-flash-error">{error}</p>}
    <div className="profile-media-upload">
      <label>Photo<input type="file" accept="image/jpeg,image/png,image/webp" required
        onChange={(e) => setFile(e.target.files?.[0] || null)} /></label>
      <label>Caption<input value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={500} /></label>
      <label>Visibility<select value={visibility} onChange={(e) => setVisibility(e.target.value as ProfileVisibility)}>
        <option value="private">Private</option><option value="public">Public</option></select></label>
      <button type="button" className="btn btn-primary" onClick={upload} disabled={saving || !file}>{saving ? "Uploading…" : "Upload photo"}</button>
    </div>
    {loading ? <p>Loading photos…</p> : <ul className="profile-photo-owner-list">
      {photos.map((photo, index) => <li key={photo.id}>
        <AuthorizedImage path={photo.image_path} alt={photo.caption || "Profile gallery"} />
        <div><strong>{photo.caption || "Untitled photo"}</strong><small>{photo.visibility}{photo.featured ? " · Featured" : ""}</small></div>
        <div className="profile-media-actions">
          <button type="button" onClick={() => update(photo.id, { visibility: photo.visibility === "public" ? "private" : "public" })}>
            Make {photo.visibility === "public" ? "private" : "public"}</button>
          {!photo.featured && <button type="button" onClick={() => update(photo.id, { featured: true })}>Feature</button>}
          <button type="button" disabled={index === 0} onClick={() => move(index, -1)} aria-label="Move photo up">↑</button>
          <button type="button" disabled={index === photos.length - 1} onClick={() => move(index, 1)} aria-label="Move photo down">↓</button>
          <button type="button" onClick={() => remove(photo.id)}>Delete</button>
        </div>
      </li>)}
      {!photos.length && <li>No gallery photos yet.</li>}
    </ul>}
  </section>;
}
