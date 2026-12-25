import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { FormEvent, KeyboardEvent as ReactKeyboardEvent } from "react";
import {
  AlertCircle,
  Archive,
  Building2,
  ChevronDown,
  ChevronRight,
  Globe,
  List,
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
import OrganisationActionsMenu, {
  type OrganisationRowAction,
} from "../components/OrganisationActionsMenu";
import OrganisationIdentity from "../components/OrganisationIdentity";
import OrganisationTreeRow from "../components/OrganisationTreeRow";
import { useDebounce } from "../lib/debounce";
import { useCountries } from "../utils/locationOptions";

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

// Region names are resolved in the browser from the ISO 3166-1 alpha-2 code, so
// no translated country name is ever stored as an identifier (issue #288 §4.2).
// An unknown or invalid code falls back to the raw code rather than throwing.
let regionNames: Intl.DisplayNames | null = null;
const countryDisplayName = (code: string): string => {
  try {
    regionNames ||= new Intl.DisplayNames(["en"], { type: "region" });
    return regionNames.of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
};


/**
 * A flattened directory row: either an organisation, or a virtual group header.
 * Country groups and the Other section exist only as rows on the screen — they
 * are never Organisation records and never hit the API (issue #288).
 */
type DirectoryRow =
  | {
      kind: "group";
      key: string;
      label: string;
      countryCode: string | null;
      count: number;
      depth: number;
    }
  | {
      kind: "org";
      organisation: Organisation;
      /** Render depth, which shifts by one inside a country group. */
      depth: number;
      isCollapsed: boolean;
      isMatch: boolean;
      groupKey: string | null;
    };

type SortKey = "name" | "organisation_type" | "status" | "member_count" | "group_count";

interface DirectorySections {
  childrenOf: Map<number | null, Organisation[]>;
  officialRoots: Organisation[];
  countryGroups: Array<{
    key: string;
    label: string;
    countryCode: string | null;
    roots: Organisation[];
    count: number;
  }>;
  otherRoots: Organisation[];
  otherCount: number;
  groupKeyByOrgId: Map<number, string>;
}

function countSubtree(roots: Organisation[], childrenOf: Map<number | null, Organisation[]>): number {
  let count = 0;
  const stack = [...roots];
  while (stack.length > 0) {
    const org = stack.pop() as Organisation;
    count += 1;
    (childrenOf.get(org.id) ?? []).forEach((child) => stack.push(child));
  }
  return count;
}

/**
 * Splits the flat directory payload into the three sections the issue asks for:
 * the official parent-child hierarchy, independent organisations grouped under
 * *virtual* country nodes, and everything unclassified in an Other section.
 *
 * The classification and country come from the server, already resolved — this
 * function must not re-derive them (issue #288: do not duplicate classification
 * logic). Children follow their parent wherever the parent is placed, so a
 * root's classification decides a whole subtree's home.
 */
function buildSections(organisations: Organisation[]): DirectorySections {
  const byId = new Map(organisations.map((org) => [org.id, org]));
  const childrenOf = new Map<number | null, Organisation[]>();
  organisations.forEach((org) => {
    // A parent missing from the dataset — an archived root filtered out of an
    // active-only view — must not hide the subtree beneath it, so such a child
    // is treated as a root of its own.
    const key =
      org.parent_organisation_id != null && byId.has(org.parent_organisation_id)
        ? org.parent_organisation_id
        : null;
    const siblings = childrenOf.get(key) ?? [];
    siblings.push(org);
    childrenOf.set(key, siblings);
  });

  const nameOrder = (a: Organisation, b: Organisation) => a.name.localeCompare(b.name);
  const officialRoots: Organisation[] = [];
  const independentRoots: Organisation[] = [];
  const otherRoots: Organisation[] = [];
  (childrenOf.get(null) ?? []).forEach((org) => {
    if (org.classification === "official") officialRoots.push(org);
    else if (org.classification === "independent") independentRoots.push(org);
    else otherRoots.push(org);
  });
  officialRoots.sort(nameOrder);
  otherRoots.sort(nameOrder);

  const byCountry = new Map<string, Organisation[]>();
  independentRoots.forEach((org) => {
    const code = org.country_code ?? "";
    const bucket = byCountry.get(code) ?? [];
    bucket.push(org);
    byCountry.set(code, bucket);
  });
  const countryGroups = [...byCountry.entries()]
    .map(([code, roots]) => {
      const sorted = [...roots].sort(nameOrder);
      return {
        key: code ? `country:${code}` : "country:unspecified",
        label: code ? countryDisplayName(code) : "Unspecified country",
        countryCode: code || null,
        roots: sorted,
        count: countSubtree(sorted, childrenOf),
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label));

  // Which group an organisation belongs to, so search can reopen the right one.
  const groupKeyByOrgId = new Map<number, string>();
  const recordGroup = (roots: Organisation[], key: string) => {
    const stack = [...roots];
    while (stack.length > 0) {
      const org = stack.pop() as Organisation;
      groupKeyByOrgId.set(org.id, key);
      (childrenOf.get(org.id) ?? []).forEach((child) => stack.push(child));
    }
  };
  countryGroups.forEach((group) => recordGroup(group.roots, group.key));
  recordGroup(otherRoots, "section:other");

  return {
    childrenOf,
    officialRoots,
    countryGroups,
    otherRoots,
    otherCount: countSubtree(otherRoots, childrenOf),
    groupKeyByOrgId,
  };
}


/**
 * Organisations are the hierarchical context a club or federation sits in — one
 * self-referencing tree rather than a table per level, so the depth is unbounded
 * and nothing here assumes a fixed number of tiers.
 *
 * The directory renders three sections from one dataset (issue #288): the
 * official parent-child hierarchy, independent organisations under virtual
 * country groups, and unclassified records under Other. Reading is open to any
 * training manager, matching the server. What a given user may *do* is per
 * organisation rather than per role — the controls are driven by the `can_edit`
 * and `can_delete` flags the API returns with each row, and creating one is the
 * site-level act that remains admin-only.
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
  // The watched-organisations view. Following is a personal bookmark rather
  // than a membership, so it can include organisations the caller does not
  // belong to; see OrganisationFollow on the API side.
  const [followOnly, setFollowOnly] = useState(false);
  // Tree and List render the same dataset; switching views never refetches.
  const [viewMode, setViewMode] = useState<"tree" | "list">("tree");
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({
    key: "name",
    dir: "asc",
  });

  // Debounced search term: used for matching so we don't recompute on every keystroke.
  const debouncedSearchTerm = useDebounce(searchTerm, 220);

  // User's persistent expansion preferences (collapsed = folded). Absent id = open.
  const [userCollapsedIds, setUserCollapsedIds] = useState<Set<number>>(() => {
    try {
      const saved = localStorage.getItem("organisations-collapsed");
      return saved ? new Set(JSON.parse(saved) as number[]) : new Set();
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

  // Country groups and the Other section collapse separately, under their own
  // storage key so an old organisation-collapse preference is never misread as
  // a group one.
  const [collapsedGroupKeys, setCollapsedGroupKeys] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem("organisations-group-collapsed");
      return saved ? new Set(JSON.parse(saved) as string[]) : new Set();
    } catch {
      return new Set();
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(
        "organisations-group-collapsed",
        JSON.stringify(Array.from(collapsedGroupKeys)),
      );
    } catch {
      // Ignore storage errors
    }
  }, [collapsedGroupKeys]);

  // Temporary expansions forced by search, so a match hidden under a collapsed
  // branch can be revealed without touching the user's saved preferences.
  const [searchExpandedIds, setSearchExpandedIds] = useState<Set<number>>(
    new Set(),
  );
  const [searchExpandedGroupKeys, setSearchExpandedGroupKeys] = useState<Set<string>>(
    new Set(),
  );

  // Index into `matches` for the currently focused result.
  const [focusedIndex, setFocusedIndex] = useState(0);
  // The row the tree's keyboard cursor sits on (aria-activedescendant), so focus
  // stays on the container while arrows move through the flattened rows.
  const [activeRowId, setActiveRowId] = useState<string | null>(null);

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


  // --- directory sections (official tree / country groups / other) -----------
  // The followed-only view is a pure client-side slice of the tree the page
  // already holds: the directory ships the whole hierarchy in one response, so
  // narrowing by the personal bookmark never needs a refetch. A followed child
  // whose parent is not followed simply re-roots — buildSections already treats
  // a missing parent that way for an archived root filtered out of an
  // active-only view.
  const shownOrganisations = useMemo(
    () =>
      followOnly
        ? organisations.filter((org) => org.my_following)
        : organisations,
    [organisations, followOnly],
  );
  const sections = useMemo(
    () => buildSections(shownOrganisations),
    [shownOrganisations],
  );

  // Effective collapsed state: a node is collapsed if the user folded it AND
  // search hasn't temporarily reopened it.
  const effectiveCollapsed = useMemo(() => {
    return new Set(
      [...userCollapsedIds].filter((id) => !searchExpandedIds.has(id)),
    );
  }, [userCollapsedIds, searchExpandedIds]);

  const effectiveGroupCollapsed = useMemo(
    () =>
      new Set(
        [...collapsedGroupKeys].filter((key) => !searchExpandedGroupKeys.has(key)),
      ),
    [collapsedGroupKeys, searchExpandedGroupKeys],
  );

  // Matches for the current (debounced) search term, in display order — the same
  // section order the directory renders, so next/previous follows the eye.
  const matches = useMemo(() => {
    const term = debouncedSearchTerm.toLowerCase().trim();
    if (!term) return [];

    const { childrenOf, officialRoots, countryGroups, otherRoots } = sections;
    const isMatch = (org: Organisation) =>
      org.name.toLowerCase().includes(term) ||
      org.acronym?.toLowerCase().includes(term) ||
      org.organisation_type.toLowerCase().includes(term) ||
      org.locality?.toLowerCase().includes(term);

    const result: number[] = [];
    const walk = (parentId: number) => {
      (childrenOf.get(parentId) ?? []).forEach((org) => {
        if (isMatch(org)) result.push(org.id);
        walk(org.id);
      });
    };
    officialRoots.forEach((org) => {
      if (isMatch(org)) result.push(org.id);
      walk(org.id);
    });
    countryGroups.forEach((group) =>
      group.roots.forEach((org) => {
        if (isMatch(org)) result.push(org.id);
        walk(org.id);
      }),
    );
    otherRoots.forEach((org) => {
      if (isMatch(org)) result.push(org.id);
      walk(org.id);
    });
    return result;
  }, [sections, debouncedSearchTerm]);

  // Flattened visible rows in render order: official hierarchy first, then the
  // virtual country groups, then the Other section. Rows under a collapsed node
  // are not emitted at all, so there is no post-filter pass.
  const visibleRows = useMemo<DirectoryRow[]>(() => {
    const rows: DirectoryRow[] = [];
    const { childrenOf, officialRoots, countryGroups, otherRoots, otherCount, groupKeyByOrgId } =
      sections;
    const matchSet = new Set(matches);

    const pushOrg = (org: Organisation, depth: number) => {
      rows.push({
        kind: "org",
        organisation: org,
        depth,
        isCollapsed: effectiveCollapsed.has(org.id),
        isMatch: matchSet.has(org.id),
        groupKey: groupKeyByOrgId.get(org.id) ?? null,
      });
    };
    const walkChildren = (parentId: number, depth: number) => {
      (childrenOf.get(parentId) ?? []).forEach((child) => {
        pushOrg(child, depth);
        if (!effectiveCollapsed.has(child.id)) walkChildren(child.id, depth + 1);
      });
    };

    // 1. The official hierarchy, exactly as recorded.
    officialRoots.forEach((org) => {
      pushOrg(org, 0);
      if (!effectiveCollapsed.has(org.id)) walkChildren(org.id, 1);
    });

    // 2. Independent organisations under virtual country groups.
    countryGroups.forEach((group) => {
      rows.push({
        kind: "group",
        key: group.key,
        label: group.label,
        countryCode: group.countryCode,
        count: group.count,
        depth: 0,
      });
      if (effectiveGroupCollapsed.has(group.key)) return;
      group.roots.forEach((org) => {
        pushOrg(org, 1);
        if (!effectiveCollapsed.has(org.id)) walkChildren(org.id, 2);
      });
    });

    // 3. Everything unclassified, visible under Other rather than hidden.
    if (otherRoots.length > 0) {
      rows.push({
        kind: "group",
        key: "section:other",
        label: "Other organisations",
        countryCode: null,
        count: otherCount,
        depth: 0,
      });
      if (!effectiveGroupCollapsed.has("section:other")) {
        otherRoots.forEach((org) => {
          pushOrg(org, 1);
          if (!effectiveCollapsed.has(org.id)) walkChildren(org.id, 2);
        });
      }
    }

    return rows;
  }, [sections, matches, effectiveCollapsed, effectiveGroupCollapsed]);


  // When the search term (debounced) changes, reset focus and expand the
  // ancestors of the first match — plus the group that contains it, so a match
  // inside a collapsed country group is revealed too.
  useEffect(() => {
    const term = debouncedSearchTerm.trim();
    if (!term || matches.length === 0) {
      setSearchExpandedIds(new Set());
      setSearchExpandedGroupKeys(new Set());
      setFocusedIndex(0);
      return;
    }

    const firstMatchId = matches[0];
    const byId = new Map(organisations.map((org) => [org.id, org]));
    const ancestors = new Set<number>();
    let current = byId.get(firstMatchId);
    while (current?.parent_organisation_id) {
      ancestors.add(current.parent_organisation_id);
      current = byId.get(current.parent_organisation_id);
    }

    setSearchExpandedIds(ancestors);
    const groupKey = sections.groupKeyByOrgId.get(firstMatchId);
    setSearchExpandedGroupKeys(groupKey ? new Set([groupKey]) : new Set());
    setFocusedIndex(0);
  }, [debouncedSearchTerm, matches, organisations, sections]);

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

  const toggleGroup = useCallback((key: string) => {
    setCollapsedGroupKeys((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  }, []);

  const matchingOrganisationCount = matches.length;

  // Expand All / Collapse All
  const expandAll = useCallback(() => {
    setUserCollapsedIds(new Set());
    setSearchExpandedIds(new Set());
    setCollapsedGroupKeys(new Set());
    setSearchExpandedGroupKeys(new Set());
  }, []);

  const collapseAll = useCallback(() => {
    const allWithChildren = new Set(
      shownOrganisations.filter((org) => org.child_count > 0).map((org) => org.id)
    );
    setUserCollapsedIds(allWithChildren);
    setSearchExpandedIds(new Set());
    const groupKeys = new Set<string>(
      sections.countryGroups.map((group) => group.key),
    );
    if (sections.otherRoots.length > 0) groupKeys.add("section:other");
    setCollapsedGroupKeys(groupKeys);
    setSearchExpandedGroupKeys(new Set());
  }, [shownOrganisations, sections]);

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
    setSearchExpandedGroupKeys(new Set());
    setFocusedIndex(0);
  };


  // Keyboard navigation over the flattened tree rows (issue #288 Plan 2:
  // keyboard accessibility). Focus stays on the container — aria-activedescendant
  // names the row — so the roving tabindex problem never arises. ArrowRight
  // expands or steps into children; ArrowLeft collapses or steps out to the
  // parent; Enter activates a row.
  const handleTreeKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLUListElement>) => {
      const tree = treeRef.current;
      if (!tree) return;
      const items = Array.from(tree.querySelectorAll<HTMLElement>('[role="treeitem"]'));
      if (items.length === 0) return;

      const currentIndex = activeRowId
        ? Math.max(items.findIndex((el) => el.id === activeRowId), 0)
        : 0;
      const current = items[currentIndex];
      const depthOf = (el: HTMLElement) => Number(el.dataset.depth ?? "0");
      const focusRow = (el: HTMLElement | undefined) => {
        if (!el) return;
        setActiveRowId(el.id);
        // jsdom (and some embedded browsers) do not implement scrollIntoView;
        // the guard keeps keyboard navigation alive where scrolling is not.
        if (typeof el.scrollIntoView === "function") {
          el.scrollIntoView({ block: "nearest" });
        }
      };
      const collapseInPlace = () => {
        const orgId = current.dataset.orgId;
        const groupKey = current.dataset.groupKey;
        if (groupKey) toggleGroup(groupKey);
        else if (orgId) toggleCollapsed(Number(orgId));
      };

      switch (event.key) {
        case "ArrowDown":
          event.preventDefault();
          focusRow(items[Math.min(currentIndex + 1, items.length - 1)]);
          break;
        case "ArrowUp":
          event.preventDefault();
          focusRow(items[Math.max(currentIndex - 1, 0)]);
          break;
        case "ArrowRight": {
          event.preventDefault();
          if (current.getAttribute("aria-expanded") === "false") {
            collapseInPlace();
          } else if (current.getAttribute("aria-expanded") === "true") {
            focusRow(items[currentIndex + 1]);
          }
          break;
        }
        case "ArrowLeft": {
          event.preventDefault();
          if (current.getAttribute("aria-expanded") === "true") {
            collapseInPlace();
          } else {
            const depth = depthOf(current);
            for (let index = currentIndex - 1; index >= 0; index -= 1) {
              if (depthOf(items[index]) < depth) {
                focusRow(items[index]);
                break;
              }
            }
          }
          break;
        }
        case "Home":
          event.preventDefault();
          focusRow(items[0]);
          break;
        case "End":
          event.preventDefault();
          focusRow(items[items.length - 1]);
          break;
        case "Enter":
        case " ": {
          event.preventDefault();
          const groupKey = current.dataset.groupKey;
          if (groupKey) {
            toggleGroup(groupKey);
          } else {
            const slug = current.dataset.slug;
            if (slug) navigate(`/organisations/${slug}`);
          }
          break;
        }
        default:
          break;
      }
    },
    [activeRowId, toggleCollapsed, toggleGroup, navigate],
  );

  // The page owns what each row action does (the menu only decides what is
  // offered). Archive/restore reload the tree; delete confirms first, because the
  // server refuses it for anything with members or children — a real club is
  // archived, and only a mistake is deleted.
  const handleRowAction = useCallback(
    async (organisation: Organisation, action: OrganisationRowAction) => {
      if (action === "view") {
        navigate(`/organisations/${organisation.slug}`);
        return;
      }
      if (action === "edit") {
        navigate(`/organisations/${organisation.slug}?edit=1`);
        return;
      }

      try {
        if (action === "archive") {
          await api.archiveOrganisation(organisation.id);
          setNotice(`${organisation.name} archived.`);
        } else if (action === "restore") {
          await api.restoreOrganisation(organisation.id);
          setNotice(`${organisation.name} restored.`);
        } else if (action === "delete") {
          const confirmed = window.confirm(
            `Delete ${organisation.name}? Only an empty organisation can be deleted — anything with members or children is archived instead.`,
          );
          if (!confirmed) return;
          await api.deleteOrganisation(organisation.id);
          setNotice(`${organisation.name} deleted.`);
        }
        setError(null);
        load();
      } catch (err) {
        setError(err instanceof Error ? err.message : "The action failed.");
      }
    },
    [navigate, load],
  );

  // List view: the same dataset, flattened and sorted in memory. Sorting and
  // filtering here never triggers an API call (issue #288 Plan 2).
  const listRows = useMemo(() => {
    const term = debouncedSearchTerm.toLowerCase().trim();
    const rows = shownOrganisations.filter(
      (org) =>
        !term ||
        org.name.toLowerCase().includes(term) ||
        org.acronym?.toLowerCase().includes(term) ||
        org.organisation_type.toLowerCase().includes(term) ||
        org.locality?.toLowerCase().includes(term),
    );
    const direction = sort.dir === "asc" ? 1 : -1;
    return rows.sort((a, b) => {
      if (sort.key === "name") return direction * a.name.localeCompare(b.name);
      if (sort.key === "organisation_type") {
        return direction * a.organisation_type.localeCompare(b.organisation_type);
      }
      if (sort.key === "status") return direction * a.status.localeCompare(b.status);
      return direction * (a[sort.key] - b[sort.key]);
    });
  }, [shownOrganisations, debouncedSearchTerm, sort]);

  const toggleSort = (key: SortKey) =>
    setSort((current) =>
      current.key === key
        ? { key, dir: current.dir === "asc" ? "desc" : "asc" }
        : { key, dir: "asc" },
    );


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

        <div className="organisations-follow-filter" role="group" aria-label="Filter organisations by following">
          {user && (
            <label>
              <input
                type="checkbox"
                checked={followOnly}
                onChange={(event) => setFollowOnly(event.target.checked)}
              />
              Only organisations I follow
            </label>
          )}
        </div>

        <div className="organisations-view-toggle" role="group" aria-label="Directory layout">
          <button
            type="button"
            className={viewMode === "tree" ? "active" : ""}
            aria-pressed={viewMode === "tree"}
            onClick={() => setViewMode("tree")}
          >
            <Network size={14} /> Tree
          </button>
          <button
            type="button"
            className={viewMode === "list" ? "active" : ""}
            aria-pressed={viewMode === "list"}
            onClick={() => setViewMode("list")}
          >
            <List size={14} /> List
          </button>
        </div>

        {viewMode === "tree" && visibleRows.length > 0 && (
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
              : `${shownOrganisations.length} organisation${shownOrganisations.length === 1 ? "" : "s"} across the network.`}
          </p>
        </div>
        {followOnly && <span className="organisations-filter-indicator">Followed only</span>}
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

      {/* A search with no hits is not an empty directory, and the message must
          say so instead of suggesting the user has no organisations. */}
      {searchTerm && matches.length === 0 && (
        <div className="organisations-no-results" role="status">
          <p>No organisations match your search.</p>
          <button type="button" className="admin-btn" onClick={clearSearch}>
            Clear search
          </button>
        </div>
      )}

      {/* Same for the followed-only view: the directory is fine, the bookmark
          list is simply still empty. */}
      {followOnly && !searchTerm && organisations.length > 0 && shownOrganisations.length === 0 && (
        <div className="organisations-no-results" role="status">
          <p>You do not follow any organisations yet.</p>
          <button type="button" className="admin-btn" onClick={() => setFollowOnly(false)}>
            Show all organisations
          </button>
        </div>
      )}


      {organisations.length === 0 ? (
        <EmptyState
          title="No organisations yet"
          description="An organisation is a club, academy or federation. Create the top of the tree first, then add what sits under it."
        />
      ) : viewMode === "list" ? (
        <section className="organisations-list-panel" aria-label="Organisation list">
          <table className="organisations-list-table">
            <thead>
              <tr>
                {(
                  [
                    ["name", "Organisation"],
                    ["organisation_type", "Type"],
                    ["status", "Status"],
                    ["member_count", "Members"],
                    ["group_count", "Groups"],
                  ] as Array<[SortKey, string]>
                ).map(([key, label]) => (
                  <th
                    key={key}
                    scope="col"
                    aria-sort={
                      sort.key === key
                        ? sort.dir === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                  >
                    <button
                      type="button"
                      className="organisations-list-sort"
                      onClick={() => toggleSort(key)}
                    >
                      {label}
                      {sort.key === key && (
                        <ChevronDown
                          size={12}
                          className={sort.dir === "asc" ? "rotate-180" : ""}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  </th>
                ))}
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {listRows.map((org) => (
                <tr key={org.id} data-organisation-id={org.id}>
                  <td>
                    <span className="organisations-list-name">
                      <OrganisationIdentity
                        logoUrl={org.logo_url}
                        logoAttached={org.logo_attached}
                        acronym={org.acronym}
                      />
                      <Link to={`/organisations/${org.slug}`}>{org.name}</Link>
                    </span>
                  </td>
                  <td>{org.organisation_type.replace(/_/g, " ")}</td>
                  <td>
                    <span className={`organisations-list-status ${org.status}`}>
                      {org.status_label}
                    </span>
                  </td>
                  <td>{org.member_count}</td>
                  <td>{org.group_count}</td>
                  <td>
                    <OrganisationActionsMenu
                      organisation={org}
                      onAction={(action) => void handleRowAction(org, action)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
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
            tabIndex={0}
            onKeyDown={handleTreeKeyDown}
            aria-activedescendant={activeRowId ?? undefined}
          >
            {visibleRows.map((row) =>
              row.kind === "group" ? (
                <li
                  key={row.key}
                  id={`org-row-${row.key}`}
                  role="treeitem"
                  aria-level={1}
                  aria-expanded={!effectiveGroupCollapsed.has(row.key)}
                  className="organisation-group-row"
                  data-group-key={row.key}
                  data-depth={row.depth}
                >
                  <div className="organisation-group-header">
                    <button
                      type="button"
                      className="organisation-tree-node__expand"
                      aria-expanded={!effectiveGroupCollapsed.has(row.key)}
                      aria-label={`${effectiveGroupCollapsed.has(row.key) ? "Expand" : "Collapse"} ${row.label}`}
                      onClick={() => toggleGroup(row.key)}
                    >
                      <ChevronRight
                        size={14}
                        className={effectiveGroupCollapsed.has(row.key) ? "collapsed" : "expanded"}
                        aria-hidden="true"
                      />
                    </button>
                    <Globe size={15} aria-hidden="true" className="organisation-group-header__icon" />
                    <span className="organisation-group-header__label">{row.label}</span>
                    <span className="organisation-group-header__count">
                      {row.count} organisation{row.count === 1 ? "" : "s"}
                    </span>
                  </div>
                </li>
              ) : (
                <OrganisationTreeRow
                  key={row.organisation.id}
                  row={{
                    ...row.organisation,
                    depth: row.depth,
                    isCollapsed: row.isCollapsed,
                    isMatch: row.isMatch,
                    isFocused:
                      matches.length > 0 && row.organisation.id === matches[focusedIndex],
                    rowId: `org-row-${row.organisation.id}`,
                  }}
                  onToggle={toggleCollapsed}
                  onSelect={(slug) => navigate(`/organisations/${slug}`)}
                  onAction={handleRowAction}
                />
              ),
            )}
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
  const [representedCountryId, setRepresentedCountryId] = useState<number | null>(null);
  const [requiresApproval, setRequiresApproval] = useState(false);
  const [locationQuery, setLocationQuery] = useState("");
  const [locationCandidates, setLocationCandidates] = useState<Location[]>([]);
  const [selectedLocation, setSelectedLocation] = useState<Location | null>(null);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [logo, setLogo] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const { countries, countriesLoading } = useCountries();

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
        represented_country_id: representedCountryId,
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

      {/* Basic Information */}
      <fieldset className="form-section">
        <legend>Basic information</legend>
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
        <div className="form-row form-row--full">
          <label htmlFor="new-description">Description</label>
          <textarea
            id="new-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={3}
            disabled={busy}
          />
        </div>
      </fieldset>

      {/* Hierarchy & Settings */}
      <fieldset className="form-section">
        <legend>Hierarchy & settings</legend>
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
          <label htmlFor="new-represented-country">Represented country</label>
          {countriesLoading ? (
            <select id="new-represented-country" value="" disabled>
              <option value="">Loading countries…</option>
            </select>
          ) : (
            <select
              id="new-represented-country"
              value={representedCountryId ?? ""}
              onChange={(event) =>
                setRepresentedCountryId(
                  event.target.value ? Number(event.target.value) : null,
                )
              }
              disabled={busy}
            >
              <option value="">— Not specified —</option>
              {countries.map((option) => (
                <option key={option.value} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          )}
          <p className="field-hint">
            The country this organisation represents. Leave blank for an
            independent club — it will use its default location's country.
          </p>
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
      </fieldset>
      <section className="organisations-new-location form-section" aria-labelledby="new-location-heading">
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


