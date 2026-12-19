import { useCallback, useEffect, useRef, useState } from "react";
import {
  api,
  ApiValidationError,
  type CountryInput,
  type CountryOption,
} from "../../api";
import { useAuth } from "../../auth/AuthContext";
import SettingsLayout from "../../components/settings/SettingsLayout";
import EmptyState from "../../components/EmptyState";
import DeleteConfirm from "../../components/settings/DeleteConfirm";
import Pagination from "../../components/settings/Pagination";
import { Globe, MapPin, ShieldCheck } from "lucide-react";

const PER_PAGE = 25;

/**
 * Admin management for countries (`/settings/countries`).
 *
 * The catalogue is seeded (~160 rows), so filtering, sorting and paging happen
 * server-side via `GET /api/v1/admin/countries`. Editing is inline like the
 * other settings tables; countries referenced by an organisation or location
 * are protected from deletion by the API.
 */
export default function CountryList() {
  const { user } = useAuth();
  const isAdmin = user?.roles?.includes("admin") ?? false;

  const [countries, setCountries] = useState<CountryOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  // Toolbar state. The search box is debounced so typing does not fire a
  // request per keystroke.
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [bvbOnly, setBvbOnly] = useState(false);
  const [withOrgs, setWithOrgs] = useState(false);
  const [withLocations, setWithLocations] = useState(false);
  const [sortKey, setSortKey] = useState<"name" | "code" | "continent">("name");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // null = closed, "new" = creating, number = editing that row.
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [formName, setFormName] = useState("");
  const [formCode, setFormCode] = useState("");
  const [formContinent, setFormContinent] = useState("");
  const [formFlag, setFormFlag] = useState("");
  const [formBvb, setFormBvb] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [pendingDelete, setPendingDelete] = useState<CountryOption | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const load = useCallback(async (signal: { cancelled: boolean }) => {
    try {
      const data = await api.adminGetCountries({
        q: debouncedSearch || undefined,
        is_bvb_country: bvbOnly || undefined,
        has_organisations: withOrgs || undefined,
        has_locations: withLocations || undefined,
        sort: sortKey,
        order: sortOrder,
        page,
        per_page: PER_PAGE,
      });
      if (signal.cancelled) return;
      setCountries(data.countries);
      setTotalItems(data.meta?.total ?? data.countries.length);
      setTotalPages(Math.max(data.meta?.total_pages ?? 1, 1));
      setError(null);
    } catch (err) {
      if (signal.cancelled) return;
      setError(err instanceof Error ? err.message : "Failed to load countries.");
    } finally {
      if (!signal.cancelled) setLoading(false);
    }
  }, [debouncedSearch, bvbOnly, withOrgs, withLocations, sortKey, sortOrder, page]);

  useEffect(() => {
    if (!isAdmin) return;
    const signal = { cancelled: false };
    load(signal);
    return () => {
      signal.cancelled = true;
    };
  }, [isAdmin, load]);

  // Debounce the search box and restart from page 1 whenever any filter
  // changes — a filtered/sorted result set invalidates the current page.
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, bvbOnly, withOrgs, withLocations, sortKey, sortOrder]);

  if (!isAdmin) {
    return (
      <div className="page">
        <div className="admin-error">Not authorized.</div>
      </div>
    );
  }

  const startCreate = () => {
    setEditing("new");
    setFormName("");
    setFormCode("");
    setFormContinent("");
    setFormFlag("");
    setFormBvb(false);
    setFormError(null);
  };

  const startEdit = (country: CountryOption) => {
    setEditing(country.id);
    setFormName(country.name);
    setFormCode(country.code);
    setFormContinent(country.continent ?? "");
    setFormFlag(country.flag_emoji ?? "");
    setFormBvb(country.is_bvb_country ?? false);
    setFormError(null);
  };

  const closeForm = () => {
    setEditing(null);
    setFormError(null);
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!formName.trim() || !formCode.trim()) {
      setFormError("Name and code are required.");
      return;
    }
    setSaving(true);
    setFormError(null);
    const data: CountryInput = {
      name: formName.trim(),
      code: formCode.trim().toUpperCase(),
      continent: formContinent.trim(),
      flag_emoji: formFlag.trim() || null,
      is_bvb_country: formBvb,
    };
    try {
      if (editing === "new") {
        await api.adminCreateCountry(data);
      } else if (editing != null) {
        await api.adminUpdateCountry(editing, data);
      }
      closeForm();
      await load({ cancelled: false });
    } catch (err) {
      setFormError(
        err instanceof ApiValidationError
          ? err.errors.join(", ")
          : err instanceof Error
            ? err.message
            : "Failed to save the country.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await api.adminDeleteCountry(pendingDelete.id);
      setPendingDelete(null);
      await load({ cancelled: false });
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Failed to delete the country.");
    } finally {
      setDeleting(false);
    }
  };

  const sharedForm = (
    <form className="admin-form" onSubmit={handleSave}>
      {formError && <div className="auth-flash auth-flash-error">{formError}</div>}
      <div className="admin-field-row">
        <div className="admin-field">
          <label htmlFor="country-name">Name *</label>
          <input
            id="country-name"
            type="text"
            value={formName}
            onChange={(event) => setFormName(event.target.value)}
            placeholder="e.g. Australia"
            maxLength={100}
          />
        </div>
        <div className="admin-field">
          <label htmlFor="country-code">Code *</label>
          <input
            id="country-code"
            type="text"
            value={formCode}
            onChange={(event) => setFormCode(event.target.value)}
            placeholder="e.g. AU"
            maxLength={2}
          />
        </div>
        <div className="admin-field">
          <label htmlFor="country-continent">Continent</label>
          <input
            id="country-continent"
            type="text"
            value={formContinent}
            onChange={(event) => setFormContinent(event.target.value)}
            placeholder="e.g. Oceania"
            maxLength={50}
          />
        </div>
        <div className="admin-field">
          <label htmlFor="country-flag">Flag emoji</label>
          <input
            id="country-flag"
            type="text"
            value={formFlag}
            onChange={(event) => setFormFlag(event.target.value)}
            placeholder="🇦🇺"
            maxLength={8}
          />
        </div>
      </div>
      <label className="settings-toolbar-checkbox">
        <input
          type="checkbox"
          checked={formBvb}
          onChange={(event) => setFormBvb(event.target.checked)}
        />
        Beach volleyball nation
      </label>
      <div className="admin-form-actions">
        <button type="submit" className="admin-btn admin-btn-add" disabled={saving}>
          {saving ? "Saving..." : editing === "new" ? "Create Country" : "Save"}
        </button>
        <button type="button" className="admin-btn" onClick={closeForm} disabled={saving}>
          Cancel
        </button>
      </div>
    </form>
  );

  return (
    <SettingsLayout
      title="Countries"
      description="Manage the country catalogue used for locations, nationalities and the countries organisations represent."
      backTo="/settings"
      backLabel="Back to Settings"
      hero={{
        eyebrow: "Data management",
        highlights: [
          { icon: Globe, label: "Global catalogue" },
          { icon: ShieldCheck, label: "BVB nation flag" },
          { icon: MapPin, label: "Powers locations" },
        ],
        highlightsLabel: "Country management features",
        theme: "library-hero--settings",
      }}
      actions={
        <button
          type="button"
          className="admin-btn admin-btn-add settings-add-btn"
          onClick={startCreate}
          disabled={editing === "new"}
        >
          + New Country
        </button>
      }
    >
      {error && <div className="auth-flash auth-flash-error">{error}</div>}

      <div className="settings-toolbar">
        <div className="settings-toolbar-row">
          <input
            ref={searchInputRef}
            type="search"
            className="settings-toolbar-search"
            placeholder="Search by name or code..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Search countries"
          />
          <label className="settings-toolbar-checkbox">
            <input
              type="checkbox"
              checked={bvbOnly}
              onChange={(event) => setBvbOnly(event.target.checked)}
            />
            BVB nations only
          </label>
          <label className="settings-toolbar-checkbox">
            <input
              type="checkbox"
              checked={withOrgs}
              onChange={(event) => setWithOrgs(event.target.checked)}
            />
            Has organisations
          </label>
          <label className="settings-toolbar-checkbox">
            <input
              type="checkbox"
              checked={withLocations}
              onChange={(event) => setWithLocations(event.target.checked)}
            />
            Has locations
          </label>
          <select
            value={sortKey}
            onChange={(event) => setSortKey(event.target.value as typeof sortKey)}
            aria-label="Sort countries by"
          >
            <option value="name">Sort: Name</option>
            <option value="code">Sort: Code</option>
            <option value="continent">Sort: Continent</option>
          </select>
          <select
            value={sortOrder}
            onChange={(event) => setSortOrder(event.target.value as typeof sortOrder)}
            aria-label="Sort direction"
          >
            <option value="asc">Ascending</option>
            <option value="desc">Descending</option>
          </select>
        </div>
        <p className="settings-result-count">
          {loading ? "Loading..." : `${totalItems} countr${totalItems === 1 ? "y" : "ies"}`}
        </p>
      </div>

      {editing === "new" && sharedForm}

      {pendingDelete && (
        <DeleteConfirm
          entityName={pendingDelete.name}
          warning="Locations and organisations keep working, but they lose their link to this country. This action cannot be undone."
          onCancel={() => {
            setPendingDelete(null);
            setDeleteError(null);
          }}
          onConfirm={handleDelete}
          deleting={deleting}
          error={deleteError}
        />
      )}

      {loading ? (
        <div className="loading">Loading...</div>
      ) : countries.length === 0 ? (
        <EmptyState
          title="No countries found"
          description={
            debouncedSearch || bvbOnly || withOrgs || withLocations
              ? "Try adjusting the search or filters."
              : "Get started by adding a new country."
          }
        />
      ) : (
        <div className="admin-table-wrapper">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Country</th>
                <th>Code</th>
                <th>Continent</th>
                <th>BVB</th>
                <th>Orgs</th>
                <th>Locations</th>
                <th className="admin-table-actions-col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {countries.map((country) =>
                editing === country.id ? (
                  <tr key={country.id}>
                    <td colSpan={7}>{sharedForm}</td>
                  </tr>
                ) : (
                  <tr key={country.id}>
                    <td className="admin-table-name">
                      {country.flag_emoji ? `${country.flag_emoji} ` : ""}
                      {country.name}
                    </td>
                    <td>{country.code}</td>
                    <td>{country.continent || "—"}</td>
                    <td>
                      {country.is_bvb_country ? (
                        <span className="admin-table-status">BVB</span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>{country.organisation_count ?? "—"}</td>
                    <td>{country.location_count ?? "—"}</td>
                    <td className="admin-table-actions-col">
                      <div className="admin-table-actions">
                        <button
                          type="button"
                          className="admin-btn admin-btn-add"
                          onClick={() => startEdit(country)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="admin-btn admin-btn-remove"
                          onClick={() => {
                            setPendingDelete(country);
                            setDeleteError(null);
                          }}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      )}

      {!loading && totalPages > 1 && (
        <Pagination
          currentPage={page}
          totalPages={totalPages}
          totalItems={totalItems}
          itemsPerPage={PER_PAGE}
          onPageChange={setPage}
        />
      )}
    </SettingsLayout>
  );
}

