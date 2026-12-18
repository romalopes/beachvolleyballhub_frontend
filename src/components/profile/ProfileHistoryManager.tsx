import { useEffect, useState } from "react";
import { api, type PortfolioEntry, type PublicProfileData } from "../../api";

const KINDS = ["tournament", "team", "partnership", "organisation", "achievement", "training", "qualification", "upcoming", "experience"];
const blank = { kind: "tournament", title: "", result: "", starts_on: "", ends_on: "", notes: "", visibility: "private" as "private" | "public" };

export function ProfileHistoryManager({ profile }: { profile: PublicProfileData }) {
  const owners: { key: string; label: string; player_profile_id?: number; coach_profile_id?: number }[] = [
    ...(profile.player_profiles || []).map((p) => ({ key: `player:${p.id}`, label: `Player · ${p.display_name}`, player_profile_id: p.id })),
    ...(profile.coach_profiles || []).map((p) => ({ key: `coach:${p.id}`, label: `Coach · ${p.display_name}`, coach_profile_id: p.id })),
  ];
  const [entries, setEntries] = useState<PortfolioEntry[]>([]);
  const [owner, setOwner] = useState(owners[0]?.key || "");
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.myProfileHistory().then((r) => setEntries(r.profile_history_entries))
      .catch((e: Error) => setError(e.message)).finally(() => setLoading(false));
  }, []);
  const reset = () => { setEditing(null); setForm(blank); setOwner(owners[0]?.key || ""); };
  const edit = (entry: PortfolioEntry) => {
    setEditing(Number(entry.id));
    setOwner(entry.player_profile_id ? `player:${entry.player_profile_id}` : `coach:${entry.coach_profile_id}`);
    setForm({ kind: entry.kind, title: entry.title, result: entry.result || "", starts_on: entry.starts_on || "",
      ends_on: entry.ends_on || "", notes: entry.notes || "", visibility: entry.visibility || "private" });
  };
  const update = (key: keyof typeof blank, value: string) => setForm((old) => ({ ...old, [key]: value }));

  const submit = async (event?: React.SyntheticEvent) => {
    event?.preventDefault(); setSaving(true); setError(null);
    if (!form.title.trim()) { setError("A title is required."); setSaving(false); return; }
    const selected = owners.find((item) => item.key === owner);
    // Fallback: if owner doesn't match any known owner, try to find by player_profile_id/coach_profile_id
    const fallbackSelected = owners.find(
      (item) => item.player_profile_id?.toString() === (owner?.replace("player:", "") || "") || 
      item.coach_profile_id?.toString() === (owner?.replace("coach:", "") || "")
    );
    const effectiveSelected = selected || fallbackSelected;
    const body = { ...form, result: form.result || null, starts_on: form.starts_on || null,
      ends_on: form.ends_on || null, notes: form.notes || null,
      player_profile_id: effectiveSelected?.player_profile_id || null, coach_profile_id: effectiveSelected?.coach_profile_id || null };
    try {
      const response = editing ? await api.updateProfileHistory(editing, body) : await api.createProfileHistory(body);
      setEntries((old) => editing ? old.map((e) => e.id === editing ? response.profile_history_entry : e)
        : [response.profile_history_entry, ...old]);
      reset();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save history");
      // Log the body for debugging
      console.error("Profile history submit body:", body);
      console.error("Error:", e);
    } finally { setSaving(false); }
  };
  const remove = async (id: number) => {
    if (!window.confirm("Delete this self-reported entry?")) return;
    await api.deleteProfileHistory(id); setEntries((old) => old.filter((e) => e.id !== id));
  };

  if (!owners.length) return <p>Add a player or coach profile before recording sporting history.</p>;
  return <div className="profile-history-manager">
    <h3>Self-reported sporting history</h3>
    <p className="form-hint">Entries are labelled “Self-reported — not official”. Official BVBH records are read-only.</p>
    {error && <p className="auth-flash auth-flash-error">{error}</p>}
    <div className="profile-history-form">
      <label>Profile<select value={owner} onChange={(e) => setOwner(e.target.value)} required>
        {owners.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
      </select></label>
      <label>Kind<select value={form.kind} onChange={(e) => update("kind", e.target.value)}>
        {KINDS.map((kind) => <option key={kind} value={kind}>{kind.replaceAll("_", " ")}</option>)}
      </select></label>
      <label className="full-width">Title<input value={form.title} onChange={(e) => update("title", e.target.value)} required maxLength={200} /></label>
      <label>Start date<input type="date" value={form.starts_on} onChange={(e) => update("starts_on", e.target.value)} /></label>
      <label>End date<input type="date" value={form.ends_on} min={form.starts_on || undefined} onChange={(e) => update("ends_on", e.target.value)} /></label>
      <label>Result / position<input value={form.result} onChange={(e) => update("result", e.target.value)} /></label>
      <label>Visibility<select value={form.visibility} onChange={(e) => update("visibility", e.target.value)}>
        <option value="private">Private</option><option value="public">Public</option>
      </select></label>
      <label className="full-width">Notes<textarea value={form.notes} onChange={(e) => update("notes", e.target.value)} rows={2} /></label>
      <div className="full-width"><button type="button" className="btn btn-primary" onClick={submit} disabled={saving || !owner}>{saving ? "Saving…" : editing ? "Update entry" : "Add entry"}</button>
        {editing && <button type="button" className="btn btn-secondary" onClick={reset}>Cancel</button>}</div>
    </div>
    {loading ? <p>Loading history…</p> : <ul className="profile-history-owner-list">
      {entries.map((entry) => <li key={entry.id}>
        <div><strong>{entry.title}</strong><span> · {entry.kind.replaceAll("_", " ")} · {entry.visibility}</span>
          <small>Self-reported — not official{entry.profile_name ? ` · ${entry.profile_name}` : ""}</small></div>
        <div><button type="button" className="btn btn-secondary" onClick={() => edit(entry)}>Edit</button>
          <button type="button" className="btn btn-danger" onClick={() => remove(Number(entry.id))}>Delete</button></div>
      </li>)}
      {!entries.length && <li>No self-reported entries yet.</li>}
    </ul>}
  </div>;
}
