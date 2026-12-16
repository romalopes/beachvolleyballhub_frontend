import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { FormEvent } from "react";
import {
  AlertCircle,
  Archive,
  Building2,
  ChevronRight,
  ChevronDown,
  MapPin,
  Network,
  Plus,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  api,
  type Location,
  type Organisation,
  type OrganisationType,
} from "../api";
import { useAuth } from "../auth/AuthContext";
import EmptyState from "../components/EmptyState";
import LocationForm from "../components/locations/LocationForm";
import OrganisationTreeRow from "../components/OrganisationTreeRow";
import { useDebounce } from "../lib/debounce";

const ORGANISATION_TYPES: Array<{ value: OrganisationType; label: string }> = [
  { value: "international_federation", label: "International federation" },
  { value: "national_federation", label: "National federation" },
  { value: "state_federation", label: "State / regional federation" },
  { value: "club", label: "Club" },
  { value: "academy", label: "Academy" },
  { value: "school", label: "School" },
  { value: "association", label: "Association" },
  { value: "other", label: "Other" },
];

// Mirrors the server's limits so an obviously wrong file is refused before it is
// sent. The server stays the authority: this is a courtesy, not a check.
const LOGO_ACCEPT = "image/png,image/jpeg,image/gif,image/webp,image/svg+xml";

/**
 * Organisations are the hierarchical context a club or federation sits in — one
 * self-referencing tree rather than a table per level, so the depth is unbounded
 * and nothing here assumes a fixed number of tiers.
 *
 * Reading is open to any training manager, matching the server. What a given user
 * may *do* is per organisation rather than per role — a curator can edit all of
 * them, a club's owner only their own — so the controls are driven by the
 * `can_edit` and `can_delete` flags the API returns with each row. The role check
 * that remains is for *creating* one, which is a site-level act and genuinely is
 * admin-only.
 *
 * The logo is optional and goes up on its own multipart route, so this screen
 * never has to reason about two content types at once.
 */
