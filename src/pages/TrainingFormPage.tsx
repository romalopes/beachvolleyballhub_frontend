import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  api,
  ApiValidationError,
  type Discipline,
  type Drill,
  type Group as GroupRecord,
  type Location,
  type Court,
  type Organisation,
  type Player,
  type Skill,
  type TrainingSession,
  type TrainingSessionInput,
  type TrainingSessionStatus,
  type TrainingSessionVisibility,
  type TrainingTemplate,
  type VideoReference,
} from "../api";
import { useAuth } from "../auth/AuthContext";
import type { DrillDefinition } from "../components/drill/definition";
import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import LocationForm from "../components/locations/LocationForm";
import TrainingDrillList from "../components/training/TrainingDrillList";
import TrainingFocusList from "../components/training/TrainingFocusList";
import TrainingTemplateSelector from "../components/training/TrainingTemplateSelector";
import OrganisationSelector from "../components/training/OrganisationSelector";
import DrillSelector, {
  type DrillDraft,
} from "../components/training/DrillSelector";
import ParticipantSelector from "../components/training/ParticipantSelector";
import {
  participantDraftsFromSession,
  participantFromGroupMember,
  includesPlayer,
  includesPerson,
  type ParticipantDraft,
} from "../components/training/participantDraft";
import SkillFocusSelector from "../components/training/SkillFocusSelector";
import TrainingFormActions from "../components/training/TrainingFormActions";
import {
  createCustomFocus,
  createSkillFocus,
  type FocusDraft,
} from "../components/training/focusDraft";
import VideoList from "../components/video/VideoList";
import {
  canManageTrainings,
  DEFAULT_TRAINING_DURATION_MINUTES,
  durationChoices,
  TRAINING_DURATION_OPTIONS,
  TRAINING_STATUSES,
  TRAINING_VISIBILITIES,
  trainingDurationLabel,
} from "../utils/training";

function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromLocalInput(value: string): string {
  return new Date(value).toISOString();
}

/** Turns a local "YYYY-MM-DDTHH:mm" start plus a length into the session end. */
function addMinutes(localValue: string, minutes: number): string {
  return new Date(
    new Date(localValue).getTime() + minutes * 60_000,
  ).toISOString();
}

const emptyPreviewRow = (index: number) => ({ id: index });

