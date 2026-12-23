import { useEffect, useState } from "react";
import { FileText, Mail, Sliders, Banknote, Sun } from "lucide-react";
import { api, type AppConfiguration, type AppSettingRow } from "../../api";
import { useAuth } from "../../auth/AuthContext";
import SettingsLayout from "../../components/settings/SettingsLayout";
import CustomSettingsTable from "../../components/settings/CustomSettingsTable";
import {
  APPEARANCE_ALLOWED_CHANGED_EVENT,
  APPEARANCE_PREFERENCES,
  normalizeAllowedAppearances,
  type AppearancePreference,
} from "../../theme/appearance";

const DEFAULT_FORM: AppConfiguration = {
  logs_saved_to_database: true,
  use_test_email: false,
  test_email: "romalopes@yahoo.com.br",
  bank_name: "",
  bank_account_name: "",
  bank_bsb: "",
  bank_account: "",
  allowed_appearances: [...APPEARANCE_PREFERENCES],
};

/** Friendly labels for the appearance checkboxes (matches the user toggle). */
const APPEARANCE_LABELS: Record<AppearancePreference, string> = {
  light: "Light",
  dark: "Dark",
  system: "System",
  automatic: "Automatic (sunrise/sunset)",
};

/**
 * Global Configuration page (admin-only, `/settings/configuration`).
 *
 * Two sections:
 *  1. Built-in toggles stored in the backend's app_settings table. Mirrors
 *     the wine words project's Configuration page (`/admin/configuration`):
 *     a "Save logs to database" audit-trail toggle plus the email test-mode
 *     toggle (redirect every outgoing email to the configured test address).
 *  2. A custom-settings table listing every other app_settings row, with
 *     inline value editing plus add/delete for arbitrary new key/value pairs.
 */
