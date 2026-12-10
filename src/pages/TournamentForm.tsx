import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  api,
  type Division,
  type DivisionScheme,
  type Organisation,
  type Location,
  type Court,
  type PublicationState,
  type Tournament,
  type TournamentOptions,
  type TournamentScope,
  type WatchLink,
} from "../api";
import { useAuth } from "../auth/AuthContext";
import LocationForm from "../components/locations/LocationForm";

interface TournamentFormProps {
  initial: Tournament | null;
  onCancel: () => void;
  onSuccess: (saved: Tournament) => void;
}

interface FormState {
  name: string;
  organisation_id: string;
  description: string;
  website_url: string;
  location_name: string;
  location_id: string;
  court_id: string;
  location_detail: string;
  timezone: string;
  scope: TournamentScope;
  division_scheme: DivisionScheme;
  publication_state: PublicationState;
  all_day: boolean;
  starts_at: string;
  ends_at: string;
}

const TIMEZONES = [
  "UTC",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Paris",
  "Asia/Tokyo",
];

const SCOPE_LABELS: Record<TournamentScope, string> = {
  club: "Club",
  state: "State",
  national: "National",
  international: "International",
  other: "Other",
};

const SCHEME_LABELS: Record<DivisionScheme, string> = {
  letter: "Letter levels (B … AAAA)",
  numbered: "Numbered divisions (1, 2, 3 …)",
};

const PUBLICATION_LABELS: Record<PublicationState, string> = {
  draft: "Draft",
  active: "Active",
  cancelled: "Cancelled",
  archived: "Archived",
};

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** Today's date as "YYYY-MM-DD" in the browser's timezone. */
function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * ISO instant → "YYYY-MM-DD" (or "YYYY-MM-DDTHH:mm") wall-clock time in the
 * tournament's timezone, matching how the API stores and re-parses the value.
 */
function formatInTimezone(
  iso: string,
  timeZone: string,
  withTime: boolean,
): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    ...(withTime
      ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }
      : {}),
  }).formatToParts(new Date(iso));
  const part = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? "";
  const date = `${part("year")}-${part("month")}-${part("day")}`;
  return withTime ? `${date}T${part("hour")}:${part("minute")}` : date;
}

