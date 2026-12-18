import { useEffect, useState } from "react";
import { api, type PublicProfileVisibility as ProfileVisibility, type VideoReference } from "../../api";

export function ProfileVideoManager() {
  const [videos, setVideos] = useState<VideoReference[]>([]);
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [visibility, setVisibility] = useState<ProfileVisibility>("public");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { api.myProfileVideos().then((r) => setVideos(r.videos))
    .catch((e: Error) => setError(e.message)).finally(() => setLoading(false)); }, []);

  const create = async (event?: React.SyntheticEvent) => {
    event?.preventDefault(); setSaving(true); setError(null);
    try { const r = await api.createProfileVideo({ video: { source_url: url, title, visibility }, reference: { title } });
      setVideos((old) => [...old, r.video]); setUrl(""); setTitle("");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not add video"); }
    finally { setSaving(false); }
  };
  const update = async (reference: VideoReference, changes: { title?: string; visibility?: ProfileVisibility }) => {
    try { const r = await api.updateProfileVideo(reference.id, {
      video: { visibility: changes.visibility }, reference: { title: changes.title } });
      setVideos((old) => old.map((v) => v.id === reference.id ? r.video : v));
    } catch (e) { setError(e instanceof Error ? e.message : "Update failed"); }
  };
  const rename = async (reference: VideoReference) => {
    const next = window.prompt("Gallery title", reference.title || reference.video.title || "");
    if (next?.trim()) await update(reference, { title: next.trim() });
  };
  const remove = async (id: number) => {
    if (!window.confirm("Remove this video from your gallery? The shared video catalogue record is not deleted.")) return;
    await api.deleteProfileVideo(id); setVideos((old) => old.filter((v) => v.id !== id));
  };

  return <section className="profile-media-manager"><h3>Video gallery</h3>
    <p className="form-hint">Uses the existing video catalogue and provider allowlist. Removing a gallery item does not delete the video.</p>
    {error && <p className="auth-flash auth-flash-error">{error}</p>}
    <div className="profile-media-upload">
      <label>Video URL<input type="url" value={url} onChange={(e) => setUrl(e.target.value)} required
        placeholder="https://www.youtube.com/watch?v=…" /></label>
      <label>Title<input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <label>Visibility<select value={visibility} onChange={(e) => setVisibility(e.target.value as ProfileVisibility)}>
        <option value="public">Public</option><option value="private">Private</option></select></label>
      <button type="button" className="btn btn-primary" onClick={create} disabled={saving || !url}>{saving ? "Adding…" : "Add video"}</button>
    </div>
    {loading ? <p>Loading videos…</p> : <ul className="profile-video-owner-list">
      {videos.map((reference) => <li key={reference.id}>
        <div><strong>{reference.title || reference.video.title || "Untitled video"}</strong>
          <small>{reference.video.provider_label} · {reference.video.visibility === "shared" ? "public" : "private"}</small></div>
        <div><a href={reference.external_url} target="_blank" rel="noreferrer noopener">Watch</a>
          <button type="button" onClick={() => rename(reference)}>Rename</button>
          <button type="button" onClick={() => update(reference, { visibility: reference.video.visibility === "shared" ? "private" : "public" })}>
            Make {reference.video.visibility === "shared" ? "private" : "public"}</button>
          <button type="button" onClick={() => remove(reference.id)}>Remove</button></div>
      </li>)}
      {!videos.length && <li>No gallery videos yet.</li>}
    </ul>}
  </section>;
}