export default function ConfigurationSettings() {
  const { user } = useAuth();
  const isAdmin = user?.roles?.includes("admin") ?? false;
  const [form, setForm] = useState<AppConfiguration>(DEFAULT_FORM);
  const [saved, setSaved] = useState<AppConfiguration | null>(null);
  const [rows, setRows] = useState<AppSettingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rowsError, setRowsError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [newKey, setNewKey] = useState("");
  const [newValue, setNewValue] = useState("");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Record<string, string>>({});
  const [rowBusy, setRowBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    (async () => {
      try {
        const [data, settings] = await Promise.all([
          api.getConfiguration(),
          api.appSettings(),
        ]);
        if (cancelled) return;
        const next: AppConfiguration = {
          logs_saved_to_database: data?.logs_saved_to_database !== false,
          use_test_email: data?.use_test_email === true,
          test_email: data?.test_email ?? "romalopes@yahoo.com.br",
          bank_name: data?.bank_name ?? "",
          bank_account_name: data?.bank_account_name ?? "",
          bank_bsb: data?.bank_bsb ?? "",
          bank_account: data?.bank_account ?? "",
          allowed_appearances: normalizeAllowedAppearances(
            data?.allowed_appearances,
          ),
        };
        setForm(next);
        setSaved(next);
        setRows(settings?.settings ?? []);
        setError(null);
        setRowsError(null);
      } catch (err: unknown) {
        if (!cancelled)
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load configuration.",
          );
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  if (!isAdmin) {
    return (
      <div className="page">
        <div className="admin-error">Not authorized.</div>
      </div>
    );
  }

  const customRows = rows.filter(
    (row) =>
      ![
        "logs_enabled",
        "test",
        "test_email",
        "bank_name",
        "bank_account_name",
        "bank_bsb",
        "bank_account",
        "allowed_appearances",
      ].includes(row.key),
  );

  const dirty =
    saved === null || JSON.stringify(form) !== JSON.stringify(saved);

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const data = await api.updateConfiguration(form);
      const next: AppConfiguration = {
        logs_saved_to_database: data?.logs_saved_to_database !== false,
        use_test_email: data?.use_test_email === true,
        test_email: data?.test_email ?? form.test_email,
        bank_name: data?.bank_name ?? form.bank_name,
        bank_account_name: data?.bank_account_name ?? form.bank_account_name,
        bank_bsb: data?.bank_bsb ?? form.bank_bsb,
        bank_account: data?.bank_account ?? form.bank_account,
        allowed_appearances: normalizeAllowedAppearances(
          data?.allowed_appearances ?? form.allowed_appearances,
        ),
      };
      setForm(next);
      setSaved(next);
      setSavedAt(new Date());
      // Let any mounted ThemeProvider re-read the newly saved allowed set.
      try {
        window.dispatchEvent(new CustomEvent(APPEARANCE_ALLOWED_CHANGED_EVENT));
      } catch {
        // Non-fatal: the provider will also refresh on next mount.
      }
      setRows((prev) =>
        prev.map((row) =>
          row.key === "logs_enabled"
            ? { ...row, value: String(next.logs_saved_to_database) }
            : row.key === "test"
              ? { ...row, value: String(next.use_test_email) }
              : row.key === "test_email"
                ? { ...row, value: next.test_email }
                : row,
        ),
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to save configuration.",
      );
    } finally {
      setSaving(false);
    }
  }

  // Toggle one appearance option, keeping canonical order and refusing to
  // clear the last remaining option (at least one appearance must stay valid).
  function toggleAllowedAppearance(
    value: AppearancePreference,
    checked: boolean,
  ) {
    setForm((f) => {
      const current = f.allowed_appearances;
      if (checked) {
        const next = APPEARANCE_PREFERENCES.filter(
          (pref) => pref === value || current.includes(pref),
        );
        return { ...f, allowed_appearances: [...next] };
      }
      const next = current.filter((pref) => pref !== value);
      if (next.length === 0) return f;
      return { ...f, allowed_appearances: next };
    });
  }

  async function handleAddRow(event: React.FormEvent) {
    event.preventDefault();
    const key = newKey.trim();
    if (!key) {
      setRowsError("Key can't be blank.");
      return;
    }
    setAdding(true);
    setRowsError(null);
    try {
      const created = await api.createAppSetting({ key, value: newValue });
      setRows((prev) =>
        [...prev, created].sort((a, b) => a.key.localeCompare(b.key)),
      );
      setNewKey("");
      setNewValue("");
    } catch (err: unknown) {
      setRowsError(
        err instanceof Error ? err.message : "Failed to add setting.",
      );
    } finally {
      setAdding(false);
    }
  }

  async function handleUpdateRow(key: string) {
    setRowBusy(key);
    setRowsError(null);
    try {
      const updated = await api.updateAppSetting(key, editing[key] ?? "");
      setRows((prev) => prev.map((row) => (row.key === key ? updated : row)));
      setEditing((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    } catch (err: unknown) {
      setRowsError(
        err instanceof Error ? err.message : "Failed to update setting.",
      );
    } finally {
      setRowBusy(null);
    }
  }

  async function handleDeleteRow(key: string) {
    if (!window.confirm(`Delete setting "${key}"?`)) return;
    setRowBusy(key);
    setRowsError(null);
    try {
      await api.deleteAppSetting(key);
      setRows((prev) => prev.filter((row) => row.key !== key));
    } catch (err: unknown) {
      setRowsError(
        err instanceof Error ? err.message : "Failed to delete setting.",
      );
    } finally {
      setRowBusy(null);
    }
  }

  return (
    <SettingsLayout
      title="Configuration"
      description="Global application settings. Changes take effect immediately for every user of the system."
      backTo="/settings"
      backLabel="Back to Settings"
      hero={{
        eyebrow: "System configuration",
        highlights: [
          { icon: Sliders, label: "Global settings" },
          { icon: Sun, label: "Appearance options" },
          { icon: FileText, label: "Log persistence" },
          { icon: Mail, label: "Test email mode" },
          { icon: Banknote, label: "Bank information" },
        ],
        highlightsLabel: "Configuration features",
        theme: "library-hero--settings",
      }}
    >
      {loading ? (
        <div className="loading">Loading configuration...</div>
      ) : (
        <form onSubmit={handleSave} className="config-form">
          <section className="config-section">
            <h2>Appearance</h2>
            <p className="config-description">
              Choose which appearance options users can select. Only the
              checked options are offered in the appearance control; at least
              one must remain enabled. For example, leaving only “Light”
              checked restricts every user to the Day theme.
            </p>
            <fieldset className="config-checkbox-group">
              <legend className="config-field-label">Allowed appearances</legend>
              {APPEARANCE_PREFERENCES.map((value) => {
                const checked = form.allowed_appearances.includes(value);
                const isLastRemaining =
                  checked && form.allowed_appearances.length === 1;
                return (
                  <label className="config-checkbox" key={value}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        toggleAllowedAppearance(value, e.target.checked)
                      }
                      disabled={saving || isLastRemaining}
                    />
                    <span>{APPEARANCE_LABELS[value]}</span>
                  </label>
                );
              })}
            </fieldset>
          </section>

          <section className="config-section">
            <h2>Logs</h2>
            <label className="config-checkbox">
              <input
                type="checkbox"
                checked={form.logs_saved_to_database}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    logs_saved_to_database: e.target.checked,
                  }))
                }
                disabled={saving}
              />
              <span>Save logs to database</span>
            </label>
            <p className="config-description">
              When enabled (default), every audited action is persisted to the
              database audit trail shown on the Logs page. When disabled, no new
              database log entries are written — the application log file is
              unaffected.
            </p>
          </section>

          <section className="config-section">
            <h2>Email test mode</h2>
            <label className="config-checkbox">
              <input
                type="checkbox"
                checked={form.use_test_email}
                onChange={(e) =>
                  setForm((f) => ({ ...f, use_test_email: e.target.checked }))
                }
                disabled={saving}
              />
              <span>Redirect all emails to the test address</span>
            </label>
            <p className="config-description">
              When enabled, every outgoing email is sent to the test address below
              instead of its real recipients, with a [TEST] subject prefix. Use
              this to safely verify email flows without emailing real users.
            </p>
            <label className="config-field">
              <span className="config-field-label">Test email address</span>
              <input
                type="email"
                value={form.test_email}
                onChange={(e) =>
                  setForm((f) => ({ ...f, test_email: e.target.value }))
                }
                disabled={saving}
                placeholder="romalopes@yahoo.com.br"
              />
            </label>
          </section>

          <section className="config-section">
            <h2>Bank information</h2>
            <p className="config-description">
              These details appear on generated invoice PDFs for payment
              instructions. Configured via environment variables by default;
              override here to customise without redeploying.
            </p>
            <div className="config-grid">
              <label className="config-field">
                <span className="config-field-label">Bank name</span>
                <input
                  type="text"
                  value={form.bank_name}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, bank_name: e.target.value }))
                  }
                  disabled={saving}
                  placeholder="e.g. Commonwealth Bank"
                />
              </label>
              <label className="config-field">
                <span className="config-field-label">Account name</span>
                <input
                  type="text"
                  value={form.bank_account_name}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, bank_account_name: e.target.value }))
                  }
                  disabled={saving}
                  placeholder="e.g. Beach Volleyball Hub"
                />
              </label>
              <label className="config-field">
                <span className="config-field-label">BSB</span>
                <input
                  type="text"
                  value={form.bank_bsb}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, bank_bsb: e.target.value }))
                  }
                  disabled={saving}
                  placeholder="e.g. 062-000"
                />
              </label>
              <label className="config-field">
                <span className="config-field-label">Account number</span>
                <input
                  type="text"
                  value={form.bank_account}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, bank_account: e.target.value }))
                  }
                  disabled={saving}
                  placeholder="e.g. 12345678"
                />
              </label>
            </div>
          </section>

          <div className="config-actions">
            <button
              type="submit"
              className="admin-btn admin-btn-add"
              disabled={saving || !dirty}
            >
              {saving ? "Saving..." : "Save changes"}
            </button>
            {savedAt && !error && (
              <span className="config-saved">
                Saved at {savedAt.toLocaleTimeString()}
              </span>
            )}
            {error && (
              <span className="auth-flash auth-flash-error" role="alert">
                {error}
              </span>
            )}
          </div>
        </form>
      )}

      {!loading && (
        <section style={{ marginTop: 32 }}>
          <h2>Custom settings</h2>
          <p className="admin-table-name" style={{ fontWeight: "normal" }}>
            Extra key/value rows in the app_settings table. Add new rows with
            the form below; edit values inline or delete rows you no longer
            need. Built-in keys are managed in the sections above.
          </p>
          <form onSubmit={handleAddRow} style={{ margin: "12px 0" }}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <label>
                Key
                <input
                  type="text"
                  value={newKey}
                  onChange={(e) => setNewKey(e.target.value)}
                  disabled={adding}
                  placeholder="e.g. maintenance_banner"
                  style={{ display: "block", marginTop: 4, minWidth: 200 }}
                />
              </label>
              <label>
                Value
                <input
                  type="text"
                  value={newValue}
                  onChange={(e) => setNewValue(e.target.value)}
                  disabled={adding}
                  placeholder="e.g. true"
                  style={{ display: "block", marginTop: 4, minWidth: 200 }}
                />
              </label>
              <div style={{ alignSelf: "flex-end" }}>
                <button
                  type="submit"
                  className="admin-btn admin-btn-add"
                  disabled={adding || !newKey.trim()}
                >
                  {adding ? "Adding..." : "Add setting"}
                </button>
              </div>
            </div>
          </form>
          {rowsError && (
            <span className="auth-flash auth-flash-error" role="alert">
              {rowsError}
            </span>
          )}
          {customRows.length === 0 ? (
            <p className="admin-table-name" style={{ fontWeight: "normal" }}>
              No custom settings yet. Use the form above to add the first row.
            </p>
          ) : (
            <CustomSettingsTable
              rows={customRows}
              editing={editing}
              rowBusy={rowBusy}
              onEdit={(key, value) =>
                setEditing((prev) => ({ ...prev, [key]: value }))
              }
              onCancelEdit={(key) =>
                setEditing((prev) => {
                  const next = { ...prev };
                  delete next[key];
                  return next;
                })
              }
              onSave={handleUpdateRow}
              onDelete={handleDeleteRow}
            />
          )}
        </section>
      )}
    </SettingsLayout>
  );
}