export default function TrainingFormPage() {
  const { id } = useParams<{ id: string }>();
  const isNew = id === undefined;
  const invalidId = !isNew && (id === "new" || Number.isNaN(Number(id)));
  const sessionId = isNew || invalidId ? null : Number(id);
  const navigate = useNavigate();
  const { user } = useAuth();
  const canManage = canManageTrainings(user);

  const [disciplines, setDisciplines] = useState<Discipline[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [drills, setDrills] = useState<Drill[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [groups, setGroups] = useState<GroupRecord[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null);
  const [loadingGroup, setLoadingGroup] = useState(false);
  const [referenceError, setReferenceError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [durationMinutes, setDurationMinutes] = useState<number>(
    DEFAULT_TRAINING_DURATION_MINUTES,
  );
  const [location, setLocation] = useState("");
  const [locations, setLocations] = useState<Location[]>([]);
  const [locationId, setLocationId] = useState<number | null>(null);
  const [courts, setCourts] = useState<Court[]>([]);
  const [courtId, setCourtId] = useState<number | null>(null);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [status, setStatus] = useState<TrainingSessionStatus>("draft");
  const [visibility, setVisibility] =
    useState<TrainingSessionVisibility>("shared");
  const [focuses, setFocuses] = useState<FocusDraft[]>([]);
  const [selectedDrills, setSelectedDrills] = useState<DrillDraft[]>([]);
  const [participants, setParticipants] = useState<ParticipantDraft[]>([]);
  const [organisations, setOrganisations] = useState<Organisation[]>([]);
  const [organisationId, setOrganisationId] = useState<number | null>(null);
  const [templates, setTemplates] = useState<TrainingTemplate[]>([]);
  const [templateId, setTemplateId] = useState<number | null>(null);
  const [originalFocusIds, setOriginalFocusIds] = useState<number[]>([]);
  const [originalDrillIds, setOriginalDrillIds] = useState<number[]>([]);
  const [originalParticipantIds, setOriginalParticipantIds] = useState<
    number[]
  >([]);
  /** Videos attached to the edited session (edit mode only). */
  const [sessionVideos, setSessionVideos] = useState<VideoReference[]>([]);
  // The drills index endpoint strips `definition` (it is a large JSONB column
  // the catalogue lists never need), so drills picked in the selector arrive
  // without their visualisation. Fetching the full drill per selected id
  // restores it for the preview; on edit the session payload already carries
  // the definitions, so only newly added drills are fetched.
  const [fetchedDefinitions, setFetchedDefinitions] = useState<
    Record<number, DrillDefinition | null>
  >({});
  const definitionsInFlightRef = useRef<Set<number>>(new Set());

  // Fields the coach owns: the ones they edited in this session, and — when
  // editing — the ones the saved session already had. A suggestion writes only
  // to the fields it does not own, so it can replace its own earlier
  // suggestion but never the coach's work.
  const touchedLocationFields = useRef<Set<string>>(new Set());
  const markLocationTouched = (field: string) => {
    touchedLocationFields.current.add(field);
  };

  /**
   * Suggest a venue for the session.
   *
   * The location is a suggestion, not a decision: a coach who has already
   * typed a meeting point keeps it. So each field is filled only while the
   * coach does not own it.
   */
  const applyDefaultLocation = (location: Location | null | undefined) => {
    if (!location) return;
    if (!touchedLocationFields.current.has("location")) {
      setLocation(location.name);
    }
    if (!touchedLocationFields.current.has("locationId")) {
      setLocationId(location.id);
    }
    // The venue dropdown lists the first page of the catalogue, so the group's
    // default may not be among the options — without it the select would show
    // a selection it cannot render.
    setLocations((rows) =>
      rows.some((row) => row.id === location.id) ? rows : [location, ...rows],
    );
    setCourtId(null);
    void api
      .locationCourts(location.id)
      .then(setCourts)
      .catch(() => setCourts([]));
  };

  const [loadingSession, setLoadingSession] = useState(!isNew);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    // The picker filters locally while a coach types, so it asks for a page
    // large enough to hold the roster (the API caps per_page at 100).
    Promise.all([
      api.disciplines(),
      api.skills(),
      api.drills(),
      api.players({ include_private: true, per_page: 100 }),
      // A group is optional and only seeds the roster, so a failure here must
      // not stop the form from opening: it falls back to no group.
      api.groups({ include_private: true, joinable: true }).catch(() => null),
      // Fetch active organisations where the user has a scheduling seat.
      // `api.organisations` uses positional arguments: status, type, tree,
      // mine, and roles. Passing an options object here silently treated it as
      // the status argument and left `mine` disabled.
      api
        .organisations(
          "active",
          undefined,
          false,
          true,
          "owner,administrator,coach",
        )
        .catch(() => ({
          data: [],
          meta: { page: 1, per_page: 0, total: 0, total_pages: 0 },
        })),
    ])
      .then(
        ([
          cats,
          sks,
          drs,
          pageOfPlayers,
          groupsRes,
          orgsRes,
        ]) => {
          if (cancelled) return;
          setDisciplines(cats);
          setSkills(sks);
          setDrills(drs);
          setPlayers(pageOfPlayers.data);
          setGroups(groupsRes?.data || []);
          setOrganisations(orgsRes.data || []);
        },
      )
      .catch((err: unknown) => {
        if (cancelled) return;
        console.error(err);
        setReferenceError(
          err instanceof Error ? err.message : "Failed to load catalogue.",
        );
      });
    return () => {
      cancelled = true;
    };
  }, []);

  /** Load a group and append its members to the participant roster. */
  const handleGroupSelect = async (groupId: number | null) => {
    if (!groupId) {
      setSelectedGroupId(null);
      return;
    }
    setLoadingGroup(true);
    try {
      const response = await api.group(groupId);
      const groupDetail = response?.group;

      // A group's effective default location is the group's own venue, or the
      // parent organisation's. Picking a squad suggests where they train —
      // but only into fields the coach has not already filled in.
      applyDefaultLocation(groupDetail?.effective_default_location);

      if (!groupDetail?.members) return;

      // Filter to active members only
      const activeMembers = groupDetail.members.filter(
        (m: { status: string }) => m.status === "active",
      );

      // Convert each member to a ParticipantDraft, skipping duplicates.
      // Person-keyed rows predate the memberable schema and carry no account or
      // profile — they fall back to an inline person keyed on `person_id`.
      const newParticipants = activeMembers
        .filter((member) => {
          if (member.player_profile_id) {
            return !includesPlayer(participants, member.player_profile_id);
          }
          if (member.person_id == null) return true;
          return !includesPerson(participants, member.person_id);
        })
        .map((member) =>
          participantFromGroupMember(
            {
              person_id: member.person_id ?? member.id,
              player_profile_id: member.player_profile_id,
              name: member.name,
              self_reported_level: member.self_reported_level,
              preferred_position: member.preferred_position,
              email: member.email,
              role: member.role,
            },
            "invited",
          ),
        );

      if (newParticipants.length > 0) {
        setParticipants((prev) => [...prev, ...newParticipants]);
      }
    } catch (err) {
      console.error("Failed to load group:", err);
      // Silently fail - group loading is optional
    } finally {
      setLoadingGroup(false);
      // Clear the selector after use (it's a one-time selection aid)
      setSelectedGroupId(null);
    }
  };

  useEffect(() => {
    if (isNew || invalidId || sessionId == null) return;
    let cancelled = false;
    api
      .trainingSession(sessionId)
      .then((session: TrainingSession) => {
        if (cancelled) return;
        setTitle(session.title);
        setDescription(session.description ?? "");
        const startLocal = toLocalInput(session.starts_at);
        setDate(startLocal.slice(0, 10));
        setStartTime(startLocal.slice(11, 16));
        // The form edits the session length, not its end time. Deriving it keeps
        // a session that is not one of the presets (e.g. 1:45h) intact.
        const loadedMinutes = Math.round(
          (new Date(session.ends_at).getTime() -
            new Date(session.starts_at).getTime()) /
            60_000,
        );
        setDurationMinutes(
          Number.isFinite(loadedMinutes) && loadedMinutes > 0
            ? loadedMinutes
            : DEFAULT_TRAINING_DURATION_MINUTES,
        );
        setLocation(session.location ?? "");
        setLocationId(session.location_id ?? null);
        // The saved session's venue is the coach's own: no later suggestion
        // may replace it.
        if (session.location) markLocationTouched("location");
        if (session.location_id) markLocationTouched("locationId");
        if (session.canonical_location) {
          setLocations((current) =>
            current.some((row) => row.id === session.canonical_location?.id)
              ? current
              : [session.canonical_location as Location, ...current],
          );
        }
        setCourtId(session.court_id ?? null);
        if (session.location_id) {
          void api
            .locationCourts(session.location_id)
            .then(setCourts)
            .catch(() => setCourts([]));
        }
        setStatus(session.status);
        setVisibility(session.visibility ?? "shared");
        const orderedFocuses = [...(session.training_focuses ?? [])].sort(
          (a, b) => a.position - b.position,
        );
        setFocuses(
          orderedFocuses.map((focus) =>
            focus.skill_id
              ? createSkillFocus(
                  focus.skill_id,
                  focus.description ?? "",
                  focus.id,
                )
              : createCustomFocus(
                  focus.custom_focus ?? "",
                  focus.description ?? "",
                  focus.id,
                ),
          ),
        );
        setOriginalFocusIds(orderedFocuses.map((focus) => focus.id));
        const orderedDrills = [...(session.training_session_drills ?? [])].sort(
          (a, b) => a.position - b.position,
        );
        setSelectedDrills(
          orderedDrills
            .filter((row) => row.drill)
            .map((row) => ({
              key: `drill-${row.id}`,
              id: row.id,
              drill_id: row.drill_id,
              drill: row.drill!,
              duration_minutes: row.duration_minutes,
              notes: row.notes ?? "",
            })),
        );
        setOriginalDrillIds(orderedDrills.map((row) => row.id));
        const storedParticipants = participantDraftsFromSession(
          session.training_session_participants,
        );
        setParticipants(storedParticipants);
        setOriginalParticipantIds(
          storedParticipants
            .map((row) => row.id)
            .filter((rowId): rowId is number => rowId != null),
        );
        setSessionVideos(session.video_references ?? []);
        setLoadingSession(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        console.error(err);
        setLoadError(
          err instanceof Error ? err.message : "Failed to load training.",
        );
        setLoadingSession(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isNew, invalidId, sessionId]);

  useEffect(() => {
    let cancelled = false;

    setTemplateId(null);

    if (organisationId === null) {
      setTemplates([]);
      return () => {
        cancelled = true;
      };
    }

    api
      .trainingTemplates({
        organisation_id: organisationId,
        per_page: 100,
      })
      .then((response) => {
        if (!cancelled) setTemplates(response.data || []);
      })
      .catch(() => {
        if (!cancelled) setTemplates([]);
      });

    return () => {
      cancelled = true;
    };
  }, [organisationId]);

  useEffect(() => {
    let active = true;

    if (organisationId === null) {
      setLocations([]);
      setLocationId(null);
      setLocation("");
      setCourts([]);
      setCourtId(null);
      return () => {
        active = false;
      };
    }

    api
      .organisationLocations(organisationId)
      .then((response) => {
        if (!active) return;

        const nextLocations = response.locations ?? [];
        const currentLocation = nextLocations.find(
          (item) => item.id === locationId,
        );
        const defaultLocation = nextLocations.find((item) => item.default);
        const selectedLocation = currentLocation ?? defaultLocation ?? null;

        setLocations(nextLocations);
        setLocationId(selectedLocation?.id ?? null);
        setCourtId(null);

        if (selectedLocation) {
          if (!touchedLocationFields.current.has("location")) {
            setLocation(selectedLocation.name);
          }
          void api
            .locationCourts(selectedLocation.id)
            .then((nextCourts) => {
              if (active) setCourts(nextCourts);
            })
            .catch(() => {
              if (active) setCourts([]);
            });
        } else {
          setLocation("");
          setCourts([]);
        }
      })
      .catch(() => {
        if (!active) return;
        setLocations([]);
        setLocationId(null);
        setLocation("");
        setCourts([]);
        setCourtId(null);
      });

    return () => {
      active = false;
    };
  }, [organisationId]);

  // A drill whose `definition` key is absent (the drills index strips it) gets
  // its full record fetched once, so the preview can render the visualisation.
  // `{}`/null from the API means the drill genuinely has none — no retry.
  useEffect(() => {
    selectedDrills.forEach((row) => {
      const drill = row.drill;
      if (
        drill.definition !== undefined ||
        drill.id in fetchedDefinitions ||
        definitionsInFlightRef.current.has(drill.id)
      ) {
        return;
      }
      definitionsInFlightRef.current.add(drill.id);
      api
        .drill(drill.slug)
        .then((full) =>
          setFetchedDefinitions((prev) => ({
            ...prev,
            [drill.id]: full.definition ?? null,
          })),
        )
        .catch((err: unknown) => {
          console.error(err);
          setFetchedDefinitions((prev) => ({ ...prev, [drill.id]: null }));
        })
        .finally(() => definitionsInFlightRef.current.delete(drill.id));
    });
  }, [selectedDrills, fetchedDefinitions]);

  const focusSkillIds = useMemo(
    () =>
      focuses
        .map((focus) => focus.skill_id)
        .filter((skillId): skillId is number => skillId != null),
    [focuses],
  );

  const focusSkillNames = useMemo(() => {
    const byId = new Map(skills.map((skill) => [skill.id, skill.title]));
    return focusSkillIds.map((skillId) => byId.get(skillId) ?? "Unknown skill");
  }, [focusSkillIds, skills]);

  // Presets plus the loaded value, so saving never rewrites a custom length.
  const durationOptions = useMemo(
    () =>
      durationChoices(
        TRAINING_DURATION_OPTIONS.map((option) => option.value),
        durationMinutes,
      ),
    [durationMinutes],
  );

  const previewSession: TrainingSession = useMemo(
    () => ({
      id: sessionId ?? 0,
      title: title.trim() || "Untitled training",
      description: description.trim() || null,
      starts_at:
        date && startTime
          ? fromLocalInput(`${date}T${startTime}`)
          : new Date().toISOString(),
      ends_at:
        date && startTime
          ? addMinutes(`${date}T${startTime}`, durationMinutes)
          : new Date().toISOString(),
      location: location.trim() || null,
      location_id: locationId,
      court_id: courtId,
      status,
      visibility,
      created_by_id: null,
      training_focuses: focuses.map((focus, index) => ({
        ...emptyPreviewRow(index),
        skill_id: focus.skill_id ?? null,
        custom_focus: focus.skill_id ? null : (focus.custom_focus ?? null),
        description: focus.description?.trim()
          ? focus.description.trim()
          : null,
        position: index + 1,
        label: focus.skill_id
          ? (skills.find((skill) => skill.id === focus.skill_id)?.title ??
            "Skill focus")
          : (focus.custom_focus ?? "Custom focus"),
        skill: (() => {
          if (!focus.skill_id) return null;
          const skill = skills.find((s) => s.id === focus.skill_id);
          if (!skill) return null;
          return {
            id: skill.id,
            title: skill.title,
            slug: skill.slug,
            description: skill.description,
            discipline: disciplines.find(
              (discipline) => discipline.id === skill.discipline_id,
            ),
          };
        })(),
      })),
      training_session_drills: selectedDrills.map((row, index) => ({
        ...emptyPreviewRow(index),
        drill_id: row.drill_id ?? row.drill.id,
        position: index + 1,
        duration_minutes: row.duration_minutes ?? null,
        notes: row.notes?.trim() ? row.notes.trim() : null,
        drill:
          row.drill.definition !== undefined
            ? row.drill
            : {
                ...row.drill,
                definition: fetchedDefinitions[row.drill.id] ?? null,
              },
      })),
    }),
    [
      sessionId,
      title,
      description,
      date,
      startTime,
      durationMinutes,
      location,
      status,
      visibility,
      focuses,
      selectedDrills,
      skills,
      disciplines,
      fetchedDefinitions,
    ],
  );

  if (!canManage) {
    return (
      <div className="page">
        <PageHeader title={isNew ? "New Training" : "Edit Training"} />
        <EmptyState
          title="Not authorized"
          description="Only coaches, curators and admins can manage training sessions."
        />
      </div>
    );
  }

  if (invalidId) {
    return (
      <div className="page">
        <PageHeader title="Edit Training" />
        <EmptyState title="Training session not found" />
      </div>
    );
  }

  if (loadingSession) return <div className="loading">Loading...</div>;
  if (loadError)
    return (
      <EmptyState title="Training session not found" description={loadError} />
    );

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrors([]);
    if (!title.trim()) {
      setErrors(["Title is required."]);
      return;
    }
    if (!date || !startTime) {
      setErrors(["Date and start time are required."]);
      return;
    }
    if (!organisationId) {
      setErrors([
        "An organisation is required. Please select an organisation.",
      ]);
      return;
    }
    const startsAt = fromLocalInput(`${date}T${startTime}`);
    const endsAt = addMinutes(`${date}T${startTime}`, durationMinutes);
    const removedFocusIds = originalFocusIds.filter(
      (id) => !focuses.some((focus) => focus.id === id),
    );
    const removedDrillIds = originalDrillIds.filter(
      (id) => !selectedDrills.some((row) => row.id === id),
    );
    const removedParticipantIds = originalParticipantIds.filter(
      (id) => !participants.some((row) => row.id === id),
    );
    const payload: TrainingSessionInput = {
      title: title.trim(),
      description: description.trim() || null,
      starts_at: startsAt,
      ends_at: endsAt,
      location: location.trim() || null,
      location_id: locationId,
      court_id: courtId,
      organisation_id: organisationId,
      training_template_id: templateId,
      status,
      visibility,
      training_focuses_attributes: [
        ...focuses.map((focus, index) => ({
          id: focus.id,
          skill_id: focus.skill_id ?? null,
          custom_focus: focus.skill_id
            ? null
            : focus.custom_focus?.trim() || null,
          description: focus.description?.trim()
            ? focus.description.trim()
            : null,
          position: index + 1,
        })),
        ...removedFocusIds.map((id) => ({ id, _destroy: true })),
      ],
      training_session_drills_attributes: [
        ...selectedDrills.map((row, index) => ({
          id: row.id,
          drill_id: row.drill_id ?? row.drill.id,
          position: index + 1,
          duration_minutes: row.duration_minutes ?? null,
          notes: row.notes?.trim() ? row.notes.trim() : null,
        })),
        ...removedDrillIds.map((id) => ({ id, _destroy: true })),
      ],
      training_session_participants_attributes: [
        ...participants.map((row) => ({
          id: row.id,
          // Either an existing player profile, or the inline person that the
          // server turns into Person + PlayerProfile (no Account).
          player_profile_id: row.player_profile_id,
          person: row.player_profile_id ? undefined : row.person,
          status: row.status,
          notes: row.notes?.trim() ? row.notes.trim() : null,
        })),
        ...removedParticipantIds.map((id) => ({ id, _destroy: true })),
      ],
    };
    setSaving(true);
    try {
      const saved = isNew
        ? await api.createTrainingSession(payload)
        : await api.updateTrainingSession(sessionId!, payload);
      navigate(`/training/${saved.id}`);
    } catch (err: unknown) {
      if (err instanceof ApiValidationError) {
        setErrors(err.errors);
      } else {
        setErrors([
          err instanceof Error ? err.message : "Failed to save training.",
        ]);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page">
      <PageHeader
        title={isNew ? "New Training" : "Edit Training"}
        description="Define the session, its focuses and its drills. The preview below updates as you type."
      />
      {referenceError && <div className="admin-error">{referenceError}</div>}
      <form className="admin-form" onSubmit={handleSubmit}>
        <div className="training-editor-section">
          <h3>Basic Information</h3>
          <label>
            Title
            <input
              type="text"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="e.g. Serve Reception Training"
            />
          </label>
          <label>
            Description
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={3}
            />
          </label>
          <div className="training-datetime-row">
            <label>
              Date
              <input
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </label>
            <label>
              Start time
              <input
                type="time"
                value={startTime}
                onChange={(event) => setStartTime(event.target.value)}
              />
            </label>
            <label>
              Duration
              <select
                value={durationMinutes}
                onChange={(event) =>
                  setDurationMinutes(Number(event.target.value))
                }
              >
                {durationOptions.map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {trainingDurationLabel(minutes)}
                  </option>
                ))}
              </select>
            </label>
          </div>

        </div>

        <fieldset className="training-selection-group">
          <legend>Training setup</legend>

          <OrganisationSelector
            organisations={organisations}
            selectedId={organisationId}
            onChange={(id) => {
              setOrganisationId(id);
              setLocations([]);
              setLocationId(null);
              setLocation("");
              setCourts([]);
              setCourtId(null);
            }}
            required
            helperText={
              "Select the organisation this training session is run on behalf of. You must have a coach, administrator or owner seat in the organisation."
            }
            noOrganisationsText={
              "You don't have a coach/admin/owner seat in any organisation. Contact an administrator to be added to one."
            }
          />

          <TrainingTemplateSelector
            templates={templates}
            selectedId={templateId}
            onChange={(id) => setTemplateId(id)}
            helperText={
              "Start from a saved template to pre-fill focuses, drills and settings. You can still modify everything after loading."
            }
            noTemplatesText={
              "No templates available. Create one from the Training Templates page."
            }
          />

          <label>
            Verified venue
            <select
              value={locationId ?? ""}
              onChange={(event) => {
                const nextId = event.target.value
                  ? Number(event.target.value)
                  : null;
                setLocationId(nextId);
                setCourtId(null);
                // A venue the coach picked is theirs; no suggestion may replace it.
                markLocationTouched("locationId");
                const selected = locations.find((row) => row.id === nextId);
                if (selected) {
                  setLocation(selected.name);
                  markLocationTouched("location");
                }
                if (nextId) {
                  void api
                    .locationCourts(nextId)
                    .then(setCourts)
                    .catch(() => setCourts([]));
                } else {
                  setCourts([]);
                }
              }}
            >
              <option value="">No canonical location</option>
              {locations.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </select>
          </label>
        </fieldset>

        <div className="training-editor-section">
          <h3>Location details</h3>
          <LocationForm
            mode="create"
            idPrefix="training-proposal"
            onCreated={(createdLocation) => {
              setLocations((current) => [
                createdLocation,
                ...current.filter((row) => row.id !== createdLocation.id),
              ]);
              // A venue the coach proposed is theirs; no suggestion may replace it.
              markLocationTouched("locationId");
              markLocationTouched("location");
              setLocationId(createdLocation.id);
              setLocation(createdLocation.name);
              setCourtId(null);
              setCourts([]);
              setLocationNotice(
                createdLocation.geocoding_status === "pending"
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
            <label>
              Court
              <select
                value={courtId ?? ""}
                onChange={(event) =>
                  setCourtId(
                    event.target.value ? Number(event.target.value) : null,
                  )
                }
              >
                <option value="">No specific court</option>
                {courts.map((court) => (
                  <option key={court.id} value={court.id}>
                    {court.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Location
            <input
              type="text"
              value={location}
              onChange={(event) => {
                markLocationTouched("location");
                setLocation(event.target.value);
              }}
              placeholder="e.g. north entrance"
            />
          </label>
          <label>
            Status
            <select
              value={status}
              onChange={(event) =>
                setStatus(event.target.value as TrainingSessionStatus)
              }
            >
              {TRAINING_STATUSES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <div className="training-visibility-field">
            <label>
              Visibility
              <select
                value={visibility}
                onChange={(event) =>
                  setVisibility(event.target.value as TrainingSessionVisibility)
                }
              >
                {TRAINING_VISIBILITIES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <span className="related-item-meta">
              {
                TRAINING_VISIBILITIES.find(
                  (option) => option.value === visibility,
                )?.hint
              }
            </span>
          </div>
        </div>

        {errors.length > 0 && (
          <div className="admin-error">
            <ul>
              {errors.map((message, index) => (
                <li key={index}>{message}</li>
              ))}
            </ul>
          </div>
        )}

        <TrainingFormActions
          saving={saving}
          isNew={isNew}
          onCancel={() =>
            navigate(isNew ? "/training" : `/training/${sessionId}`)
          }
        />

        <SkillFocusSelector
          disciplines={disciplines}
          skills={skills}
          focuses={focuses}
          onChange={setFocuses}
        />

        <DrillSelector
          skills={skills}
          drills={drills}
          focusSkillIds={focusSkillIds}
          focusSkillNames={focusSkillNames}
          selected={selectedDrills}
          onChange={setSelectedDrills}
        />

        {/* Group selector to seed roster from a group */}
        <div
          className="training-editor-section"
          role="group"
          aria-label="Group roster"
        >
          <h3>Players</h3>
          <p className="related-item-meta">
            Seed the roster from a group, then add or remove players as needed.
          </p>
          {groups.length > 0 && (
            <div className="admin-field">
              <label htmlFor="training-group-seed">Group (optional)</label>
              <select
                id="training-group-seed"
                value={selectedGroupId ?? 0}
                onChange={(e) =>
                  handleGroupSelect(Number(e.target.value) || null)
                }
                disabled={loadingGroup}
              >
                <option value={0}>Select a group to add its members…</option>
                {groups.map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.name} ({group.player_count ?? 0} members)
                  </option>
                ))}
              </select>
              {loadingGroup && (
                <span className="field-hint" style={{ color: "var(--muted)" }}>
                  Loading group members…
                </span>
              )}
              <p className="field-hint">
                Picking a group adds its active members to the roster.
                Membership is not attendance — you can still remove anyone who
                did not show up.
              </p>
            </div>
          )}
        </div>

        <ParticipantSelector
          players={players}
          selected={participants}
          onChange={setParticipants}
        />

        {errors.length > 0 && (
          <div className="admin-error">
            <ul>
              {errors.map((message, index) => (
                <li key={index}>{message}</li>
              ))}
            </ul>
          </div>
        )}

        <TrainingFormActions
          saving={saving}
          isNew={isNew}
          onCancel={() =>
            navigate(isNew ? "/training" : `/training/${sessionId}`)
          }
        />
      </form>

      {isNew || sessionId == null ? (
        <p className="video-form-note">
          Save the training first — videos can then be added here or from the
          training's page.
        </p>
      ) : (
        <section className="detail-section">
          <h2>Videos</h2>
          <VideoList
            references={sessionVideos}
            target="training_sessions"
            targetId={sessionId}
            canManage={canManage}
            onChanged={() => {
              if (sessionId == null) return;
              api
                .trainingSession(sessionId)
                .then((loaded) =>
                  setSessionVideos(loaded.video_references ?? []),
                )
                .catch(console.error);
            }}
          />
        </section>
      )}

      <section className="detail-section">
        <h2>Preview</h2>
        <TrainingFocusList focuses={previewSession.training_focuses} />
        <TrainingDrillList drills={previewSession.training_session_drills} />
      </section>
    </div>
  );
}
