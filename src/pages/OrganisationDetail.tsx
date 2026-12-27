import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { AlertCircle, ImageUp, Plus, Trash2, UsersRound } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  api,
  type Organisation,
  type OrganisationLocation,
  type Location,
  type OrganisationMemberCandidate,
  type OrganisationMembership,
  type OrganisationMemberInput,
  type OrganisationMembershipRole,
  type OrganisationType,
  type Tournament,
  type Group as GroupRecord,
  type GroupVisibility,
} from "../api";
import { useAuth } from "../auth/AuthContext";
import LocationMap from "../components/locations/LocationMap";
import OrganisationLocations from "../components/locations/OrganisationLocations";
import MonthAgendaCalendar from "../components/calendar/MonthAgendaCalendar";
import { adaptTournament } from "../utils/calendarEvent";
import type { CalendarEventItem } from "../utils/calendarEvent";
import { addDays, monthGridDays, toISODate } from "../utils/calendar";
import { fetchAllTournamentPages } from "../utils/tournaments";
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

const MEMBERSHIP_ROLES: Array<{
  value: OrganisationMembershipRole;
  label: string;
}> = [
  { value: "owner", label: "Owner" },
  { value: "administrator", label: "Administrator" },
  { value: "coach", label: "Coach" },
  { value: "member", label: "Member" },
];

const LOGO_ACCEPT = "image/png,image/jpeg,image/gif,image/webp,image/svg+xml";
const MAX_LOGO_BYTES = 10 * 1024 * 1024;

/**
 * A website stored without a scheme ("www.fivb.com") is treated by the browser
 * as a *relative* path inside an anchor's href, resolving under the current
 * route (e.g. /organisations/www.fivb.com) instead of leaving the app. Prepend
 * https:// unless an explicit scheme (or mailto:/tel:) is already present. The
 * server normalises new saves, but this keeps older bare values linkable.
 */
function websiteHref(website: string): string {
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(website) ||
    /^(mailto|tel):/i.test(website)
    ? website
    : `https://${website}`;
}