/** The day after a "YYYY-MM-DD" date, computed in UTC so DST cannot shift it. */
function nextDay(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  const d = new Date(Date.UTC(year, month - 1, day + 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export default function TournamentForm({
  initial,
  onCancel,
  onSuccess,
}: TournamentFormProps) {
  const isNew = !initial;
  const { user } = useAuth();
  const [options, setOptions] = useState<TournamentOptions | null>(null);
  const [organisations, setOrganisations] = useState<Organisation[] | null>(
    null,
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [formData, setFormData] = useState<FormState>(() => {
    const allDay = initial?.all_day ?? true;
    const browserTimezone =
      Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    const timezone = initial?.timezone ?? browserTimezone;
    const start = initial
      ? formatInTimezone(initial.starts_at, timezone, !allDay)
      : today();
    const end = initial
      ? formatInTimezone(initial.ends_at, timezone, !allDay)
      : allDay
        ? nextDay(today())
        : `${today()}T23:59`;
    return {
      name: initial?.name ?? "",
      organisation_id: initial ? String(initial.organisation.id) : "",
      description: initial?.description ?? "",
      website_url: initial?.website_url ?? "",
      location_name: initial?.location_name ?? "",
      location_id: initial?.location ? String(initial.location.id) : "",
      court_id: initial?.court ? String(initial.court.id) : "",
      location_detail: initial?.location_detail ?? "",
      timezone,
      scope: initial?.scope ?? "club",
      division_scheme: initial?.division_scheme ?? "numbered",
      publication_state: initial?.publication_state ?? "draft",
      all_day: allDay,
      starts_at: start,
      ends_at: end,
    };
  });

  // Division selection state
  const [selectedDivisionCodes, setSelectedDivisionCodes] = useState<string[]>(
    [],
  );
  const [selectedDivisionNumbers, setSelectedDivisionNumbers] = useState<
    number[]
  >([]);

  // Initialize selected divisions from existing divisions when editing
  useEffect(() => {
    if (initial && initial.divisions) {
      if (formData.division_scheme === "letter") {
        const codes = initial.divisions
          .filter((d) => d.letter_level)
          .map((d) => d.letter_level!);
        setSelectedDivisionCodes(codes);
      } else {
        const numbers = initial.divisions
          .filter((d) => d.division_number !== null)
          .map((d) => d.division_number!);
        setSelectedDivisionNumbers(numbers);
      }
    }
  }, [initial, formData.division_scheme]);

  // Site admins may create a tournament for any active organisation. Everyone
  // else is limited to the organisations where they are the owner or an
  // administrator: `mine=1` returns the organisations they actively belong to,
  // and the server-stamped `can_edit` flag narrows that to their officer seats
  // — the same judgement the API applies when the create request arrives.
  const isAdminUser = user?.roles?.includes("admin") ?? false;
  const [locations, setLocations] = useState<Location[]>([]);
  const [courts, setCourts] = useState<Court[]>([]);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);

  // Fields the organiser owns: the ones they edited in this session, and —
  // when editing — the ones the persisted tournament already had. A prefill
  // writes only to the fields it does not own, so it can replace its own
  // earlier suggestion but never the organiser's work.
  const touchedFields = useRef<Set<string>>(new Set());
  const markTouched = (field: string) => {
    touchedFields.current.add(field);
  };

  /**
   * Fill the form from an organisation's venue.
   *
   * The venue is a *suggestion*. A field is filled only while the
   * organiser does not own it: either because they edited it in this session,
   * or because the saved tournament already carried it. Changing the
   * organisation therefore replaces the previous suggestion, not the
   * organiser's work.
   */
  const applyDefaultLocation = useCallback(
    (location: Location | null | undefined, organisationId?: string) => {
      setFormData((current) => {
        const next: FormState = { ...current };
        if (organisationId !== undefined) next.organisation_id = organisationId;
        if (!location) return next;
        const fill = <K extends keyof FormState>(
          key: K,
          value: FormState[K],
        ) => {
          if (touchedFields.current.has(key)) return;
          next[key] = value;
        };
        fill("location_id", String(location.id));
        fill("location_name", location.name);
        if (location.timezone) fill("timezone", location.timezone);
        return next;
      });
      if (!location) return;

      setLocations((rows) =>
        rows.some((row) => row.id === location.id) ? rows : [location, ...rows],
      );
      void api
        .locationCourts(location.id)
        .then(setCourts)
        .catch(() => setCourts([]));
    },
    [],
  );

  // The venue dropdown lists only the venues attached to the selected
  // organisation. When the organisation changes, fetch its venues and
  // pre-select the default one (or the first) unless the organiser has
  // already picked a venue or is editing a tournament that has one.
  useEffect(() => {
    if (!formData.organisation_id) {
      setLocations([]);
      return;
    }
    let active = true;
    api
      .organisationLocations(Number(formData.organisation_id))
      .then((response) => {
        if (!active) return;
        const orgLocations = response.locations;
        setLocations(orgLocations);

        const hasUserChosenLocation = touchedFields.current.has("location_id");
        const hasInitialLocation = !!initial?.location;
        if (
          !hasUserChosenLocation &&
          !hasInitialLocation &&
          orgLocations.length > 0
        ) {
          const defaultLoc =
            orgLocations.find(
              (loc) => (loc as { default?: boolean }).default === true,
            ) || orgLocations[0];
          applyDefaultLocation(defaultLoc, formData.organisation_id);
        }
      })
      .catch(() => {
        if (active) setLocations([]);
      });
    return () => {
      active = false;
    };
  }, [formData.organisation_id, applyDefaultLocation, initial?.location]);

  useEffect(() => {
    if (!initial) return;
    // A saved tournament's own values are the organiser's, even before they
    // touch the form again.
    const locked = new Set<string>();
    if (initial.location) locked.add("location_id");
    if (initial.location_name) locked.add("location_name");
    // A persisted tournament always carries a timezone; leave it alone.
    locked.add("timezone");
    touchedFields.current = locked;
  }, [initial]);

  useEffect(() => {
    let active = true;
    api
      .tournamentOptions()
      .then((loaded) => {
        if (active) setOptions(loaded);
      })
      .catch(() => {});
    api
      .organisations("active", undefined, false, !isAdminUser)
      .then((response) => {
        if (!active) return;
        setOrganisations(
          isAdminUser
            ? response.data
            : response.data.filter((org) => org.can_edit),
        );
      })
      .catch(() => {
        // Surface the form anyway; the select then offers only an existing
        // tournament's organisation (if any) and the error surfaces on save.
        if (active) setOrganisations([]);
      });
    // Strict mode: the venue dropdown lists only venues attached to the
    // selected organisation (fetched by the org-scoped effect above), even
    // for legacy tournaments. Unattached legacy venues are not injected.
    if (formData.location_id && typeof api.locationCourts === "function") {
      api
        .locationCourts(Number(formData.location_id))
        .then((rows) => {
          if (active) setCourts(rows);
        })
        .catch(() => {
          if (active) setCourts([]);
        });
    }
    return () => {
      active = false;
    };
  }, [initial, isAdminUser]);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setFormData((prev) => ({ ...prev, [key]: value }));
  }

  const handleOrganisationChange = (organisationId: string) => {
    // Clear location and court selections when organisation changes,
    // since venues are organisation-specific. The effect above fetches
    // the new organisation's venues and auto-selects the default/first one.
    setFormData((prev) => ({
      ...prev,
      organisation_id: organisationId,
      location_id: "",
      court_id: "",
      location_name: "",
      location_detail: "",
    }));
  };

  function handleAllDayChange(allDay: boolean) {
    setFormData((prev) => {
      if (prev.all_day === allDay) return prev;
      const toTime = (value: string, fallback: string) =>
        value ? `${value.slice(0, 10)}T${fallback}` : value;
      const toDate = (value: string) => (value ? value.slice(0, 10) : value);
      return {
        ...prev,
        all_day: allDay,
        starts_at: allDay
          ? toDate(prev.starts_at)
          : toTime(prev.starts_at, "00:00"),
        ends_at: allDay ? toDate(prev.ends_at) : toTime(prev.ends_at, "23:59"),
      };
    });
  }

  function handleStartChange(value: string) {
    setFormData((prev) => {
      let ends = prev.ends_at;
      // Keep the end after the start whenever the start moves past it.
      if (value && ends && ends <= value) {
        ends = prev.all_day ? nextDay(value) : `${value.slice(0, 10)}T23:59`;
      }
      return { ...prev, starts_at: value, ends_at: ends };
    });
  }

  // --- divisions & watch links & lifecycle (edit mode only) -----------------
  const [divisions, setDivisions] = useState<Division[]>(
    initial?.divisions ?? [],
  );
  const [watchLinks, setWatchLinks] = useState<WatchLink[]>(
    initial?.watch_links ?? [],
  );
  const [newLink, setNewLink] = useState({
    name: "",
    url: "",
    provider: "youtube",
  });
  const [childBusy, setChildBusy] = useState<string | null>(null);
  const [childError, setChildError] = useState<string | null>(null);

  function runChildAction(key: string, action: () => Promise<void>) {
    setChildBusy(key);
    setChildError(null);
    action()
      .catch((err) =>
        setChildError(
          err instanceof Error
            ? err.message
            : "The action could not be completed.",
        ),
      )
      .finally(() => setChildBusy(null));
  }

  function toggleDivision(division: Division) {
    if (!initial) return;
    void runChildAction(`division-${division.id}`, async () => {
      const updated = await api.updateDivision(initial.id, division.id, {
        active: !division.active,
      });
      setDivisions((prev) =>
        prev.map((d) => (d.id === division.id ? updated : d)),
      );
    });
  }

  function removeDivision(division: Division) {
    if (!initial) return;
    void runChildAction(`division-${division.id}`, async () => {
      await api.deleteDivision(initial.id, division.id);
      setDivisions((prev) => prev.filter((d) => d.id !== division.id));
    });
  }

  function addWatchLink() {
    if (!initial || !newLink.name.trim() || !newLink.url.trim()) return;
    void runChildAction("add-link", async () => {
      const link = await api.createWatchLink(initial.id, {
        name: newLink.name.trim(),
        url: newLink.url.trim(),
        provider: newLink.provider.trim() || "other",
        starts_at: new Date().toISOString(),
      });
      setWatchLinks((prev) => [...prev, link]);
      setNewLink({ name: "", url: "", provider: "youtube" });
    });
  }

  function removeWatchLink(link: WatchLink) {
    if (!initial) return;
    void runChildAction(`link-${link.id}`, async () => {
      await api.deleteWatchLink(initial.id, link.id);
      setWatchLinks((prev) => prev.filter((l) => l.id !== link.id));
    });
  }

  function moveWatchLink(link: WatchLink, direction: -1 | 1) {
    if (!initial) return;
    void runChildAction(`link-${link.id}`, async () => {
      const updated = await api.updateWatchLink(initial.id, link.id, {
        position: link.position + direction,
      });
      setWatchLinks((prev) =>
        prev
          .map((l) => (l.id === link.id ? updated : l))
          .sort((a, b) => a.position - b.position),
      );
    });
  }

  function lifecycle(
    action: "publish" | "archive" | "cancel" | "restore" | "delete",
  ) {
    if (!initial) return;
    const confirmations: Record<string, string> = {
      cancel: "Cancel this tournament? Participants will see it as cancelled.",
      archive:
        "Archive this tournament? It will be hidden from public listings.",
      delete: "Delete this tournament permanently? This cannot be undone.",
    };
    const message = confirmations[action];
    if (message && !window.confirm(message)) return;
    void runChildAction(action, async () => {
      if (action === "delete") {
        await api.deleteTournament(initial.id);
        onCancel();
        return;
      }
      const saved =
        action === "publish"
          ? await api.publishTournament(initial.id)
          : action === "archive"
            ? await api.archiveTournament(initial.id)
            : action === "cancel"
              ? await api.cancelTournament(initial.id)
              : await api.restoreTournament(initial.id);
      setFormData((prev) => ({
        ...prev,
        publication_state: saved.publication_state,
      }));
      setDivisions(saved.divisions);
      setWatchLinks(saved.watch_links);
    });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!formData.organisation_id) {
      setError("Select an organisation.");
      return;
    }
    if (!formData.starts_at || !formData.ends_at) {
      setError("Start and end are required.");
      return;
    }
    if (formData.ends_at < formData.starts_at) {
      setError(
        formData.all_day
          ? "The end date must be after the start date."
          : "The end must be after the start.",
      );
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: formData.name.trim(),
        organisation_id: Number(formData.organisation_id),
        scope: formData.scope,
        division_scheme: formData.division_scheme,
        publication_state: formData.publication_state,
        website_url: formData.website_url.trim() || null,
        description: formData.description.trim() || null,
        location_name: formData.location_name.trim() || null,
        location_id: formData.location_id ? Number(formData.location_id) : null,
        court_id: formData.court_id ? Number(formData.court_id) : null,
        location_detail: formData.location_detail.trim() || null,
        timezone: formData.timezone,
        all_day: formData.all_day,
        starts_at: formData.starts_at,
        ends_at: formData.ends_at,
      };

      let saved: Tournament;
      if (isNew) {
        saved = await api.createTournament(payload);
        // Create selected divisions for new tournament
        await createSelectedDivisions(saved.id);
      } else {
        saved = await api.updateTournament(initial!.id, payload);
        // Sync divisions for existing tournament
        await syncSelectedDivisions(initial!.id);
      }
      onSuccess(saved);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save tournament.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function createSelectedDivisions(tournamentId: number) {
    if (formData.division_scheme === "letter") {
      for (const code of selectedDivisionCodes) {
        await api.createDivision(tournamentId, { letter_level: code });
      }
    } else {
      for (const num of selectedDivisionNumbers) {
        await api.createDivision(tournamentId, { division_number: num });
      }
    }
  }

  async function syncSelectedDivisions(tournamentId: number) {
    const currentDivisions = divisions;

    if (formData.division_scheme === "letter") {
      const selectedSet = new Set(selectedDivisionCodes);

      // Create new divisions for selected codes that don't exist
      for (const code of selectedDivisionCodes) {
        const exists = currentDivisions.some((d) => d.letter_level === code);
        if (!exists) {
          await api.createDivision(tournamentId, { letter_level: code });
        }
      }

      // Deactivate divisions that are no longer selected
      for (const div of currentDivisions) {
        if (
          div.letter_level &&
          !selectedSet.has(div.letter_level) &&
          div.active
        ) {
          await api.updateDivision(tournamentId, div.id, { active: false });
        }
      }
    } else {
      const selectedSet = new Set(selectedDivisionNumbers);

      // Create new divisions for selected numbers that don't exist
      for (const num of selectedDivisionNumbers) {
        const exists = currentDivisions.some((d) => d.division_number === num);
        if (!exists) {
          await api.createDivision(tournamentId, { division_number: num });
        }
      }

      // Deactivate divisions that are no longer selected
      for (const div of currentDivisions) {
        if (
          div.division_number !== null &&
          !selectedSet.has(div.division_number) &&
          div.active
        ) {
          await api.updateDivision(tournamentId, div.id, { active: false });
        }
      }
    }
  }

  if (!options || !organisations) {
    return <div className="loading">Loading…</div>;
  }

  // An existing tournament's organisation may be archived or outside the first
  // page of the picker, so keep it selectable.
  const organisationChoices =
    initial && !organisations.some((o) => o.id === initial.organisation.id)
      ? [initial.organisation, ...organisations]
      : organisations;
  const timezoneChoices = Array.from(
    new Set([formData.timezone, ...TIMEZONES]),
  );

  return (
    <form className="admin-form tournament-editor" onSubmit={handleSubmit}>
      {error && (
        <div className="auth-flash auth-flash-error" role="alert">
          {error}
        </div>
      )}

      <div className="admin-field">
        <label htmlFor="tournament-name">Name *</label>
        <input
          id="tournament-name"
          type="text"
          value={formData.name}
          onChange={(e) => set("name", e.target.value)}
          placeholder="e.g. Summer Sand Series"
          maxLength={255}
          required
        />
      </div>

      <div className="admin-field">
        <label htmlFor="tournament-organisation">Organisation *</label>
        <select
          id="tournament-organisation"
          value={formData.organisation_id}
          onChange={(e) => handleOrganisationChange(e.target.value)}
          required
        >
          <option value="">Select an organisation</option>
          {organisationChoices.map((org) => (
            <option key={org.id} value={org.id}>
              {org.name}
            </option>
          ))}
        </select>
        {!isAdminUser && organisations.length === 0 && (
          <p className="field-hint">
            You can only create tournaments for organisations where you are the
            owner or an administrator.
          </p>
        )}
      </div>

      <div className="admin-field tournament-editor-description">
        <label htmlFor="tournament-description">Description</label>
        <textarea
          id="tournament-description"
          value={formData.description}
          onChange={(e) => set("description", e.target.value)}
          placeholder="What is this tournament about?"
          rows={4}
        />
      </div>

      <div className="admin-field">
        <label htmlFor="tournament-website">Website</label>
        <input
          id="tournament-website"
          type="url"
          value={formData.website_url}
          onChange={(e) => set("website_url", e.target.value)}
          placeholder="https://…"
        />
      </div>

      <div className="admin-field">
        <label htmlFor="tournament-location">Verified venue</label>
        <select
          id="tournament-location"
          value={formData.location_id}
          onChange={(e) => {
            const selected = locations.find(
              (row) => row.id === Number(e.target.value),
            );
            set("location_id", e.target.value);
            set("court_id", "");
            // A venue the organiser picked is theirs; no prefill may replace it.
            markTouched("location_id");
            if (selected) {
              set("location_name", selected.name);
              markTouched("location_name");
            }
            if (e.target.value)
              void api
                .locationCourts(Number(e.target.value))
                .then(setCourts)
                .catch(() => setCourts([]));
            else setCourts([]);
          }}
        >
          <option value="">No canonical location</option>
          {locations.map((row) => (
            <option key={row.id} value={row.id}>
              {row.name}
            </option>
          ))}
        </select>
      </div>
      <LocationForm
        mode="create"
        idPrefix="tournament-proposal"
        onCreated={(location) => {
          setLocations((current) => [
            location,
            ...current.filter((row) => row.id !== location.id),
          ]);
          // A venue the organiser proposed is theirs; no prefill may replace it.
          markTouched("location_id");
          markTouched("location_name");
          setFormData((current) => ({
            ...current,
            location_id: String(location.id),
            court_id: "",
            location_name: location.name,
          }));
          setCourts([]);
          setLocationNotice(
            location.geocoding_status === "pending"
              ? "Venue proposal selected. Coordinate lookup is pending."
              : "Venue proposal selected and awaiting verification.",
          );
        }}
      />
      {locationNotice && (
        <p className="field-hint" role="status">
          {locationNotice}
        </p>
      )}
      {courts.length > 0 && (
        <div className="admin-field">
          <label htmlFor="tournament-court">Court</label>
          <select
            id="tournament-court"
            value={formData.court_id}
            onChange={(e) => set("court_id", e.target.value)}
          >
            <option value="">No specific court</option>
            {courts.map((court) => (
              <option key={court.id} value={court.id}>
                {court.name}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="admin-field">
        <label htmlFor="tournament-location-name">Venue label</label>
        <input
          id="tournament-location-name"
          type="text"
          value={formData.location_name}
          onChange={(e) => {
            markTouched("location_name");
            set("location_name", e.target.value);
          }}
          placeholder="e.g. Copacabana Beach"
        />
      </div>
      <div className="admin-field">
        <label htmlFor="tournament-location-detail">
          Meeting point / access details
        </label>
        <input
          id="tournament-location-detail"
          type="text"
          value={formData.location_detail}
          onChange={(e) => set("location_detail", e.target.value)}
          placeholder="e.g. Court 3, north entrance"
        />
      </div>

      <div className="admin-field-row">
        <div className="admin-field">
          <label htmlFor="tournament-scope">Scope</label>
          <select
            id="tournament-scope"
            value={formData.scope}
            onChange={(e) => set("scope", e.target.value as TournamentScope)}
          >
            {options.scopes.map((scope) => (
              <option key={scope} value={scope}>
                {SCOPE_LABELS[scope] ?? scope}
              </option>
            ))}
          </select>
        </div>
        <div className="admin-field">
          <label htmlFor="tournament-scheme">Division Scheme</label>
          <select
            id="tournament-scheme"
            disabled={initial?.division_scheme === "letter"}
            value={formData.division_scheme}
            onChange={(e) =>
              set("division_scheme", e.target.value as DivisionScheme)
            }
          >
            {(initial?.division_scheme === "letter"
              ? (["letter"] as const)
              : (["numbered"] as const)
            ).map((scheme) => (
              <option key={scheme} value={scheme}>
                {SCHEME_LABELS[scheme] ?? scheme}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Division Selection Checkboxes */}
      <div className="admin-field">
        <label>Divisions</label>
        <div className="division-checkboxes">
          {formData.division_scheme === "letter" && options?.ordered_levels && (
            <div className="checkbox-grid">
              {options.ordered_levels.map((level) => (
                <label key={level} className="checkbox-label">
                  <input
                    type="checkbox"
                    value={level}
                    checked={selectedDivisionCodes.includes(level)}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedDivisionCodes((prev) => [...prev, level]);
                      } else {
                        setSelectedDivisionCodes((prev) =>
                          prev.filter((c) => c !== level),
                        );
                      }
                    }}
                  />
                  <span>{level}</span>
                </label>
              ))}
            </div>
          )}
          {formData.division_scheme === "numbered" && (
            <div className="checkbox-grid">
              {Array.from({ length: 16 }, (_, i) => i + 1).map((num) => (
                <label key={num} className="checkbox-label">
                  <input
                    type="checkbox"
                    value={num}
                    checked={selectedDivisionNumbers.includes(num)}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedDivisionNumbers((prev) => [...prev, num]);
                      } else {
                        setSelectedDivisionNumbers((prev) =>
                          prev.filter((n) => n !== num),
                        );
                      }
                    }}
                  />
                  <span>Division {num}</span>
                </label>
              ))}
            </div>
          )}
          <p className="field-hint">
            Select all divisions for this tournament.
          </p>
        </div>
      </div>

      <div className="admin-field-row">
        <div className="admin-field">
          <label htmlFor="tournament-timezone">Timezone</label>
          <select
            id="tournament-timezone"
            value={formData.timezone}
            onChange={(e) => {
              markTouched("timezone");
              set("timezone", e.target.value);
            }}
          >
            {timezoneChoices.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </select>
        </div>
        <div className="admin-field">
          <label htmlFor="tournament-publication-state">
            Publication State
          </label>
          <select
            id="tournament-publication-state"
            value={formData.publication_state}
            onChange={(e) =>
              set("publication_state", e.target.value as PublicationState)
            }
          >
            {(Object.keys(PUBLICATION_LABELS) as PublicationState[]).map(
              (state) => (
                <option key={state} value={state}>
                  {PUBLICATION_LABELS[state]}
                </option>
              ),
            )}
          </select>
        </div>
      </div>

      <div className="admin-field">
        <label htmlFor="tournament-format">Format</label>
        <select
          id="tournament-format"
          value={formData.all_day ? "all-day" : "timed"}
          onChange={(e) => handleAllDayChange(e.target.value === "all-day")}
        >
          <option value="all-day">All day</option>
          <option value="timed">Specific times</option>
        </select>
      </div>

      <div className="admin-field-row">
        <div className="admin-field">
          <label htmlFor="tournament-starts-at">
            {formData.all_day ? "Start Date *" : "Starts At *"}
          </label>
          <input
            id="tournament-starts-at"
            type={formData.all_day ? "date" : "datetime-local"}
            value={formData.starts_at}
            onChange={(e) => handleStartChange(e.target.value)}
            required
          />
        </div>
        <div className="admin-field">
          <label htmlFor="tournament-ends-at">
            {formData.all_day ? "End Date *" : "Ends At *"}
          </label>
          <input
            id="tournament-ends-at"
            type={formData.all_day ? "date" : "datetime-local"}
            value={formData.ends_at}
            onChange={(e) => set("ends_at", e.target.value)}
            required
          />
        </div>
      </div>

      {formData.all_day && (
        <p className="video-form-note">
          An all-day tournament needs an end date after the start date — a
          single-day event runs from its start date to the following day.
        </p>
      )}

      {!isNew && (
        <>
          <section className="admin-form-section tournament-editor-divisions">
            <h3>Divisions</h3>
            {divisions.length === 0 ? (
              <p className="video-form-note">
                No divisions yet. Use the checkboxes above to add divisions.
              </p>
            ) : (
              <ul className="admin-child-list">
                {divisions.map((division) => (
                  <li key={division.id} className="admin-child-row">
                    <span>
                      {division.division_code}
                      {division.active ? "" : " (inactive)"}
                    </span>
                    <span className="admin-child-actions">
                      <button
                        type="button"
                        className="admin-btn"
                        onClick={() => toggleDivision(division)}
                        disabled={childBusy !== null}
                      >
                        {division.active ? "Deactivate" : "Activate"}
                      </button>
                      <button
                        type="button"
                        className="admin-btn"
                        onClick={() => removeDivision(division)}
                        disabled={childBusy !== null}
                      >
                        Remove
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="admin-form-section">
            <h3>Watch links</h3>
            {watchLinks.length === 0 ? (
              <p className="video-form-note">No watch links yet.</p>
            ) : (
              <ul className="admin-child-list">
                {watchLinks.map((link, index) => (
                  <li key={link.id} className="admin-child-row">
                    <span>
                      {link.name} — {link.url}
                    </span>
                    <span className="admin-child-actions">
                      <button
                        type="button"
                        className="admin-btn"
                        onClick={() => moveWatchLink(link, -1)}
                        disabled={index === 0 || childBusy !== null}
                        aria-label={`Move ${link.name} up`}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="admin-btn"
                        onClick={() => moveWatchLink(link, 1)}
                        disabled={
                          index === watchLinks.length - 1 || childBusy !== null
                        }
                        aria-label={`Move ${link.name} down`}
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        className="admin-btn"
                        onClick={() => removeWatchLink(link)}
                        disabled={childBusy !== null}
                      >
                        Remove
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <div className="admin-field-row">
              <input
                type="text"
                value={newLink.name}
                onChange={(e) =>
                  setNewLink((p) => ({ ...p, name: e.target.value }))
                }
                placeholder="Name (e.g. Livestream)"
              />
              <input
                type="url"
                value={newLink.url}
                onChange={(e) =>
                  setNewLink((p) => ({ ...p, url: e.target.value }))
                }
                placeholder="https://…"
              />
              <input
                type="text"
                value={newLink.provider}
                onChange={(e) =>
                  setNewLink((p) => ({ ...p, provider: e.target.value }))
                }
                placeholder="provider (e.g. youtube)"
              />
              <button
                type="button"
                className="admin-btn"
                onClick={addWatchLink}
                disabled={
                  childBusy !== null ||
                  !newLink.name.trim() ||
                  !newLink.url.trim()
                }
              >
                Add link
              </button>
            </div>
          </section>

          <section className="admin-form-section">
            <h3>Lifecycle</h3>
            <div className="admin-form-actions">
              {formData.publication_state === "draft" && (
                <button
                  type="button"
                  className="admin-btn"
                  onClick={() => lifecycle("publish")}
                  disabled={childBusy !== null}
                >
                  Publish
                </button>
              )}
              {(formData.publication_state === "draft" ||
                formData.publication_state === "active") && (
                <button
                  type="button"
                  className="admin-btn"
                  onClick={() => lifecycle("archive")}
                  disabled={childBusy !== null}
                >
                  Archive
                </button>
              )}
              {formData.publication_state === "active" && (
                <button
                  type="button"
                  className="admin-btn"
                  onClick={() => lifecycle("cancel")}
                  disabled={childBusy !== null}
                >
                  Cancel tournament
                </button>
              )}
              {(formData.publication_state === "cancelled" ||
                formData.publication_state === "archived") && (
                <button
                  type="button"
                  className="admin-btn"
                  onClick={() => lifecycle("restore")}
                  disabled={childBusy !== null}
                >
                  Restore
                </button>
              )}
              <button
                type="button"
                className="admin-btn admin-btn-danger"
                onClick={() => lifecycle("delete")}
                disabled={childBusy !== null}
              >
                Delete permanently
              </button>
            </div>
          </section>

          {childError && (
            <div className="auth-flash auth-flash-error" role="alert">
              {childError}
            </div>
          )}
        </>
      )}

      <div className="admin-form-actions">
        <button
          type="button"
          className="admin-btn"
          onClick={onCancel}
          disabled={saving}
        >
          Cancel
        </button>
        <button
          type="submit"
          className="admin-btn admin-btn-add"
          disabled={
            saving || !formData.name.trim() || !formData.organisation_id
          }
        >
          {saving ? "Saving..." : isNew ? "Create Tournament" : "Save Changes"}
        </button>
      </div>
    </form>
  );
}