export default function Organisations() {
  const { user } = useAuth();
  const navigate = useNavigate();
  // Creating a node asserts its place in the federation tree to every other club,
  // so this one really is admin-only. Everything else is per record.
  const isAdmin =
    !!user?.roles?.includes("admin") &&
    !(user as { real_admin?: unknown }).real_admin;

  const [organisations, setOrganisations] = useState<Organisation[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [searchTerm, setSearchTermRaw] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [typeFilter, setTypeFilter] = useState<OrganisationType | "all">("all");

  // Debounced search term: used for matching so we don't recompute on every keystroke.
  const debouncedSearchTerm = useDebounce(searchTerm, 220);

  // User's persistent expansion preferences (collapsed = folded). Absent id = open.
  const [userCollapsedIds, setUserCollapsedIds] = useState<Set<number>>(() => {
    try {
      const saved = localStorage.getItem("organisations-collapsed");
      return saved ? new Set(JSON.parse(saved)) : new Set();
    } catch {
      return new Set();
    }
  });

  // Persist user's collapsed state to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(
        "organisations-collapsed",
        JSON.stringify(Array.from(userCollapsedIds)),
      );
    } catch {
      // Ignore storage errors
    }
  }, [userCollapsedIds]);

  // Temporary expansions forced by search, so a match hidden under a collapsed
  // branch can be revealed without touching the user's saved preferences.
  const [searchExpandedIds, setSearchExpandedIds] = useState<Set<number>>(
    new Set(),
  );

  // Index into `matches` for the currently focused result.
  const [focusedIndex, setFocusedIndex] = useState(0);

  const treeRef = useRef<HTMLUListElement>(null);

  const load = useCallback(() => {
    // Every setState here is inside a promise callback, never synchronously in the
    // effect body — a synchronous one cascades an extra render on every load. Same
    // shape as Groups.
    // showArchived: false = active only; true = all (active + archived)
    const status = showArchived ? undefined : "active";
    const type = typeFilter === "all" ? undefined : typeFilter;
    return api
      // `tree`: the whole hierarchy in one response. This page only ever draws a
      // tree, so a page boundary here would strand children under parents that are
      // not in the response.
      .organisations(status, type, true)
      .then((page) => {
        setOrganisations(page.data);
        setError(null);
      })
      .catch((err: unknown) =>
        setError(
          err instanceof Error ? err.message : "Failed to load organisations.",
        ),
      );
  }, [showArchived, typeFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const replace = (saved: Organisation) => {
    setOrganisations((current) => [
      saved,
      ...current.filter((o) => o.id !== saved.id),
    ]);
  };

  // Effective collapsed state: a node is collapsed if the user folded it AND
  // search hasn't temporarily reopened it.
  const effectiveCollapsed = useMemo(() => {
    return new Set(
      [...userCollapsedIds].filter((id) => !searchExpandedIds.has(id)),
    );
  }, [userCollapsedIds, searchExpandedIds]);

  // Matches for the current (debounced) search term, in hierarchy order.
  const matches = useMemo(() => {
    const term = debouncedSearchTerm.toLowerCase().trim();
    if (!term) return [];

    const byParent = new Map<number | null, Organisation[]>();
    organisations.forEach((organisation) => {
      const siblings = byParent.get(organisation.parent_organisation_id) ?? [];
      siblings.push(organisation);
      byParent.set(organisation.parent_organisation_id, siblings);
    });

    const result: number[] = [];
    const walk = (parentId: number | null) => {
      const children = byParent.get(parentId) ?? [];
      for (const org of children) {
        if (
          org.name.toLowerCase().includes(term) ||
          org.acronym?.toLowerCase().includes(term) ||
          org.organisation_type.toLowerCase().includes(term) ||
          org.locality?.toLowerCase().includes(term)
        ) {
          result.push(org.id);
        }
        walk(org.id);
      }
    };
    walk(null);
    return result;
  }, [organisations, debouncedSearchTerm]);

  // Flattened visible rows: every organisation whose ancestors are all expanded,
  // in hierarchy order (parents before children). Does not set state during
  // render — matches and focus are derived from props.
  const visibleRows = useMemo(() => {
    const byParent = new Map<number | null, Organisation[]>();
    organisations.forEach((organisation) => {
      const siblings = byParent.get(organisation.parent_organisation_id) ?? [];
      siblings.push(organisation);
      byParent.set(organisation.parent_organisation_id, siblings);
    });

    const rows: Array<{
      id: number;
      depth: number;
      organisation: Organisation;
      isCollapsed: boolean;
      isMatch: boolean;
      isVisible: boolean;
    }> = [];

    const matchSet = new Set(matches);

    // Precompute ancestor paths for visibility checks.
    const byId = new Map(organisations.map((org) => [org.id, org]));
    const ancestorCollapsed = new Map<number, boolean>();
    const isAncestorVisible = (id: number): boolean => {
      const cached = ancestorCollapsed.get(id);
      if (cached !== undefined) return cached;
      const org = byId.get(id);
      if (!org || !org.parent_organisation_id) {
        ancestorCollapsed.set(id, false);
        return false;
      }
      const parentCollapsed = effectiveCollapsed.has(org.parent_organisation_id);
      const result = parentCollapsed || isAncestorVisible(org.parent_organisation_id);
      ancestorCollapsed.set(id, result);
      return result;
    };

    const term = debouncedSearchTerm.toLowerCase().trim();
    const isMatch = (org: Organisation) =>
      term &&
      (org.name.toLowerCase().includes(term) ||
        org.acronym?.toLowerCase().includes(term) ||
        org.organisation_type.toLowerCase().includes(term) ||
        org.locality?.toLowerCase().includes(term));

    const walk = (parentId: number | null, depth: number) => {
      const children = byParent.get(parentId) ?? [];
      for (const org of children) {
        const hidden = isAncestorVisible(org.id);
        const row = {
          id: org.id,
          depth,
          organisation: org,
          isCollapsed: effectiveCollapsed.has(org.id),
          isMatch: matchSet.has(org.id),
          isVisible: !hidden,
        };
        rows.push(row);
        if (!hidden) {
          walk(org.id, depth + 1);
        }
      }
    };

    walk(null, 0);

    return rows;
  }, [organisations, debouncedSearchTerm, effectiveCollapsed, matches]);

  // When the search term (debounced) changes, reset focus and expand ancestors of first match.
  useEffect(() => {
    const term = debouncedSearchTerm.trim();
    if (!term || matches.length === 0) {
      setSearchExpandedIds(new Set());
      setFocusedIndex(0);
      return;
    }

    // Build ancestor set for the first match.
    const firstMatchId = matches[0];
    const byId = new Map(organisations.map((org) => [org.id, org]));
    const ancestors = new Set<number>();
    let current = byId.get(firstMatchId);
    while (current?.parent_organisation_id) {
      ancestors.add(current.parent_organisation_id);
      current = byId.get(current.parent_organisation_id);
    }

    setSearchExpandedIds(ancestors);
    setFocusedIndex(0);
  }, [debouncedSearchTerm, matches, organisations]);

  // Scroll the focused match into view when it changes.
  useEffect(() => {
    if (matches.length === 0) return;
    const focusedId = matches[focusedIndex];
    const el = treeRef.current?.querySelector(
      `[data-organisation-id="${focusedId}"]`,
    );
    if (el && typeof (el as HTMLElement).scrollIntoView === "function") {
      (el as HTMLElement).scrollIntoView({
        block: "nearest",
        behavior: "smooth",
      });
    }
  }, [matches, focusedIndex]);

  const toggleCollapsed = (id: number) =>
    setUserCollapsedIds((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const matchingOrganisationCount = matches.length;

  // Expand All / Collapse All
  const expandAll = useCallback(() => {
    setUserCollapsedIds(new Set());
    setSearchExpandedIds(new Set());
  }, []);

  const collapseAll = useCallback(() => {
    const allWithChildren = new Set(
      organisations.filter((org) => org.child_count > 0).map((org) => org.id)
    );
    setUserCollapsedIds(allWithChildren);
    setSearchExpandedIds(new Set());
  }, [organisations]);

  const goToNextMatch = useCallback(() => {
    if (matches.length === 0) return;
    setFocusedIndex((i) => (i + 1) % matches.length);
  }, [matches]);

  const goToPreviousMatch = useCallback(() => {
    if (matches.length === 0) return;
    setFocusedIndex((i) => (i - 1 + matches.length) % matches.length);
  }, [matches]);

  const clearSearch = () => {
    setSearchTermRaw("");
    setSearchExpandedIds(new Set());
    setFocusedIndex(0);
  };

  return (
    <div className="page organisations-page organisations-library-page">
      <header className="organisations-library-hero">
        <div className="organisations-library-hero-copy">
          <span className="analysis-eyebrow">Organisation network</span>
          <h1>Organisations</h1>
          <p>Explore the federation, regional, club and academy structure behind your volleyball community.</p>
          <div className="organisations-library-highlights" aria-label="Organisation directory features">
            <span><Network size={14} /> Browse the hierarchy</span>
            <span><Building2 size={14} /> Find clubs and federations</span>
            <span><ShieldCheck size={14} /> Manage membership policies</span>
          </div>
        </div>
        {isAdmin && !showNew && (
          <button
            type="button"
            className="btn-primary organisations-library-create"
            onClick={() => setShowNew(true)}
          >
            <Plus size={17} />
            New organisation
          </button>
        )}
      </header>

      <section className="organisations-library-toolbar" aria-label="Organisation filters">
        <form
          className="organisations-library-search"
          role="search"
          onSubmit={(event) => event.preventDefault()}
        >
          <Search size={17} aria-hidden="true" />
          <input
            type="search"
            placeholder="Search organisations…"
            value={searchTerm}
            onChange={(event) => setSearchTermRaw(event.target.value)}
            aria-label="Search organisations"
          />
          {searchTerm && (
            <button type="button" aria-label="Clear search" onClick={clearSearch}>
              <X size={15} />
            </button>
          )}
          {matches.length > 0 && (
            <div className="organisations-search-results" aria-live="polite">
              <span>{matches.length} result{matches.length === 1 ? "" : "s"}</span>
              <button
                type="button"
                aria-label="Previous result"
                onClick={goToPreviousMatch}
                disabled={matches.length <= 1}
              >
                <ChevronRight size={12} className="rotate-180" />
              </button>
              <button
                type="button"
                aria-label="Next result"
                onClick={goToNextMatch}
                disabled={matches.length <= 1}
              >
                <ChevronRight size={12} />
              </button>
            </div>
          )}
        </form>

        <div className="organisations-status-tabs" role="group" aria-label="Filter organisations by status">
          <button
            type="button"
            className={!showArchived ? "active" : ""}
            aria-pressed={!showArchived}
            onClick={() => setShowArchived(false)}
          >
            Active
          </button>
          <button
            type="button"
            className={showArchived ? "active" : ""}
            aria-pressed={showArchived}
            onClick={() => setShowArchived(true)}
          >
            <Archive size={14} /> All statuses
          </button>
        </div>

        <div className="organisations-type-filter" role="group" aria-label="Filter organisations by type">
          {ORGANISATION_TYPES.map((t) => (
            <button
              key={t.value}
              type="button"
              className={typeFilter === t.value ? "active" : ""}
              aria-pressed={typeFilter === t.value}
              onClick={() => setTypeFilter(t.value)}
            >
              {t.label}
            </button>
          ))}
          <button
            type="button"
            className={typeFilter === "all" ? "active" : ""}
            aria-pressed={typeFilter === "all"}
            onClick={() => setTypeFilter("all")}
          >
            All types
          </button>
        </div>

        {visibleRows.length > 0 && (
          <div className="organisations-expand-controls">
            <button
              type="button"
              className="btn-outline"
              onClick={expandAll}
              aria-label="Expand all"
            >
              <ChevronDown size={14} /> Expand all
            </button>
            <button
              type="button"
              className="btn-outline"
              onClick={collapseAll}
              aria-label="Collapse all"
            >
              <ChevronRight size={14} /> Collapse all
            </button>
          </div>
        )}
      </section>

      <div className="organisations-library-heading">
        <div>
          <h2>Organisation directory</h2>
          <p>
            {searchTerm
              ? `${matchingOrganisationCount} matching organisation${matchingOrganisationCount === 1 ? "" : "s"}.`
              : `${organisations.length} organisation${organisations.length === 1 ? "" : "s"} across the network.`}
          </p>
        </div>
        {showArchived && <span className="organisations-filter-indicator"><Archive size={13} /> Archived included</span>}
      </div>

      {error && (
        <div className="admin-error" role="alert">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}
      {notice && !error && (
        <p className="admin-success" role="status">
          {notice}
        </p>
      )}

      {showNew && isAdmin && (
        <div className="organisations-library-create-panel">
          <NewOrganisationForm
            organisations={organisations}
            onCancel={() => setShowNew(false)}
            onCreated={(created, logoError) => {
              replace(created);
              setShowNew(false);
              if (logoError) {
                // The organisation exists; only the crest failed. Saying so is
                // better than a bare failure, which would read as "nothing happened".
                setNotice(null);
                setError(
                  `${created.name} was created, but the logo was not uploaded: ${logoError}`,
                );
              } else {
                setNotice(`${created.name} created.`);
              }
            }}
          />
        </div>
      )}
      {visibleRows.length === 0 ? (
        <EmptyState
          title="No organisations yet"
          description="An organisation is a club, academy or federation. Create the top of the tree first, then add what sits under it."
        />
      ) : (
        <section className="organisations-directory-panel" aria-label="Organisation hierarchy">
          <div className="organisations-directory-header" aria-hidden="true">
            <span className="organisations-directory-col organisations-directory-col--organisation">Organisation</span>
            <span className="organisations-directory-col organisations-directory-col--type">Type</span>
            <span className="organisations-directory-col organisations-directory-col--status">Status</span>
            <span className="organisations-directory-col organisations-directory-col--members">Members</span>
            <span className="organisations-directory-col organisations-directory-col--groups">Groups</span>
            <span className="organisations-directory-col organisations-directory-col--actions">Actions</span>
          </div>
          <ul
            ref={treeRef}
            className="organisations-tree"
            role="tree"
            aria-label="Organisation hierarchy"
          >
            {visibleRows
              .filter((row) => row.isVisible)
              .map((row) => (
                <OrganisationTreeRow
                  key={row.id}
                  row={{
                    ...row.organisation,
                    isCollapsed: row.isCollapsed,
                    isMatch: row.isMatch,
                    isFocused:
                      matches.length > 0 && row.id === matches[focusedIndex],
                  }}
                  onToggle={toggleCollapsed}
                  onSelect={(slug) => navigate(`/organisations/${slug}`)}
                />
              ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/**
 * The organisations that may be given as `id`'s parent: everything except `id`
 * itself and its descendants.
 *
 * Each of those is a cycle — A under B while B sits under A — which the server
 * rejects. Excluding them here means the selector never offers a choice that
 * cannot be saved, rather than offering it and reporting the refusal afterwards.
 * Walked from the flat list, which the tree view has already loaded.
 */
function parentCandidates(
  organisations: Organisation[],
  id: number,
): Organisation[] {
  const childrenOf = new Map<number, number[]>();
  organisations.forEach((candidate) => {
    if (candidate.parent_organisation_id === null) return;
    const siblings = childrenOf.get(candidate.parent_organisation_id) ?? [];
    siblings.push(candidate.id);
    childrenOf.set(candidate.parent_organisation_id, siblings);
  });

  const forbidden = new Set<number>([id]);
  const stack = [id];
  while (stack.length > 0) {
    const current = stack.pop() as number;
    (childrenOf.get(current) ?? []).forEach((childId) => {
      if (forbidden.has(childId)) return;
      forbidden.add(childId);
      stack.push(childId);
    });
  }

  return organisations.filter((candidate) => !forbidden.has(candidate.id));
}

/**
 * Create a brand-new organisation. Only an admin may do this, because a new node
 * asserts its place in the federation tree to every other club.
 */
function NewOrganisationForm({
  organisations,
  onCancel,
  onCreated,
}: {
  organisations: Organisation[];
  onCancel: () => void;
  onCreated: (created: Organisation, logoError: string | null) => void;
}) {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [type, setType] = useState<OrganisationType>("club");
  const [description, setDescription] = useState("");
  const [parentId, setParentId] = useState<number | null>(null);
  const [requiresApproval, setRequiresApproval] = useState(false);
  const [locationQuery, setLocationQuery] = useState("");
  const [locationCandidates, setLocationCandidates] = useState<Location[]>([]);
  const [selectedLocation, setSelectedLocation] = useState<Location | null>(null);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [logo, setLogo] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const locationQueryActive = locationQuery.trim().length >= 2;
  useEffect(() => {
    if (!locationQueryActive) return;

    let cancelled = false;
    api.locations({
      q: locationQuery.trim(),
      verification_status: "verified",
      status: "active",
      per_page: 20,
    }).then((result) => {
      if (!cancelled) setLocationCandidates(result.data);
    }).catch(() => {
      if (!cancelled) setLocationCandidates([]);
    });

    return () => {
      cancelled = true;
    };
  }, [locationQuery, locationQueryActive]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const created = await api.createOrganisation({
        name,
        ...(slug.trim() ? { slug: slug.trim() } : {}),
        organisation_type: type,
        description: description || null,
        parent_organisation_id: parentId,
        requires_approval: requiresApproval,
        default_location_id: selectedLocation?.id ?? null,
      });
      let logoError: string | null = null;
      if (logo) {
        try {
          await api.uploadOrganisationLogo(created.id, logo);
        } catch (err) {
          logoError = err instanceof Error ? err.message : "Logo upload failed.";
        }
      }
      onCreated(created, logoError);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create organisation.");
    } finally {
      setBusy(false);
    }
  };

  const candidates = useMemo(
    () => parentCandidates(organisations, -1),
    [organisations],
  );

  return (
    <form className="organisations-new-form" onSubmit={handleSubmit}>
      <h3>New organisation</h3>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="form-row">
        <label htmlFor="new-name">Name</label>
        <input
          id="new-name"
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
          disabled={busy}
          autoFocus
        />
      </div>
      <div className="form-row">
        <label htmlFor="new-slug">Slug (optional)</label>
        <input
          id="new-slug"
          type="text"
          value={slug}
          onChange={(event) => setSlug(event.target.value)}
          disabled={busy}
          placeholder="generated-from-name"
        />
        <p className="field-hint">Used in the organisation URL. Leave blank to generate it from the name.</p>
      </div>
      <div className="form-row">
        <label htmlFor="new-type">Type</label>
        <select
          id="new-type"
          value={type}
          onChange={(event) => setType(event.target.value as OrganisationType)}
          disabled={busy}
        >
          {ORGANISATION_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </div>
      <div className="form-row">
        <label htmlFor="new-description">Description</label>
        <textarea
          id="new-description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          rows={3}
          disabled={busy}
        />
      </div>
      <div className="form-row">
        <label htmlFor="new-parent">Parent organisation</label>
        <select
          id="new-parent"
          value={parentId ?? ""}
          onChange={(event) =>
            setParentId(event.target.value ? Number(event.target.value) : null)
          }
          disabled={busy}
        >
          <option value="">— No parent (top level) —</option>
          {candidates.map((candidate) => (
            <option key={candidate.id} value={candidate.id}>
              {candidate.name}
            </option>
          ))}
        </select>
      </div>
      <div className="form-row">
        <label className="organisations-approval-toggle" htmlFor="new-requires-approval">
          <input
            id="new-requires-approval"
            type="checkbox"
            checked={requiresApproval}
            onChange={(event) => setRequiresApproval(event.target.checked)}
            disabled={busy}
          />
          <span>
            Require approval for new members
            <small>New membership requests will remain pending until approved.</small>
          </span>
        </label>
      </div>
      <section className="organisations-new-location" aria-labelledby="new-location-heading">
        <h4 id="new-location-heading">Default location (optional)</h4>
        <p className="field-hint">
          Search for an active verified venue, or create a new one. The selected venue
          will be attached to the organisation and used as its default.
        </p>
        {selectedLocation && (
          <div className="organisations-new-location-selected" role="status">
            <span>
              <MapPin size={14} aria-hidden="true" />
              {selectedLocation.name}
              {selectedLocation.locality ? ` — ${selectedLocation.locality}` : ""}
            </span>
            <button
              type="button"
              className="admin-btn"
              onClick={() => {
                setSelectedLocation(null);
                setLocationNotice(null);
              }}
              disabled={busy}
            >
              Clear
            </button>
          </div>
        )}
        <div className="form-row">
          <label htmlFor="new-location-search">Search locations</label>
          <input
            id="new-location-search"
            type="search"
            placeholder="Search verified locations"
            value={locationQuery}
            onChange={(event) => {
              const nextQuery = event.target.value;
              setLocationQuery(nextQuery);
              if (nextQuery.trim().length < 2) setLocationCandidates([]);
            }}
            disabled={busy}
          />
        </div>
        {locationQueryActive && (
          locationCandidates.length === 0 ? (
            <p className="field-hint">No verified location matches that search.</p>
          ) : (
            <ul className="organisations-add-results">
              {locationCandidates.map((location) => (
                <li key={location.id}>
                  <span>
                    {location.name}
                    {location.locality ? ` — ${location.locality}` : ""}
                  </span>
                  <button
                    type="button"
                    className="admin-btn"
                    disabled={busy}
                    onClick={() => {
                      setSelectedLocation(location);
                      setLocationNotice(`${location.name} selected as the default location.`);
                    }}
                  >
                    {selectedLocation?.id === location.id ? "Selected" : "Select"}
                  </button>
                </li>
              ))}
            </ul>
          )
        )}
        <LocationForm
          mode="create"
          idPrefix="new-organisation"
          onCreated={async (location) => {
            const verified = await api.verifyLocation(location.id);
            setLocationCandidates((current) => [
              verified,
              ...current.filter((candidate) => candidate.id !== verified.id),
            ]);
            setSelectedLocation(verified);
            setLocationNotice(`${verified.name} created and selected as the default location.`);
          }}
        />
        {locationNotice && <p className="field-hint" role="status">{locationNotice}</p>}
      </section>
      <div className="form-row">
        <label htmlFor="new-logo">Logo (optional)</label>
        <input
          id="new-logo"
          type="file"
          accept={LOGO_ACCEPT}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) setLogo(file);
          }}
          disabled={busy}
        />
      </div>
      <div className="form-actions">
        <button type="button" className="admin-btn" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        <button type="submit" className="admin-btn admin-btn-primary" disabled={busy}>
          {busy ? "Creating…" : "Create"}
        </button>
      </div>
    </form>
  );
}