export default function OrganisationDetail() {
  const { user } = useAuth();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  // The route param and the loaded record drift apart during navigation: the
  // previous organisation stays in state until the next fetch lands. These refs
  // remember which route param the record in state actually belongs to, so the
  // slug-reconciliation effect below never compares a stale record against the
  // new route — which used to redirect the URL back and flicker endlessly
  // between a child organisation and its parent.
  const requestedIdRef = useRef<string | null>(null);
  const loadedForIdRef = useRef<string | null>(null);
  const [organisation, setOrganisation] = useState<Organisation | null>(null);
  const [organisations, setOrganisations] = useState<Organisation[]>([]);
  const [groups, setGroups] = useState<GroupRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [tournamentsError, setTournamentsError] = useState<string | null>(null);
  const [cursor, setCursor] = useState<Date>(new Date());
  const [organisationLocations, setOrganisationLocations] = useState<
    OrganisationLocation[]
  >([]);
  const [isOrgMember, setIsOrgMember] = useState(false);
  const canCreateGroups = Boolean(
    user?.roles?.some(
      (role) =>
        role === "player" ||
        role === "coach" ||
        role === "curator" ||
        role === "admin",
    ),
  );

  const load = useCallback(async () => {
    if (!id) return;
    // Remember the route this request belongs to. A newer navigation bumps the
    // ref, and this (now stale) request then bails instead of overwriting the
    // newer organisation with an older one.
    requestedIdRef.current = id;
    try {
      const detail = await api.organisation(id);
      if (requestedIdRef.current !== id) return;
      const [page, groupsRes, locationsRes, membershipsRes] = await Promise.all(
        [
          api.organisations(undefined, undefined, true),
          // Groups are a training-management catalogue with their own access
          // rules; the public detail page omits the section rather than failing
          // the whole load on a request a visitor may not make.
          // The management catalogue, not the joinable discovery list: joinable
          // excludes groups the caller already belongs to, which hid freshly
          // created groups from their own creator on this page.
          user
            ? api.groups({
                organisation_id: detail.id,
                status: "active",
              })
            : Promise.resolve({ data: [] as GroupRecord[] }),
          // Load organisation locations for the group creation dropdown
          api.organisationLocations(detail.id),
          // Load memberships to check if user is a member
          user
            ? api.organisationMembers(detail.id)
            : Promise.resolve({ data: [] as OrganisationMembership[] }),
        ],
      );
      setOrganisation(detail);
      // The record now in state belongs to this route param, so the slug
      // reconciliation below is safe to run against it.
      loadedForIdRef.current = id;
      setOrganisations(page.data);
      setGroups(groupsRes.data);
      setOrganisationLocations(locationsRes.locations ?? []);
      // Check if current user is an active member of this organisation
      const memberships = membershipsRes.data;
      const userAccountId = user?.account_id;
      const isMember = userAccountId
        ? memberships.some(
            (m) =>
              m.account_id === userAccountId &&
              (m.status === "active" || m.status === "pending"),
          )
        : false;
      setIsOrgMember(isMember);
      setError(null);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Failed to load organisation.",
      );
    }
  }, [id, user]);

  useEffect(() => {
    Promise.resolve().then(load);
  }, [load]);

  // Fetch this organisation's active tournaments for the displayed month.
  // Re-runs when the organisation loads/changes or the calendar month changes.
  const organisationId = organisation?.id;
  useEffect(() => {
    if (!organisationId) return;
    let cancelled = false;
    const loadTournamentsForMonth = async () => {
      try {
        const days = monthGridDays(cursor);
        const starts_at = toISODate(days[0]);
        const ends_at = toISODate(addDays(days[days.length - 1], 1));
        const loaded = await fetchAllTournamentPages(
          {
            organisation_id: String(organisationId),
            publication_state: "active",
            starts_at,
            ends_at,
          },
          undefined,
          api.tournaments,
        );
        if (!cancelled) setTournaments(loaded);
        setTournamentsError(null);
      } catch (reason) {
        setTournamentsError(
          reason instanceof Error
            ? reason.message
            : "Failed to load tournaments.",
        );
        setTournaments([]);
      }
    };
    void loadTournamentsForMonth();
    return () => {
      cancelled = true;
    };
  }, [cursor, organisationId]);

  useEffect(() => {
    if (!organisation || !id) return;
    // While navigating between organisations the state still holds the previous
    // record; reconciling then would rewrite the URL back to it before the new
    // fetch lands, producing the child↔parent flicker loop. Only reconcile once
    // the record in state has been loaded for the current route.
    if (loadedForIdRef.current !== id) return;
    if (id !== organisation.slug) {
      navigate(`/organisations/${organisation.slug}`, { replace: true });
    }
  }, [id, navigate, organisation]);

  const tournamentEvents: CalendarEventItem[] = useMemo(
    () => tournaments.map(adaptTournament),
    [tournaments],
  );

  const saveOrganisation = (saved: Organisation) => {
    setOrganisation(saved);
    setOrganisations((current) => [
      saved,
      ...current.filter((org) => org.id !== saved.id),
    ]);
    if (id !== saved.slug)
      navigate(`/organisations/${saved.slug}`, { replace: true });
  };

  const uploadLogo = async (file: File) => {
    if (!organisation) return;
    if (!LOGO_ACCEPT.split(",").includes(file.type)) {
      setError("A logo must be a PNG, JPEG, GIF, WEBP or SVG.");
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      setError("A logo must be smaller than 10 MB.");
      return;
    }

    setBusy("logo");
    setError(null);
    setNotice(null);
    try {
      const saved = await api.uploadOrganisationLogo(organisation.id, file);
      saveOrganisation(saved);
      setNotice(`Logo updated for ${organisation.name}.`);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "The logo could not be uploaded.",
      );
    } finally {
      setBusy(null);
    }
  };

  const archiveOrRestore = async () => {
    if (!organisation) return;
    setBusy("archive");
    setError(null);
    setNotice(null);
    try {
      const saved =
        organisation.status === "archived"
          ? await api.restoreOrganisation(organisation.id)
          : await api.archiveOrganisation(organisation.id);
      saveOrganisation(saved);
      setNotice(
        `${saved.name} ${saved.status === "archived" ? "archived" : "restored"}.`,
      );
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "The action could not be completed.",
      );
    } finally {
      setBusy(null);
    }
  };

  const deleteOrganisation = async () => {
    if (!organisation) return;
    if (
      !window.confirm(
        `Delete ${organisation.name} permanently? This cannot be undone.`,
      )
    )
      return;
    setBusy("delete");
    setError(null);
    setNotice(null);
    try {
      await api.deleteOrganisation(organisation.id);
      navigate("/organisations", { replace: true });
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "The organisation could not be deleted.",
      );
      setBusy(null);
    }
  };

  // The personal watchlist bookmark, mirroring the tournament detail page.
  // Following needs no membership — any signed-in account may follow. Following
  // returns the refreshed payload; unfollowing returns no body, so the local
  // flag flips instead.
  const toggleFollow = useCallback(async () => {
    if (!organisation) return;
    setFollowBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (organisation.my_following) {
        await api.unfollowOrganisation(organisation.id);
        setOrganisation({ ...organisation, my_following: false });
      } else {
        setOrganisation(await api.followOrganisation(organisation.id));
      }
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Failed to update follow.",
      );
    } finally {
      setFollowBusy(false);
    }
  }, [organisation]);

  if (error && !organisation) {
    return (
      <div className="page">
        <div className="auth-flash auth-flash-error">{error}</div>
      </div>
    );
  }

  if (!organisation) return <div className="loading">Loading…</div>;

  return (
    <div className="page organisation-detail-page">
      <header className="page-header organisation-detail-header">
        <div className="organisation-detail-title">
          {organisation.logo_url ? (
            <img
              className="organisations-logo"
              src={organisation.logo_url}
              alt=""
            />
          ) : (
            <span
              className="organisations-logo organisations-logo-fallback"
              aria-hidden="true"
            >
              {organisation.acronym ??
                organisation.name.slice(0, 2).toUpperCase()}
            </span>
          )}
          <div>
            <h1>{organisation.name}</h1>
            <div className="pa-entry-card">
              <Link
                className="btn btn-secondary btn-sm"
                to={`/organisations/${organisation.id}/availability`}
              >
                Playing availability
              </Link>
              <span>The weekly timetable for when members can play.</span>
            </div>
            <p>
              {organisation.description ||
                organisation.organisation_type.replaceAll("_", " ")}
            </p>
            {organisation.website && (
              <a
                href={websiteHref(organisation.website)}
                target="_blank"
                rel="noopener noreferrer"
                className="identity-link"
              >
                {organisation.website}
              </a>
            )}
          </div>
        </div>
        <div className="organisations-detail-header-actions">
          {user && (
            <button
              type="button"
              className="admin-btn"
              onClick={() => void toggleFollow()}
              disabled={followBusy}
            >
              {organisation.my_following ? "Unfollow" : "Follow"}
            </button>
          )}
          <Link className="admin-btn" to="/organisations">
            Back to organisations
          </Link>
        </div>
      </header>

      {error && (
        <div className="admin-error" role="alert">
          <AlertCircle size={16} /> <span>{error}</span>
        </div>
      )}
      {notice && !error && (
        <p className="admin-success" role="status">
          {notice}
        </p>
      )}

      <section className="detail-section">
        <div className="organisations-detail-section-head">
          <h2>Details</h2>
          <div className="organisations-row-actions">
            {organisation.can_edit && !editing && (
              <button
                type="button"
                className="admin-btn"
                onClick={() => setEditing(true)}
              >
                Edit
              </button>
            )}
            {organisation.can_edit && (
              <label className="organisations-logo-upload">
                <ImageUp size={14} aria-hidden="true" /> Upload logo
                <input
                  type="file"
                  accept={LOGO_ACCEPT}
                  aria-label={`Upload logo for ${organisation.name}`}
                  disabled={busy === "logo"}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.currentTarget.value = "";
                    if (file) void uploadLogo(file);
                  }}
                />
              </label>
            )}
          </div>
        </div>

        {editing ? (
          <OrganisationEditForm
            organisation={organisation}
            organisations={organisations}
            onCancel={() => setEditing(false)}
            onSaved={(saved) => {
              saveOrganisation(saved);
              setEditing(false);
              setNotice(`${saved.name} updated.`);
              setError(null);
            }}
          />
        ) : (
          <dl className="identity-context">
            <dt>Type</dt>
            <dd>{organisation.organisation_type.replaceAll("_", " ")}</dd>
            <dt>Status</dt>
            <dd>{organisation.status_label}</dd>
            <dt>Joining</dt>
            <dd>
              <span
                className={`organisation-join-policy ${
                  organisation.requires_approval
                    ? "organisation-join-policy-approval"
                    : "organisation-join-policy-open"
                }`}
              >
                {organisation.requires_approval
                  ? "Approval required"
                  : "Open to new members"}
              </span>
            </dd>
            <dt>Slug</dt>
            <dd>
              <code>{organisation.slug}</code>
            </dd>
            {organisation.acronym && (
              <>
                <dt>Acronym</dt>
                <dd>{organisation.acronym}</dd>
              </>
            )}
            {organisation.website && (
              <>
                <dt>Website</dt>
                <dd>
                  <a
                    href={websiteHref(organisation.website)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="identity-link"
                  >
                    {organisation.website}
                  </a>
                </dd>
              </>
            )}
            {organisation.represented_country || organisation.country_code ? (
              <>
                <dt>Country</dt>
                <dd>
                  {organisation.represented_country ? (
                    <>
                      {organisation.represented_country.flag_emoji && (
                        <span aria-hidden="true" className="country-flag">
                          {organisation.represented_country.flag_emoji}
                        </span>
                      )}
                      {organisation.represented_country.name}
                    </>
                  ) : (
                    organisation.country_code
                  )}
                </dd>
              </>
            ) : null}
            {organisation.parent_organisation && (
              <>
                <dt>Parent organisation</dt>
                <dd>
                  <Link
                    className="identity-link"
                    to={`/organisations/${organisation.parent_organisation.slug}`}
                  >
                    {organisation.parent_organisation.name}
                  </Link>
                </dd>
              </>
            )}
            <dt>Children</dt>
            <dd>{organisation.child_count}</dd>
          </dl>
        )}
        <div className="form-actions">
          {organisation.can_edit && (
            <button
              type="button"
              className="admin-btn"
              onClick={archiveOrRestore}
              disabled={busy === "archive"}
            >
              {organisation.status === "archived" ? "Restore" : "Archive"}
            </button>
          )}
          {organisation.can_delete && (
            <button
              type="button"
              className="admin-btn admin-btn-danger"
              onClick={deleteOrganisation}
              disabled={busy === "delete"}
            >
              <Trash2 size={14} /> Delete permanently
            </button>
          )}
          {!organisation.can_edit && !organisation.can_delete && (
            <p>You do not have management rights for this organisation.</p>
          )}
        </div>
      </section>

      {(groups.length > 0 ||
        (canCreateGroups &&
          organisation.status === "active" &&
          isOrgMember)) && (
        <section className="detail-section">
          <div className="organisations-detail-section-head">
            <h2>Groups</h2>
            <Link
              className="admin-btn"
              to={`/groups?organisation_id=${organisation.id}`}
            >
              View all groups
            </Link>
          </div>
          {canCreateGroups &&
            organisation.status === "active" &&
            isOrgMember && (
              <GroupCreationCard
                organisation={organisation}
                organisationLocations={organisationLocations}
                onCreated={(created) => {
                  setGroups((current) => [
                    created,
                    ...current.filter((group) => group.id !== created.id),
                  ]);
                  setError(null);
                  setNotice(`${created.name} created.`);
                }}
              />
            )}
          {groups.length > 0 ? (
            <ul className="organisations-roster-list organisation-groups-list">
              {groups.map((group) => (
                <li key={group.id} className="organisations-roster-group">
                  <Link
                    className="identity-link"
                    to={`/groups/${group.organisation?.slug ? `${group.organisation.slug}--` : `--`}${group.slug}`}
                  >
                    {group.name}
                  </Link>
                  <span className="organisations-roster-meta">
                    {group.player_count} player
                    {group.player_count !== 1 ? "s" : ""} · {group.visibility}
                    {group.status === "archived" && " · archived"}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="organisation-groups-empty">
              No groups have been created for this organisation yet.
            </p>
          )}
        </section>
      )}

      <OrganisationLocations
        organisation={organisation}
        onOrganisationUpdated={saveOrganisation}
      />

      {organisation.default_location && (
        <section className="detail-section">
          <h2>Map</h2>
          <LocationMap
            name={organisation.default_location.name}
            latitude={organisation.default_location.latitude}
            longitude={organisation.default_location.longitude}
            externalUrl={organisation.default_location.map_url}
          />
        </section>
      )}

      <section className="detail-section">
        <div className="organisations-detail-section-head">
          <h2>Tournaments</h2>
          <Link
            className="admin-btn"
            to={`/tournaments?organisation_id=${organisation.id}`}
          >
            View all tournaments
          </Link>
        </div>
        {tournamentsError && (
          <p className="form-error" role="alert">
            {tournamentsError}
          </p>
        )}
        {!tournamentsError && (
          <MonthAgendaCalendar
            className="month-agenda-calendar--fullwidth"
            cursor={cursor}
            onCursorChange={setCursor}
            events={tournamentEvents}
            eventTypeFilter="tournament"
          />
        )}
      </section>

      <OrganisationRoster organisation={organisation} />
    </div>
  );
}

function GroupCreationCard({
  organisation,
  organisationLocations,
  onCreated,
}: {
  organisation: Organisation;
  organisationLocations: OrganisationLocation[];
  onCreated: (group: GroupRecord) => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState<GroupVisibility>("shared");
  const [requiresApproval, setRequiresApproval] = useState(false);
  const [defaultLocationId, setDefaultLocationId] = useState<number | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Location search state (for when org has no locations attached)
  const [locationQuery, setLocationQuery] = useState("");
  const [locationResults, setLocationResults] = useState<Location[]>([]);
  const [loadingLocations, setLoadingLocations] = useState(false);
  const [selectedLocation, setSelectedLocation] = useState<Location | null>(
    null,
  );

  // Filter to only active, verified locations (selectable for group creation)
  const selectableLocations = organisationLocations.filter(
    (loc) => loc.status === "active" && loc.verification_status === "verified",
  );

  // Search catalogue locations when user types (for orgs with no attached locations)
  const locationQueryActive = locationQuery.trim().length >= 2;
  useEffect(() => {
    if (!locationQueryActive) {
      setLocationResults([]);
      return;
    }
    let cancelled = false;
    setLoadingLocations(true);
    api
      .locations({
        q: locationQuery.trim(),
        verification_status: "verified",
        status: "active",
        per_page: 10,
      })
      .then((result) => {
        if (!cancelled) {
          setLocationResults(result.data ?? []);
          setLoadingLocations(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLocationResults([]);
          setLoadingLocations(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [locationQuery, locationQueryActive]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    // Require location if we have org locations OR if a location was selected via search
    const hasLocation = defaultLocationId != null || selectedLocation != null;
    if (!hasLocation) {
      setError("Please select a location.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const result = await api.createGroup({
        name: name.trim(),
        description: description.trim() || null,
        visibility,
        organisation_id: organisation.id,
        requires_approval: requiresApproval,
        default_location_id: defaultLocationId ?? selectedLocation?.id ?? null,
      });
      onCreated(result.group);
      setName("");
      setDescription("");
      setVisibility("shared");
      setRequiresApproval(false);
      setDefaultLocationId(null);
      setSelectedLocation(null);
      setLocationQuery("");
      setLocationResults([]);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Failed to create group.",
      );
    } finally {
      setBusy(false);
    }
  };

  const locationLabel = (location: OrganisationLocation | Location): string =>
    [location.name, location.locality].filter(Boolean).join(" — ");

  // Build location options separately to avoid TypeScript narrowing issues
  // Build location options inline in render to avoid TypeScript narrowing issues
  // We do this inline because extracting to a function causes TypeScript to narrow locationResults to never
  const locationResultsForRender: Location[] = locationResults as Location[];

  // Pre-compute the location search results JSX to avoid TypeScript narrowing in ternary
  const locationSearchResultsJsx = locationResultsForRender.map((loc) => (
    <label
      key={loc.id}
      className={
        selectedLocation?.id === loc.id
          ? "consolidation-session-option selected"
          : "consolidation-session-option"
      }
    >
      <input
        type="radio"
        name="organisation-group-location"
        checked={selectedLocation?.id === loc.id}
        onChange={() => {
          setSelectedLocation(loc);
        }}
      />
      <span className="session-option-body">
        <span className="session-option-name">{loc.name}</span>
        <span className="session-option-meta">{locationLabel(loc)}</span>
      </span>
    </label>
  ));

  return (
    <form className="organisation-group-create-card" onSubmit={submit}>
      <div className="organisation-group-create-copy">
        <span className="organisation-group-create-icon" aria-hidden="true">
          <UsersRound size={18} />
        </span>
        <div>
          <h3>Create a group</h3>
          <p>
            Build a reusable roster for training sessions, assessments and
            analysis.
          </p>
        </div>
      </div>

      {error && (
        <p className="form-error organisation-group-create-error" role="alert">
          {error}
        </p>
      )}

      <div className="organisation-group-create-fields">
        <div className="form-row">
          <label htmlFor="organisation-group-name">Name</label>
          <input
            id="organisation-group-name"
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. U19 squad"
            required
            disabled={busy}
          />
        </div>
        <div className="form-row">
          <label htmlFor="organisation-group-visibility">Visibility</label>
          <select
            id="organisation-group-visibility"
            value={visibility}
            onChange={(event) =>
              setVisibility(event.target.value as GroupVisibility)
            }
            disabled={busy}
          >
            <option value="shared">Shared</option>
            <option value="private">Private</option>
          </select>
        </div>
        <div className="form-row organisation-group-create-description">
          <label htmlFor="organisation-group-description">Description</label>
          <textarea
            id="organisation-group-description"
            rows={2}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Optional context for this roster"
            disabled={busy}
          />
        </div>
        {selectableLocations.length > 0 ? (
          // Organisation has attached locations - show dropdown
          <div className="form-row">
            <label htmlFor="organisation-group-location">Location *</label>
            <select
              id="organisation-group-location"
              value={defaultLocationId ?? ""}
              onChange={(event) =>
                setDefaultLocationId(
                  event.target.value ? Number(event.target.value) : null,
                )
              }
              disabled={busy}
              required
            >
              <option value="">— Select location —</option>
              {selectableLocations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {locationLabel(loc)}
                  {loc.default ? " (default)" : ""}
                </option>
              ))}
            </select>
          </div>
        ) : (
          // No attached locations - show search input
          <div className="form-row">
            <label htmlFor="organisation-group-location-search">
              Location *
            </label>
            <input
              id="organisation-group-location-search"
              type="search"
              placeholder="Search verified locations"
              value={
                selectedLocation
                  ? locationLabel(selectedLocation)
                  : locationQuery
              }
              onChange={(event) => {
                const nextQuery = event.target.value;
                setLocationQuery(nextQuery);
                if (selectedLocation) setSelectedLocation(null);
              }}
              disabled={busy}
              aria-describedby="organisation-group-location-hint"
            />
            {selectedLocation && (
              <p className="field-hint" role="status">
                Selected: {locationLabel(selectedLocation)}&nbsp;
                <button
                  type="button"
                  className="admin-btn admin-btn-secondary"
                  onClick={() => {
                    setSelectedLocation(null);
                    setLocationQuery("");
                  }}
                  disabled={busy}
                >
                  Clear
                </button>
              </p>
            )}
            {locationQueryActive && !selectedLocation && (
              <div className="session-picker-list">
                {loadingLocations ? (
                  <p className="candidate-empty">Searching locations…</p>
                ) : locationResults.length === 0 ? (
                  <p className="candidate-empty">
                    No verified locations match “{locationQuery.trim()}”.
                  </p>
                ) : (
                  locationSearchResultsJsx
                )}
              </div>
            )}
            <p className="field-hint" id="organisation-group-location-hint">
              Search the venue catalogue. Only verified locations can be
              selected.
            </p>
          </div>
        )}
      </div>

      <label
        className="organisations-approval-toggle organisation-group-approval"
        htmlFor="organisation-group-requires-approval"
      >
        <input
          id="organisation-group-requires-approval"
          type="checkbox"
          checked={requiresApproval}
          onChange={(event) => setRequiresApproval(event.target.checked)}
          disabled={busy}
        />
        <span>
          Require approval for new members
          <small>
            Self-service join requests will remain pending until approved.
          </small>
        </span>
      </label>

      <div className="organisation-group-create-actions">
        <small>The group will belong to {organisation.name}.</small>
        <button
          type="submit"
          className="btn-primary"
          disabled={
            busy ||
            !name.trim() ||
            (selectableLocations.length > 0 && defaultLocationId == null) ||
            (selectableLocations.length === 0 && !selectedLocation)
          }
        >
          <Plus size={16} /> {busy ? "Creating…" : "Create group"}
        </button>
      </div>
    </form>
  );
}

function OrganisationEditForm({
  organisation,
  organisations,
  onCancel,
  onSaved,
}: {
  organisation: Organisation;
  organisations: Organisation[];
  onCancel: () => void;
  onSaved: (saved: Organisation) => void;
}) {
  const [name, setName] = useState(organisation.name);
  const [slug, setSlug] = useState(organisation.slug);
  const [acronym, setAcronym] = useState(organisation.acronym ?? "");
  const [type, setType] = useState<OrganisationType>(
    organisation.organisation_type,
  );
  const [description, setDescription] = useState(
    organisation.description ?? "",
  );
  const [website, setWebsite] = useState(organisation.website ?? "");
  const [parentId, setParentId] = useState<number | null>(
    organisation.parent_organisation_id,
  );
  const [representedCountryId, setRepresentedCountryId] = useState<
    number | null
  >(organisation.represented_country?.id ?? null);
  const [requiresApproval, setRequiresApproval] = useState(
    organisation.requires_approval,
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const { countries, countriesLoading } = useCountries();

  const candidates = useMemo(
    () => parentCandidates(organisations, organisation.id),
    [organisations, organisation.id],
  );

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setError("Please give the organisation a name.");
      return;
    }
    if (!slug.trim()) {
      setError("Please give the organisation a slug.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const saved = await api.updateOrganisation(organisation.id, {
        name: name.trim(),
        slug: slug.trim(),
        acronym: acronym.trim() || null,
        organisation_type: type,
        description: description.trim() || null,
        website: website.trim() || null,
        parent_organisation_id: parentId,
        represented_country_id: representedCountryId,
        requires_approval: requiresApproval,
      });
      onSaved(saved);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Failed to update organisation.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="organisations-edit-form" onSubmit={handleSubmit}>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="form-row">
        <label htmlFor="org-name">Name</label>
        <input
          id="org-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={busy}
          required
        />
      </div>
      <div className="form-row">
        <label htmlFor="org-slug">Slug</label>
        <input
          id="org-slug"
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
          disabled={busy}
          required
        />
        <p className="field-hint">Used in the organisation URL.</p>
      </div>
      <div className="form-row">
        <label htmlFor="org-acronym">Acronym</label>
        <input
          id="org-acronym"
          value={acronym}
          onChange={(e) => setAcronym(e.target.value)}
          disabled={busy}
        />
      </div>
      <div className="form-row">
        <label htmlFor="org-type">Type</label>
        <select
          id="org-type"
          value={type}
          onChange={(e) => setType(e.target.value as OrganisationType)}
          disabled={busy}
        >
          {ORGANISATION_TYPES.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      <div className="form-row">
        <label htmlFor="org-description">Description</label>
        <textarea
          id="org-description"
          value={description}
          rows={3}
          onChange={(e) => setDescription(e.target.value)}
          disabled={busy}
        />
      </div>
      <div className="form-row">
        <label htmlFor="org-website">Website</label>
        <input
          id="org-website"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
          disabled={busy}
        />
      </div>
      <div className="form-row">
        <label htmlFor="org-parent">Parent organisation</label>
        <select
          id="org-parent"
          value={parentId ?? ""}
          onChange={(e) =>
            setParentId(e.target.value ? Number(e.target.value) : null)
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
        <label htmlFor="org-represented-country">Represented country</label>
        {countriesLoading ? (
          <select id="org-represented-country" value="" disabled>
            <option value="">Loading countries…</option>
          </select>
        ) : (
          <select
            id="org-represented-country"
            value={representedCountryId ?? ""}
            onChange={(e) =>
              setRepresentedCountryId(
                e.target.value ? Number(e.target.value) : null,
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
        <label
          className="organisations-approval-toggle"
          htmlFor="org-requires-approval"
        >
          <input
            id="org-requires-approval"
            type="checkbox"
            checked={requiresApproval}
            onChange={(event) => setRequiresApproval(event.target.checked)}
            disabled={busy}
          />
          <span>
            Require approval for new members
            <small>
              New membership requests will remain pending until an officer
              approves them. When off, self-service joins are active
              immediately.
            </small>
          </span>
        </label>
      </div>
      <div className="form-actions">
        <button
          type="button"
          className="admin-btn"
          onClick={onCancel}
          disabled={busy}
        >
          Cancel
        </button>
        <button
          type="submit"
          className="admin-btn admin-btn-primary"
          disabled={busy}
        >
          {busy ? "Saving…" : "Save changes"}
        </button>
      </div>
    </form>
  );
}

function OrganisationRoster({ organisation }: { organisation: Organisation }) {
  const [memberships, setMemberships] = useState<OrganisationMembership[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const { user } = useAuth();
  const [joining, setJoining] = useState(false);

  // The caller's own seat, if any. A `pending` row already counts as having
  // asked for a seat, so it hides the join button the same way an active one
  // does (the API would answer 409 anyway).
  const myMembership = user?.account_id
    ? memberships.find(
        (membership) =>
          membership.account_id === user.account_id &&
          (membership.status === "active" || membership.status === "pending"),
      )
    : undefined;

  const join = async () => {
    setJoining(true);
    setError(null);
    setNotice(null);
    try {
      const { membership } = await api.joinOrganisation(organisation.id);
      setMemberships((current) => [
        membership,
        ...current.filter((item) => item.id !== membership.id),
      ]);
      setNotice(
        membership.status === "pending"
          ? "Your request is awaiting approval."
          : `You joined ${organisation.name}.`,
      );
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Failed to join organisation.",
      );
    } finally {
      setJoining(false);
    }
  };

  const load = useCallback(async () => {
    try {
      const result = await api.organisationMembers(organisation.id);
      setMemberships(result.data);
      setError(null);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Failed to load roster.",
      );
    }
  }, [organisation.id]);

  useEffect(() => {
    Promise.resolve().then(load);
  }, [load]);

  const changeRole = async (
    membership: OrganisationMembership,
    role: OrganisationMembershipRole,
  ) => {
    setBusyId(membership.id);
    setError(null);
    setNotice(null);
    try {
      const saved = await api.updateOrganisationMembership(
        organisation.id,
        membership.id,
        { role },
      );
      setMemberships((current) =>
        current.map((item) => (item.id === saved.id ? saved : item)),
      );
      setNotice(`${saved.person_name ?? "Member"} is now ${saved.role_label}.`);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Failed to update member.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (membership: OrganisationMembership) => {
    if (
      !window.confirm(
        `Remove ${membership.person_name ?? "this member"} from ${organisation.name}?`,
      )
    )
      return;
    setBusyId(membership.id);
    setError(null);
    setNotice(null);
    try {
      const result = await api.endOrganisationMembership(
        organisation.id,
        membership.id,
      );
      if (result.removed) {
        setMemberships((current) =>
          current.filter((item) => item.id !== membership.id),
        );
        setNotice(
          `Invitation to ${membership.person_name ?? "member"} withdrawn.`,
        );
      } else if (result.membership) {
        const saved = result.membership;
        setMemberships((current) =>
          current.map((item) => (item.id === saved.id ? saved : item)),
        );
        setNotice(
          `${result.membership.person_name ?? "Member"} removed from active roster.`,
        );
      }
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Failed to remove member.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const addFormerMember = async (membership: OrganisationMembership) => {
    if (
      !window.confirm(
        `Add ${membership.person_name ?? "this member"} back to ${organisation.name}?`,
      )
    )
      return;
    setBusyId(membership.id);
    setError(null);
    setNotice(null);
    try {
      const savedMembership = await api.updateOrganisationMembership(
        organisation.id,
        membership.id,
        { status: "active" },
      );
      setMemberships((current) =>
        current.map((item) =>
          item.id === savedMembership.id ? savedMembership : item,
        ),
      );
      setNotice(
        `${savedMembership.person_name ?? "Member"} added back to the roster.`,
      );
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Failed to add member back.",
      );
    } finally {
      setBusyId(null);
    }
  };
  const review = async (
    membership: OrganisationMembership,
    decision: "approve" | "reject",
  ) => {
    setBusyId(membership.id);
    setError(null);
    setNotice(null);
    try {
      if (decision === "approve") {
        const { membership: saved } = await api.approveOrganisationMembership(
          organisation.id,
          membership.id,
        );
        setMemberships((current) =>
          current.map((item) => (item.id === saved.id ? saved : item)),
        );
        setNotice(`${saved.person_name ?? "Member"} approved.`);
      } else {
        await api.rejectOrganisationMembership(organisation.id, membership.id);
        setMemberships((current) =>
          current.filter((item) => item.id !== membership.id),
        );
        setNotice(`${membership.person_name ?? "Member"}'s request rejected.`);
      }
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : `Failed to ${decision} request.`,
      );
    } finally {
      setBusyId(null);
    }
  };

  const pending = memberships.filter(
    (membership) => membership.status === "pending",
  );
  const active = memberships.filter(
    (membership) => membership.status === "active",
  );
  const suspended = memberships.filter(
    (membership) => membership.status === "suspended",
  );
  const former = memberships.filter(
    (membership) => membership.status === "ended",
  );

  return (
    <section className="detail-section organisations-roster-detail">
      <div className="organisations-roster-head">
        <h2>
          <UsersRound size={18} /> Members
        </h2>
        <div className="organisations-roster-head-actions">
          {user && !myMembership && (
            <button
              type="button"
              className="admin-btn admin-btn-primary"
              disabled={joining}
              onClick={() => void join()}
            >
              {joining
                ? organisation.requires_approval
                  ? "Sending request…"
                  : "Joining…"
                : organisation.requires_approval
                  ? "Request to join"
                  : "Join Organisation"}
            </button>
          )}
          {organisation.can_manage_members && (
            <button
              type="button"
              className="admin-btn"
              onClick={() => setShowAdd((value) => !value)}
            >
              {showAdd ? "Cancel adding" : "Add someone"}
            </button>
          )}
        </div>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {notice && !error && (
        <p className="admin-success" role="status">
          {notice}
        </p>
      )}
      {showAdd && organisation.can_manage_members && (
        <AddMemberForm
          organisation={organisation}
          memberships={memberships}
          onAdded={(membership) => {
            setMemberships((current) => [
              membership,
              ...current.filter((item) => item.id !== membership.id),
            ]);
            setShowAdd(false);
            setNotice(
              `${membership.person_name ?? "Member"} added to the roster.`,
            );
          }}
          onError={setError}
        />
      )}
      {pending.length > 0 && (
        <RosterGroup
          title={`Pending requests (${pending.length})`}
          memberships={pending}
          canManage={false}
          canApprove={organisation.can_approve_members}
          busyId={busyId}
          onRoleChange={changeRole}
          onRemove={remove}
          onReview={review}
        />
      )}
      {suspended.length > 0 && (
        <RosterGroup
          title={`Suspended members (${suspended.length})`}
          memberships={suspended}
          canManage={organisation.can_manage_members}
          busyId={busyId}
          onRoleChange={changeRole}
          onRemove={remove}
        />
      )}
      <RosterGroup
        title={`Active members (${active.length})`}
        memberships={active}
        canManage={organisation.can_manage_members}
        busyId={busyId}
        onRoleChange={changeRole}
        onRemove={remove}
      />
      {former.length > 0 && (
        <RosterGroup
          title={`Former members (${former.length})`}
          memberships={former}
          canManage={organisation.can_manage_members}
          busyId={busyId}
          onRoleChange={changeRole}
          onAdd={addFormerMember}
        />
      )}
    </section>
  );
}

function RosterGroup({
  title,
  memberships,
  canManage,
  canApprove = false,
  onReview,
  busyId,
  onRoleChange,
  onRemove,
  onAdd,
}: {
  title: string;
  memberships: OrganisationMembership[];
  canManage: boolean;
  canApprove?: boolean;
  onReview?: (
    membership: OrganisationMembership,
    decision: "approve" | "reject",
  ) => void;
  busyId: number | null;
  onRoleChange: (
    membership: OrganisationMembership,
    role: OrganisationMembershipRole,
  ) => void;
  onRemove?: (membership: OrganisationMembership) => void;
  onAdd?: (membership: OrganisationMembership) => void;
}) {
  return (
    <div className="organisations-roster-group">
      <h4>{title}</h4>
      {memberships.length === 0 ? (
        <p className="organisations-roster-empty">No members.</p>
      ) : (
        <ul className="organisations-roster-list">
          {memberships.map((membership) => (
            <li className="organisations-roster-row" key={membership.id}>
              <span className="organisations-roster-name">
                {membership.person_name ?? `Person #${membership.person_id}`}{" "}
                <span className="organisations-roster-tag">
                  {membership.status_label}
                </span>
              </span>
              {canManage ? (
                <select
                  aria-label={`Role for ${membership.person_name ?? membership.person_id}`}
                  value={membership.role}
                  disabled={busyId !== null}
                  onChange={(e) =>
                    onRoleChange(
                      membership,
                      e.target.value as OrganisationMembershipRole,
                    )
                  }
                >
                  {MEMBERSHIP_ROLES.map((role) => (
                    <option key={role.value} value={role.value}>
                      {role.label}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="organisations-roster-role">
                  {membership.role_label}
                </span>
              )}
              {canApprove && membership.status === "pending" && onReview && (
                <>
                  <button
                    type="button"
                    className="admin-btn admin-btn-primary"
                    disabled={busyId !== null}
                    onClick={() => onReview(membership, "approve")}
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    className="admin-btn admin-btn-danger"
                    disabled={busyId !== null}
                    onClick={() => onReview(membership, "reject")}
                  >
                    Reject
                  </button>
                </>
              )}
              {canManage && onAdd && (
                <button
                  type="button"
                  className="admin-btn admin-btn-primary"
                  disabled={busyId !== null}
                  onClick={() => onAdd(membership)}
                >
                  Add
                </button>
              )}
              {canManage && onRemove && (
                <button
                  type="button"
                  className="admin-btn admin-btn-danger"
                  disabled={busyId !== null}
                  onClick={() => onRemove(membership)}
                >
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AddMemberForm({
  organisation,
  memberships,
  onAdded,
  onError,
}: {
  organisation: Organisation;
  memberships: OrganisationMembership[];
  onAdded: (membership: OrganisationMembership) => void;
  onError: (message: string | null) => void;
}) {
  const [query, setQuery] = useState("");
  const [candidates, setCandidates] = useState<OrganisationMemberCandidate[]>(
    [],
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [role, setRole] = useState<OrganisationMembershipRole>("member");
  const [busy, setBusy] = useState(false);
  const existingKeys = useMemo(
    () =>
      new Set(
        memberships.map(
          (membership) =>
            `${membership.memberable_type ?? membership.member_type ?? "Account"}:${membership.memberable_id ?? membership.member_id ?? membership.account_id ?? membership.person_id}`,
        ),
      ),
    [memberships],
  );

  const queryActive = query.trim().length >= 2;
  const visibleCandidates = queryActive ? candidates : [];

  useEffect(() => {
    if (!queryActive) return;
    let cancelled = false;
    api
      .organisationMemberCandidates(organisation.id, query.trim())
      .then((result) => {
        if (!cancelled) setCandidates(result);
      })
      .catch((reason) => {
        if (!cancelled)
          onError(
            reason instanceof Error
              ? reason.message
              : "Failed to search members.",
          );
      });
    return () => {
      cancelled = true;
    };
  }, [organisation.id, query, onError, queryActive]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const selected = visibleCandidates.find(
      (candidate) => candidate.id === selectedId,
    );
    if (!selected) {
      onError("Choose a person to add.");
      return;
    }
    setBusy(true);
    onError(null);
    try {
      const payload: OrganisationMemberInput = selected.account_id
        ? { account_id: selected.account_id }
        : {
            memberable_type: selected.memberable_type,
            memberable_id: selected.memberable_id,
          };
      const membership = await api.addOrganisationMember(
        organisation.id,
        payload,
        { role },
      );
      onAdded(membership);
      setQuery("");
      setCandidates([]);
      setSelectedId(null);
    } catch (reason) {
      onError(
        reason instanceof Error ? reason.message : "Failed to add member.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="organisations-add" onSubmit={submit}>
      <div className="form-row">
        <label htmlFor="member-search">Search by name</label>
        <input
          id="member-search"
          placeholder="Search by name"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          disabled={busy}
        />
      </div>
      {visibleCandidates.length > 0 && (
        <ul className="organisations-add-results">
          {visibleCandidates.map((candidate) => {
            const key = `${candidate.memberable_type}:${candidate.memberable_id}`;
            const exists = existingKeys.has(key);
            return (
              <li key={candidate.id}>
                <span>
                  {candidate.display_name}
                  <small> {candidate.member_type_label}</small>
                </span>
                <button
                  type="button"
                  className="admin-btn"
                  disabled={exists || busy}
                  onClick={() => setSelectedId(candidate.id)}
                >
                  {exists
                    ? "Already on roster"
                    : selectedId === candidate.id
                      ? "Selected"
                      : "Select"}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="form-row">
        <label htmlFor="member-role">Role</label>
        <select
          id="member-role"
          value={role}
          onChange={(e) =>
            setRole(e.target.value as OrganisationMembershipRole)
          }
          disabled={busy}
        >
          {MEMBERSHIP_ROLES.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      <div className="form-actions">
        <button
          type="submit"
          className="admin-btn admin-btn-primary"
          disabled={busy}
        >
          {busy ? "Adding…" : "Add"}
        </button>
      </div>
    </form>
  );
}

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
