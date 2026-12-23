import { useEffect, useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { BadgeCheck, Fingerprint, Link2 } from "lucide-react";
import {
  api,
  type Account,
  type ClaimInvitation,
  type Location,
  type PlayerClaim,
  type PlayerProfileCandidate,
  type PaginationMeta,
} from "../api";
import { useAuth } from "../auth/AuthContext";
import {
  PLAYER_POSITIONS,
  PLAYER_FUNCTIONS,
  SELF_REPORTED_LEVELS,
} from "../constants/player";
import EmptyState from "../components/EmptyState";
import LibraryHero from "../components/LibraryHero";
import MembershipSections from "../components/MembershipSections";
import ProfileManagementDashboard from "../components/identity/ProfileManagementDashboard";
import LocationsSection from "../components/identity/LocationsSection";
import PublicProfileSection from "../components/profile/PublicProfileSection";
import {
  clearClaimInvitationPath,
  rememberClaimInvitationPath,
} from "../auth/invitationReturnPath";

/** Self-service identity context and the claim workflows supported by the API. */
export default function IdentityPage() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [candidates, setCandidates] = useState<PlayerProfileCandidate[]>([]);
  const [candidateMeta, setCandidateMeta] = useState<PaginationMeta | null>(
    null,
  );
  const [candidateLoading, setCandidateLoading] = useState(false);
  const [candidateError, setCandidateError] = useState<string | null>(null);
  const [candidateQuery, setCandidateQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [organisationId, setOrganisationId] = useState("");
  const [candidatePage, setCandidatePage] = useState(1);
  const [confirmClaims, setConfirmClaims] = useState(false);
  const [receivedInvitations, setReceivedInvitations] = useState<
    ClaimInvitation[]
  >([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [profileType, setProfileType] = useState<
    "PlayerProfile" | "CoachProfile"
  >("PlayerProfile");
  const [claims, setClaims] = useState<PlayerClaim[]>([]);
  const [loadedUserId, setLoadedUserId] = useState<number | null>(null);
  const loading = Boolean(user) && loadedUserId !== user?.id;
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [proposedLocations, setProposedLocations] = useState<Location[]>([]);
  const [createdLocations, setCreatedLocations] = useState<Location[]>([]);
  const [createdLocationsLoading, setCreatedLocationsLoading] = useState(false);
  const [createdLocationsError, setCreatedLocationsError] = useState<
    string | null
  >(null);
  const [locationBusy, setLocationBusy] = useState<number | null>(null);
  const [placeToPlayFlags, setPlaceToPlayFlags] = useState<Record<number, boolean>>(
    {},
  );
  const [busy, setBusy] = useState(false);
  const [showCreatePlayerModal, setShowCreatePlayerModal] = useState(false);
  const [createPlayerLoading, setCreatePlayerLoading] = useState(false);
  const [createPlayerError, setCreatePlayerError] = useState<string | null>(
    null,
  );
  const [showCreateCoachModal, setShowCreateCoachModal] = useState(false);
  const [createCoachLoading, setCreateCoachLoading] = useState(false);
  const [createCoachError, setCreateCoachError] = useState<string | null>(null);
  const [token, setToken] = useState(() => {
    const fragmentToken = new URLSearchParams(
      location.hash.replace(/^#/, ""),
    ).get("claim_token");
    return fragmentToken ?? searchParams.get("claim_token") ?? "";
  });

  // Handle returnTo for login continuation (e.g., from assessment session share page)
  const returnTo = searchParams.get("returnTo");

  const [account, setAccount] = useState<Account | null>(null);

  const canManageProfiles = Boolean(
    user?.roles.some(
      (role) => role === "admin" || role === "coach" || role === "curator",
    ),
  );
  const canOverseeLocations = Boolean(
    user?.roles.some((role) => role === "admin" || role === "curator"),
  );
  const userId = user?.id;
  const accountId = user?.account_id;
  // When a signed-in user creates a profile on /identity, the email is already
  // known from the account, so the email field can be omitted from the form.
  const accountEmail = account?.email ?? user?.email_address ?? null;
  // Self-service profile creation: a user can only create a profile matching
  // their own role (a player creates a player profile, a coach creates a
  // coach profile). Staff roles use ProfileManagementDashboard instead.
  const canSelfCreatePlayer = user?.roles.includes("player") ?? false;
  const canSelfCreateCoach = user?.roles.includes("coach") ?? false;
  const invitationReturnPath = `${location.pathname}${location.search}${location.hash}`;

  const profileIdentity = (
    type: string | null | undefined,
    id: number | null | undefined,
    name?: string | null,
  ) => {
    const profileType =
      type === "CoachProfile" ? "Coach profile" : "Player profile";
    return `${name || profileType} #${id ?? "—"}`;
  };

  const profileHref = (
    type: string | null | undefined,
    id: number | null | undefined,
  ) => {
    if (!id) return null;
    if (type === "PlayerProfile") return `/players/${id}`;
    if (type === "CoachProfile") return `/coaches/${id}`;
    return null;
  };

  useEffect(() => {
    if (token) rememberClaimInvitationPath(invitationReturnPath);
  }, [token, invitationReturnPath]);

  const reloadClaims = async () => {
    const mine = await api.playerClaims();
    setClaims(
      mine.filter((claim) => claim.claimant_account_id === user?.account_id),
    );
    setReceivedInvitations(await api.receivedClaimInvitations());
  };

  const handleCreatePlayerSubmit = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    setCreatePlayerError(null);
    setCreatePlayerLoading(true);

    const formData = new FormData(event.currentTarget);
    const displayName = formData.get("display_name")?.toString().trim() ?? "";
    // The email field is hidden for signed-in users; fall back to the account
    // email so the profile is linked to the correct account.
    const email =
      (formData.get("email")?.toString().trim() ?? "") || accountEmail || null;
    const preferredPosition =
      formData.get("preferred_position")?.toString() ?? "";
    const preferredFunction =
      formData.get("preferred_function")?.toString() ?? "";
    const selfReportedLevel =
      formData.get("self_reported_level")?.toString() ?? "";

    if (!displayName) {
      setCreatePlayerError("Display name is required");
      setCreatePlayerLoading(false);
      return;
    }

    try {
      await api.createPlayer({
        player_profile: {
          display_name: displayName,
          email: email || null,
          preferred_position: preferredPosition || null,
          preferred_function: preferredFunction || null,
          self_reported_level: selfReportedLevel || null,
          link_to_account: true,
        },
      });
      setNotice("Player profile created successfully!");
      setShowCreatePlayerModal(false);
      // Reload the page to reflect the new profile
      window.location.reload();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to create player profile";
      setCreatePlayerError(message);
    } finally {
      setCreatePlayerLoading(false);
    }
  };

  const handleCloseCreatePlayerModal = () => {
    setShowCreatePlayerModal(false);
    setCreatePlayerError(null);
  };

  const handleCreateCoachSubmit = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    setCreateCoachError(null);
    setCreateCoachLoading(true);

    const formData = new FormData(event.currentTarget);
    const displayName = formData.get("display_name")?.toString().trim() ?? "";
    // The email field is hidden for signed-in users; fall back to the account
    // email so the profile is linked to the correct account.
    const email =
      (formData.get("email")?.toString().trim() ?? "") || accountEmail || null;
    const coachingLevel = formData.get("coaching_level")?.toString() ?? "";
    const qualifications = formData.get("qualifications")?.toString() ?? "";

    if (!displayName) {
      setCreateCoachError("Display name is required");
      setCreateCoachLoading(false);
      return;
    }

    try {
      await api.createCoach({
        coach_profile: {
          display_name: displayName,
          email: email || null,
          coaching_level: coachingLevel || null,
          qualifications: qualifications || null,
          link_to_account: true,
        },
      });
      setNotice("Coach profile created successfully!");
      setShowCreateCoachModal(false);
      // Reload the page to reflect the new profile
      window.location.reload();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to create coach profile";
      setCreateCoachError(message);
    } finally {
      setCreateCoachLoading(false);
    }
  };

  const handleCloseCreateCoachModal = () => {
    setShowCreateCoachModal(false);
    setCreateCoachError(null);
  };

  const handleSetPlayerPrimary = async (profileId: number) => {
    try {
      await api.setPlayerPrimary(profileId);
      setNotice("Primary player profile updated!");
      // Reload to reflect the change
      window.location.reload();
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : "Failed to set primary player profile";
      setError(message);
    }
  };

  const handleSetCoachPrimary = async (profileId: number) => {
    try {
      await api.setCoachPrimary(profileId);
      setNotice("Primary coach profile updated!");
      // Reload to reflect the change
      window.location.reload();
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : "Failed to set primary coach profile";
      setError(message);
    }
  };

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    Promise.all([api.playerClaims(), api.receivedClaimInvitations()])
      .then(([userClaims, received]) => {
        if (cancelled) return;
        setClaims(
          userClaims.filter((claim) => claim.claimant_account_id === accountId),
        );
        setReceivedInvitations(received);
      })
      .catch((err: unknown) => {
        if (!cancelled)
          setError(
            err instanceof Error
              ? err.message
              : "Could not load identity information.",
          );
      })
      .finally(() => {
        if (!cancelled) setLoadedUserId(userId);
      });
    return () => {
      cancelled = true;
    };
  }, [userId, accountId, loadedUserId]);

  useEffect(() => {
    if (!accountId) return;
    let cancelled = false;
    api
      .accountDetail(accountId)
      .then((acc) => {
        if (!cancelled) setAccount(acc);
      })
      .catch(() => {
        if (!cancelled) setAccount(null);
      });
    return () => {
      cancelled = true;
    };
  }, [accountId, loadedUserId]);

  useEffect(() => {
    if (!canOverseeLocations) return;
    let cancelled = false;
    api
      .locations({ verification_status: "proposed" })
      .then((response) => {
        if (!cancelled) setProposedLocations(response.data);
      })
      .catch(() => {
        // silently fail - user may have revoked permission
      });
    return () => {
      cancelled = true;
    };
  }, [canOverseeLocations]);

  useEffect(() => {
    if (!accountId) return;
    let cancelled = false;
    const loadCreatedLocations = async () => {
      await Promise.resolve();
      if (cancelled) return [];
      setCreatedLocationsLoading(true);
      setCreatedLocationsError(null);
      const allLocations: Location[] = [];
      let page = 1;
      while (true) {
        const response = await api.locations({
          created_by_me: true,
          page,
          per_page: 100,
        });
        allLocations.push(...response.data);
        if (page >= response.meta.total_pages) break;
        page += 1;
      }
      return allLocations;
    };
    loadCreatedLocations()
      .then((locations) => {
        if (!cancelled) setCreatedLocations(locations);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setCreatedLocationsError(
            err instanceof Error
              ? err.message
              : "Could not load your locations.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setCreatedLocationsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [accountId]);

  const moderateLocation = async (
    location: Location,
    action: "verify" | "reject",
    isPlaceToPlay?: boolean,
  ) => {
    setLocationBusy(location.id);
    setError(null);
    try {
      const updated =
        action === "verify"
          ? await api.verifyLocation(location.id, isPlaceToPlay)
          : await api.rejectLocation(location.id);
      setProposedLocations((current) =>
        current.filter((row) => row.id !== location.id),
      );
      setCreatedLocations((current) =>
        current.map((row) => (row.id === updated.id ? updated : row)),
      );
      setNotice(
        `Location "${updated.name}" ${action === "verify" ? "verified" : "rejected"}.`,
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : `Could not ${action} location.`,
      );
    } finally {
      setLocationBusy(null);
    }
  };

  useEffect(() => {
    if (!accountId) return;
    let cancelled = false;
    const search = async () => {
      await Promise.resolve();
      if (cancelled) return;
      setCandidateLoading(true);
      setCandidateError(null);
      try {
        const result = await api.searchProfileCandidates({
          type: profileType,
          q: submittedQuery,
          organisationId: organisationId ? Number(organisationId) : undefined,
          page: candidatePage,
          perPage: 20,
        });
        if (!cancelled) {
          setCandidates(result.data);
          setCandidateMeta(result.meta);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setCandidates([]);
          setCandidateMeta(null);
          setCandidateError(
            err instanceof Error ? err.message : "Could not search profiles.",
          );
        }
      } finally {
        if (!cancelled) setCandidateLoading(false);
      }
    };
    void search();
    return () => {
      cancelled = true;
    };
  }, [accountId, profileType, submittedQuery, organisationId, candidatePage]);

  const redeem = async () => {
    if (!token.trim()) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await api.redeemClaimInvitation(token.trim());
      // An exact verified email links now; an open profile link becomes a
      // request for staff review.
      setNotice(
        result.outcome === "linked"
          ? "Your profile is now linked to your account."
          : result.message,
      );
      setToken("");
      clearClaimInvitationPath();
      const next = new URLSearchParams(searchParams);
      next.delete("claim_token");
      navigate(
        {
          pathname: location.pathname,
          search: next.toString() ? `?${next}` : "",
          hash: "",
        },
        { replace: true },
      );
      await reloadClaims();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Invitation could not be redeemed.",
      );
    } finally {
      setBusy(false);
    }
  };

  const submitClaims = async () => {
    if (!selected.length) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const results = await Promise.allSettled(
        selected.map((key) => {
          const [type, rawId] = key.split(":");
          return type === "CoachProfile"
            ? api.requestProfileClaim("CoachProfile", Number(rawId))
            : api.requestPlayerClaim(Number(rawId));
        }),
      );
      const requested = results.flatMap((result) =>
        result.status === "fulfilled" ? [result.value] : [],
      );
      if (requested.length) setClaims((old) => [...requested, ...old]);
      setSelected([]);
      setConfirmClaims(false);
      if (requested.length)
        setNotice(
          `${requested.length} claim request${requested.length === 1 ? "" : "s"} submitted. Matches are suggestions and still need review.`,
        );
      const rejected = results.find((result) => result.status === "rejected");
      if (rejected?.status === "rejected")
        setError(
          rejected.reason instanceof Error
            ? rejected.reason.message
            : "One or more claim requests could not be submitted.",
        );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Claim requests could not be submitted.",
      );
    } finally {
      setBusy(false);
    }
  };

  const invitationAction = async (
    invitation: ClaimInvitation,
    action: "accept" | "decline",
  ) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (action === "accept") {
        const result = await api.acceptReceivedClaimInvitation(invitation.id);
        setNotice(
          result.outcome === "linked"
            ? "Invitation accepted. The profile is now linked to your account."
            : result.message,
        );
      } else {
        await api.declineReceivedClaimInvitation(invitation.id);
        setNotice("Invitation declined.");
      }
      await reloadClaims();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : `Could not ${action} invitation.`,
      );
    } finally {
      setBusy(false);
    }
  };

  const actOnClaim = async (claim: PlayerClaim) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await api.cancelPlayerClaim(claim.id);
      await reloadClaims();
      setNotice(`Claim ${claim.id} cancelled.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not cancel claim.");
    } finally {
      setBusy(false);
    }
  };

  if (!user)
    return (
      <div className="page">
        <EmptyState
          title="Sign in to view your identity"
          description="Sign in or create an account to redeem this invitation. The invitation link will be restored after email verification."
        />
        <Link
          className="auth-submit"
          to="/login"
          state={{ from: returnTo || invitationReturnPath }}
        >
          Sign in
        </Link>
      </div>
    );
  if (loading) return <div className="loading">Loading identity…</div>;

  return (
    <div className="page identity-page">
      <LibraryHero
        eyebrow="Your account"
        title="Identity"
        description="Your account, profiles, memberships, and profile claim requests."
        highlights={[
          { icon: Fingerprint, label: "One person, many profiles" },
          { icon: BadgeCheck, label: "Claim your records" },
          { icon: Link2, label: "Link your accounts" },
        ]}
        highlightsLabel="Identity features"
        theme="library-hero--identity"
      />
      {error && (
        <div className="auth-flash auth-flash-error" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="auth-flash auth-flash-notice" role="status">
          {notice}
        </div>
      )}

      <div className="identity-grid">
        <section
          className="detail-section"
          aria-labelledby="account-context-heading"
        >
          <h2 id="account-context-heading">Account</h2>
          <dl className="identity-context">
            <dt>Name</dt>
            <dd>
              {account ? (
                <span>
                  <Link
                    className="identity-link"
                    to={`/accounts/${account.id}`}
                  >
                    {account.full_name ??
                      `${account.first_name} ${account.last_name}`}
                  </Link>
                </span>
              ) : user.account_id ? (
                `${user.name} (Account #${user.account_id})`
              ) : (
                "No linked account"
              )}
            </dd>

            <dt>Email</dt>
            <dd>{account?.email ?? user?.email_address ?? "Not provided"}</dd>

            <dt>Phone</dt>
            <dd>{account?.phone ?? "Not provided"}</dd>

            <dt>Address</dt>
            <dd>
              {account?.address?.street_address &&
                `${account.address.street_address}, `}
              {account?.address?.city && `${account.address.city}, `}
              {account?.address?.state && `${account.address.state} `}
              {account?.address?.postal_code &&
                `${account.address.postal_code}`}
              {account?.address?.country && `, ${account.address.country}`}
            </dd>

            <dt>Role</dt>
            <dd>
              {user?.roles?.map((role: string) => (
                <span key={role} className="tag tag--small">
                  {role}
                </span>
              )) || "Not specified"}
            </dd>
          </dl>
        </section>
        <section className="detail-section">
          <h2>Player profiles</h2>
          {user.player_profiles?.length ? (
            <ul className="identity-link-list">
              {user.player_profiles.map((profile) => {
                const isPrimary =
                  profile.is_primary === true ||
                  user.primary_player_profile_id === profile.id;
                return (
                  <li key={profile.id}>
                    <Link
                      className="identity-link"
                      to={`/players/${profile.id}`}
                    >
                      {profile.display_name || `Player profile #${profile.id}`}
                    </Link>{" "}
                    ·
                    {profile.status == "archived" ? (
                      <strong>{profile.status}</strong>
                    ) : (
                      <>{profile.status}</>
                    )}
                    {isPrimary && (
                      <span
                        className="tag tag--info"
                        style={{ marginLeft: "0.5rem" }}
                      >
                        Primary
                      </span>
                    )}
                    {profile.official_skill_level ? (
                      <>
                        <br /> Official:{" "}
                        <strong>{profile.official_skill_level}</strong>
                        {profile.official_skill_level_score != null && (
                          <>&nbsp;({profile.official_skill_level_score})</>
                        )}
                        {profile.official_skill_level_calculated_at && (
                          <>
                            &nbsp;(
                            {new Date(
                              profile.official_skill_level_calculated_at,
                            ).toLocaleDateString()}
                            )
                          </>
                        )}
                      </>
                    ) : profile.self_reported_level ? (
                      <>
                        {" "}
                        · Self-reported level:{" "}
                        <strong>{profile.self_reported_level}</strong>
                      </>
                    ) : (
                      ""
                    )}
                    {!isPrimary &&
                      (user.player_profiles?.length ?? 0) > 1 &&
                      profile.status !== "archived" && (
                        <button
                          className="admin-btn"
                          style={{
                            marginLeft: "0.5rem",
                            fontSize: "0.75rem",
                            padding: "0.125rem 0.5rem",
                          }}
                          type="button"
                          onClick={() => handleSetPlayerPrimary(profile.id)}
                        >
                          Set as primary
                        </button>
                      )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <>
              <p>No player profiles are linked to this account.</p>
              {canSelfCreatePlayer && (
                <button
                  className="auth-submit"
                  type="button"
                  onClick={() => setShowCreatePlayerModal(true)}
                >
                  Create Player Profile
                </button>
              )}
            </>
          )}
        </section>
        <section className="detail-section">
          <h2>Coach profiles</h2>
          {user.coach_profiles?.length ? (
            <ul className="identity-link-list">
              {user.coach_profiles.map((profile) => {
                const isPrimary =
                  profile.is_primary === true ||
                  user.primary_coach_profile_id === profile.id;
                return (
                  <li key={profile.id}>
                    <Link
                      className="identity-link"
                      to={`/coaches/${profile.id}`}
                    >
                      {/* user.coach_profiles is denormalised from GET /me (account's active coach profiles) */}
                      {profile.display_name || `Coach profile #${profile.id}`}
                    </Link>{" "}
                    · {profile.coaching_level || "Level not set"} ·{" "}
                    {profile.status}
                    {isPrimary && (
                      <span
                        className="tag tag--info"
                        style={{ marginLeft: "0.5rem" }}
                      >
                        Primary
                      </span>
                    )}
                    {!isPrimary &&
                      (user.coach_profiles?.length ?? 0) > 1 &&
                      profile.status !== "archived" && (
                        <button
                          className="admin-btn"
                          style={{
                            marginLeft: "0.5rem",
                            fontSize: "0.75rem",
                            padding: "0.125rem 0.5rem",
                          }}
                          type="button"
                          onClick={() => handleSetCoachPrimary(profile.id)}
                        >
                          Set as primary
                        </button>
                      )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <>
              <p>No coach profiles are linked to this account.</p>
              {canSelfCreateCoach && (
                <button
                  className="auth-submit"
                  type="button"
                  onClick={() => setShowCreateCoachModal(true)}
                >
                  Create Coach Profile
                </button>
              )}
            </>
          )}
        </section>
        <section className="detail-section assessment-section">
          <h2>Assessments</h2>
          {user.player_profiles?.some(
            (profile) => (profile.assessments?.length ?? 0) > 0,
          ) ? (
            <ul>
              {user.player_profiles.flatMap((profile) =>
                (profile.assessments ?? []).map((assessment) => {
                  profile.official_skill_level_source_type ===
                    "AssessmentSession" &&
                    profile.official_skill_level_source_id ===
                      assessment.assessment_session_id;
                  return (
                    <li
                      key={`${profile.id}-${assessment.id}`}
                      className="people-row"
                    >
                      <div className="people-identity">
                        <a
                          className="people-name"
                          href={`/players/${profile.id}`}
                          data-discover="true"
                        >
                          {profile.display_name ||
                            `Player profile #${profile.id}`}
                        </a>
                        <span className="people-contact">
                          <strong>Rubric:</strong>{" "}
                          {assessment.assessment_definition_name ||
                            `Assessment #${assessment.id}`}
                        </span>
                        <span className="people-meta">
                          <strong>Responsible coach:</strong>{" "}
                          {assessment.coach_name ||
                            assessment.coach_account_name ||
                            "Unknown coach"}{" "}
                          · <strong>Assessment session:</strong>{" "}
                          {assessment.assessment_session_id ? (
                            <a
                              href={`/assessment-sessions/${assessment.assessment_session_id}`}
                            >
                              Session
                            </a>
                          ) : null}{" "}
                          · <strong>Assessment date:</strong>{" "}
                          <time
                            dateTime={
                              assessment.assessment_session_scheduled_on ||
                              assessment.created_at
                                ? new Date(
                                    assessment.assessment_session_scheduled_on ||
                                      assessment.created_at,
                                  )
                                    .toISOString()
                                    .split("T")[0]
                                : ""
                            }
                          >
                            {assessment.assessment_session_scheduled_on
                              ? new Date(
                                  assessment.assessment_session_scheduled_on,
                                ).toLocaleDateString("en-US", {
                                  weekday: "short",
                                  month: "short",
                                  day: "numeric",
                                })
                              : ""}
                          </time>
                        </span>
                      </div>
                      <div className="assessment-row-actions">
                        <span className="people-meta">
                          Recorded by {assessment.created_by?.name || "Unknown"}
                        </span>
                        <span className="tag tag-teal">
                          {assessment.status}
                        </span>
                        {/* Score badge - try to get scores from discipline_scores or assessment_category_scores */}
                        <span className="score-badge">
                          {assessment.score !== null ? (
                            <>
                              {assessment.score}/100 · {assessment.ten_scale}/10
                              · {assessment.five_scale}/5
                            </>
                          ) : assessment.reported_value !== null ? (
                            <>{assessment.reported_value}/100</>
                          ) : (
                            "Not rated"
                          )}
                        </span>
                      </div>
                    </li>
                  );
                }),
              )}
            </ul>
          ) : (
            <p>
              Assessments will appear here once recorded for linked player
              profiles.
            </p>
          )}
        </section>
        <LocationsSection />
        {user.account_id && <PublicProfileSection />}
        <section className="detail-section">
          <h2>Merged profiles</h2>
          {user.player_profiles?.some(
            (p) => p.merged_into_profile_id != null,
          ) ? (
            <ul className="identity-link-list">
              {user.player_profiles
                .filter((p) => p.merged_into_profile_id != null)
                .map((profile) => (
                  <li key={profile.id}>
                    <Link
                      className="identity-link"
                      to={`/players/${profile.id}`}
                    >
                      {profile.display_name || `Player profile #${profile.id}`}
                    </Link>
                    {" · "}
                    <span className="related-item-meta">
                      merged into{" "}
                      <Link
                        className="identity-link"
                        to={`/players/${profile.merged_into_profile_id}`}
                      >
                        profile #{profile.merged_into_profile_id}
                      </Link>
                      {profile.merged_at
                        ? ` on ${new Date(profile.merged_at).toLocaleDateString()}`
                        : ""}
                    </span>
                  </li>
                ))}
            </ul>
          ) : (
            <p>No player profiles have been merged.</p>
          )}
        </section>
        <section className="detail-section">
          <h2>Locations you created</h2>
          {createdLocationsLoading ? (
            <p>Loading your locations…</p>
          ) : createdLocationsError ? (
            <p role="alert">{createdLocationsError}</p>
          ) : createdLocations.length ? (
            <ul className="identity-link-list">
              {createdLocations.map((createdLocation) => {
                const content = (
                  <>
                    <strong>{createdLocation.name}</strong>
                    {createdLocation.locality
                      ? ` · ${createdLocation.locality}`
                      : ""}
                  </>
                );
                return (
                  <li key={createdLocation.id}>
                    {canOverseeLocations ? (
                      <Link
                        className="identity-link"
                        to={`/locations/${createdLocation.slug ?? createdLocation.id}`}
                      >
                        {content}
                      </Link>
                    ) : (
                      content
                    )}{" "}
                    <span
                      className={`status-badge status-${createdLocation.verification_status}`}
                    >
                      {createdLocation.verification_status}
                    </span>{" "}
                    <span
                      className={`status-badge status-${createdLocation.status}`}
                    >
                      {createdLocation.status}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p>You have not created any locations.</p>
          )}
        </section>
        <MembershipSections
          organisationMemberships={user.organisation_memberships}
          groupMemberships={user.group_memberships}
          canManageOwnMemberships
          onMembershipsChanged={() => window.location.reload()}
        />

        <section className="detail-section">
          <h2>Redeem a claim invitation</h2>
          <p>
            Redeeming an active invitation accepts it and links the profile to
            your account. An invitation addressed to an email also requires that
            email to be verified.
          </p>
          <label className="auth-field">
            Invitation token
            <input
              aria-label="Invitation token"
              value={token}
              onChange={(event) => setToken(event.target.value)}
              autoComplete="off"
            />
          </label>
          <button
            className="auth-submit"
            disabled={busy || !token.trim()}
            onClick={() => void redeem()}
          >
            {busy ? "Submitting…" : "Redeem invitation"}
          </button>
        </section>

        <section className="detail-section">
          <h2>Claim profiles</h2>
          {!accountId ? (
            <p role="note">
              Your account is not yet linked to a profile, so profile
              suggestions are not available yet. Ask a coach or administrator to
              create an invite link from your player or coach profile, then
              redeem it above while signed in. If the link is tied to your
              recorded email, verify that email first.
            </p>
          ) : (
            <>
              <p>
                Search active, unlinked profiles by name. A match is only a
                suggestion; your request will be reviewed before a profile is
                linked.
              </p>
              <div role="tablist" aria-label="Profile type">
                <button
                  role="tab"
                  aria-selected={profileType === "PlayerProfile"}
                  onClick={() => {
                    setProfileType("PlayerProfile");
                    setSelected([]);
                    setCandidatePage(1);
                  }}
                >
                  Players
                </button>
                <button
                  role="tab"
                  aria-selected={profileType === "CoachProfile"}
                  onClick={() => {
                    setProfileType("CoachProfile");
                    setSelected([]);
                    setCandidatePage(1);
                  }}
                >
                  Coaches
                </button>
              </div>
              <div className="identity-candidate-search">
                <label className="auth-field">
                  Search by name
                  <input
                    aria-label="Search profiles by name"
                    value={candidateQuery}
                    onChange={(event) => setCandidateQuery(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        setSubmittedQuery(candidateQuery);
                        setCandidatePage(1);
                      }
                    }}
                  />
                </label>
                {(user.organisation_memberships ?? []).some(
                  (membership) => membership.status === "active",
                ) && (
                  <label className="auth-field">
                    Organisation
                    <select
                      aria-label="Filter by organisation"
                      value={organisationId}
                      onChange={(event) => {
                        setOrganisationId(event.target.value);
                        setCandidatePage(1);
                      }}
                    >
                      <option value="">All eligible organisations</option>
                      {(user.organisation_memberships ?? [])
                        .filter((membership) => membership.status === "active")
                        .map((membership) => (
                          <option
                            key={membership.organisation_id}
                            value={membership.organisation_id}
                          >
                            {membership.organisation?.name ||
                              `Organisation #${membership.organisation_id}`}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
                <button
                  className="admin-btn"
                  onClick={() => {
                    setSubmittedQuery(candidateQuery);
                    setCandidatePage(1);
                  }}
                >
                  Search
                </button>
              </div>
              {candidateLoading ? (
                <p role="status">Searching eligible profiles…</p>
              ) : candidateError ? (
                <p role="alert">{candidateError}</p>
              ) : candidates.length ? (
                <ul>
                  {candidates.map((candidate) => {
                    const type = candidate.claimable_type ?? "PlayerProfile";
                    const id =
                      candidate.claimable_id ??
                      candidate.player_profile_id ??
                      candidate.coach_profile_id ??
                      candidate.id;
                    const key = `${type}:${id}`;
                    const existingClaim = claims.find(
                      (claim) =>
                        claim.claimable_type === type &&
                        claim.claimable_id === id &&
                        ["pending", "approved"].includes(claim.status),
                    );
                    return (
                      <li key={key}>
                        {existingClaim ? (
                          <span>
                            {candidate.display_name} · Claim{" "}
                            {existingClaim.status}
                          </span>
                        ) : (
                          <label>
                            <input
                              type="checkbox"
                              checked={selected.includes(key)}
                              onChange={(event) =>
                                setSelected((ids) =>
                                  event.target.checked
                                    ? [...ids, key]
                                    : ids.filter((id) => id !== key),
                                )
                              }
                            />{" "}
                            {candidate.display_name} ·{" "}
                            {candidate.match_type.replaceAll("_", " ")} ·
                            Suggested match
                          </label>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p>
                  {submittedQuery.length > 0 && submittedQuery.length < 3
                    ? "Enter at least 3 characters to search."
                    : "No eligible profiles found. Try another name or ask a coach or administrator for an invite link."}
                </p>
              )}
              {candidateMeta && candidateMeta.total_pages > 1 && (
                <nav aria-label="Profile search pages">
                  <button
                    className="admin-btn"
                    disabled={candidatePage <= 1 || candidateLoading}
                    onClick={() => setCandidatePage((page) => page - 1)}
                  >
                    Previous
                  </button>
                  <span>
                    Page {candidateMeta.page} of {candidateMeta.total_pages}
                  </span>
                  <button
                    className="admin-btn"
                    disabled={
                      candidatePage >= candidateMeta.total_pages ||
                      candidateLoading
                    }
                    onClick={() => setCandidatePage((page) => page + 1)}
                  >
                    Next
                  </button>
                </nav>
              )}
              <button
                className="auth-submit"
                disabled={busy || selected.length === 0}
                onClick={() => setConfirmClaims(true)}
              >
                Review selected claims ({selected.length})
              </button>
              {confirmClaims && (
                <div role="group" aria-label="Confirm claim requests">
                  <p>
                    Submit {selected.length} claim request
                    {selected.length === 1 ? "" : "s"}? A coach or administrator
                    must approve each request before a profile is linked.
                  </p>
                  <button
                    className="auth-submit"
                    disabled={busy}
                    onClick={() => void submitClaims()}
                  >
                    Submit claim request{selected.length === 1 ? "" : "s"}
                  </button>
                  <button
                    className="admin-btn"
                    disabled={busy}
                    onClick={() => setConfirmClaims(false)}
                  >
                    Cancel
                  </button>
                </div>
              )}
            </>
          )}
        </section>

        <section className="detail-section">
          <h2>My claim requests</h2>
          {claims.length ? (
            <ul>
              {claims.map((claim) => {
                const id = claim.claimable_id ?? claim.player_profile_id;
                const href = profileHref(claim.claimable_type, id);
                const identity = profileIdentity(
                  claim.claimable_type,
                  id,
                  claim.claimable_name,
                );
                return (
                  <li key={claim.id}>
                    Claim #{claim.id} ·{" "}
                    {href ? <Link to={href}>{identity}</Link> : identity} ·{" "}
                    {claim.status}
                    {claim.status === "pending" && (
                      <button
                        className="admin-btn"
                        disabled={busy}
                        onClick={() => void actOnClaim(claim)}
                      >
                        Cancel request
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p>You have no claim requests.</p>
          )}
        </section>

        <section className="detail-section">
          <h2>Invitations received</h2>
          {receivedInvitations.length ? (
            <ul>
              {receivedInvitations.map((invitation) => {
                const name = profileIdentity(
                  invitation.claimable_type,
                  invitation.claimable_id,
                  invitation.claimable_name,
                );
                const href = profileHref(
                  invitation.claimable_type,
                  invitation.claimable_id,
                );
                return (
                  <li key={invitation.id}>
                    {href ? (
                      <Link to={href}>
                        <strong>{name}</strong>
                      </Link>
                    ) : (
                      <span>
                        <strong>{name}</strong>
                      </span>
                    )}
                    · {invitation.status}
                    {invitation.status === "active" && (
                      <>
                        <button
                          className="admin-btn"
                          disabled={busy}
                          onClick={() =>
                            void invitationAction(invitation, "accept")
                          }
                        >
                          Accept
                        </button>
                        <button
                          className="admin-btn"
                          disabled={busy}
                          onClick={() =>
                            void invitationAction(invitation, "decline")
                          }
                        >
                          Decline
                        </button>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p>No invitations have been sent to your verified account email.</p>
          )}
        </section>
        {canOverseeLocations && (
          <section className="detail-section">
            <h3>Locations pending verification</h3>
            <ul>
              {proposedLocations.length === 0 ? (
                <li>No pending locations</li>
              ) : (
                proposedLocations.map((loc) => {
                  const name = loc.name || "Unknown location";
                  return (
                    <li key={loc.id}>
                      <Link
                        to={`/locations/${loc.slug ?? loc.id}`}
                        className="detail-link"
                      >
                        <span style={{ fontWeight: "500" }}>{name}</span>
                      </Link>
                      {loc.locality && (
                        <div
                          style={{
                            marginTop: "0.1rem",
                            fontSize: "0.875rem",
                            color: "#666",
                            marginLeft: "0.25rem",
                          }}
                        >
                          {loc.locality}
                        </div>
                      )}
                      <div
                        style={{
                          marginTop: "0.25rem",
                          fontSize: "0.75rem",
                          color: "#888",
                        }}
                      >
                        ID: {loc.id}
                      </div>
                      <div style={{ marginTop: "0.5rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                        <label style={{ fontSize: "0.8rem", color: "#555", display: "flex", alignItems: "center", gap: "0.25rem" }}>
                          <input
                            type="checkbox"
                            checked={placeToPlayFlags[loc.id] ?? false}
                            onChange={(e) =>
                              setPlaceToPlayFlags((prev) => ({
                                ...prev,
                                [loc.id]: e.target.checked,
                              }))
                            }
                            style={{ width: "1rem", height: "1rem" }}
                          />
                          Recognise as a place to play?
                        </label>
                      </div>
                      <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.5rem", flexWrap: "wrap" }}>
                        <button
                          className="admin-btn"
                          disabled={locationBusy === loc.id}
                          aria-label={`Verify ${name}`}
                          onClick={() => void moderateLocation(loc, "verify", placeToPlayFlags[loc.id])}
                        >
                          Verify
                        </button>
                        <button
                          className="admin-btn admin-btn-remove"
                          disabled={locationBusy === loc.id}
                          aria-label={`Reject ${name}`}
                          onClick={() => void moderateLocation(loc, "reject")}
                        >
                          Reject
                        </button>
                      </div>
                    </li>
                  );
                })
              )}
            </ul>
            {locationBusy !== null && (
              <p className="field-hint" style={{ marginTop: "0.5rem" }}>
                Working…
              </p>
            )}
          </section>
        )}

        <section className="detail-section">
          <h2>Claim and invitation history</h2>
          {claims.some((claim) => claim.status !== "pending") ||
          receivedInvitations.some(
            (invitation) => invitation.status !== "active",
          ) ? (
            <ul>
              {claims
                .filter((claim) => claim.status !== "pending")
                .map((claim) => {
                  const id = claim.claimable_id ?? claim.player_profile_id;
                  const href = profileHref(claim.claimable_type, id);
                  const identity = profileIdentity(
                    claim.claimable_type,
                    id,
                    claim.claimable_name,
                  );
                  return (
                    <li key={`claim-${claim.id}`}>
                      Claim #{claim.id} ·{" "}
                      {href ? <Link to={href}>{identity}</Link> : identity} ·{" "}
                      {claim.status}
                      {claim.reviewed_at
                        ? ` · ${new Date(claim.reviewed_at).toLocaleDateString()}`
                        : ""}
                    </li>
                  );
                })}
              {receivedInvitations
                .filter((invitation) => invitation.status !== "active")
                .map((invitation) => {
                  const href = profileHref(
                    invitation.claimable_type,
                    invitation.claimable_id,
                  );
                  const identity = profileIdentity(
                    invitation.claimable_type,
                    invitation.claimable_id,
                    invitation.claimable_name,
                  );
                  return (
                    <li key={`invitation-${invitation.id}`}>
                      Invitation #{invitation.id} ·{" "}
                      {href ? <Link to={href}>{identity}</Link> : identity} ·{" "}
                      {invitation.status}
                    </li>
                  );
                })}
            </ul>
          ) : (
            <p>No claim or invitation history yet.</p>
          )}
        </section>
      </div>
      {showCreatePlayerModal && (
        <div
          className="modal-overlay"
          onClick={handleCloseCreatePlayerModal}
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-player-title"
        >
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <header className="modal-header">
              <h2 id="create-player-title">Create Player Profile</h2>
              <button
                className="modal-close"
                onClick={handleCloseCreatePlayerModal}
                aria-label="Close"
              >
                ×
              </button>
            </header>
            <div className="modal-body">
              <form onSubmit={handleCreatePlayerSubmit} noValidate>
                {createPlayerError && (
                  <div className="auth-flash auth-flash-error" role="alert">
                    {createPlayerError}
                  </div>
                )}
                <div className="auth-field">
                  <label htmlFor="display_name">
                    Display name <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="display_name"
                    name="display_name"
                    type="text"
                    required
                    autoComplete="off"
                    disabled={createPlayerLoading}
                  />
                </div>
                {!accountEmail && (
                  <div className="auth-field">
                    <label htmlFor="player_email">Email</label>
                    <input
                      id="player_email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      disabled={createPlayerLoading}
                    />
                  </div>
                )}
                <div className="auth-field">
                  <label htmlFor="preferred_position">Preferred position</label>
                  <select
                    id="preferred_position"
                    name="preferred_position"
                    disabled={createPlayerLoading}
                  >
                    <option value="">Select side</option>
                    {PLAYER_POSITIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="auth-field">
                  <label htmlFor="preferred_function">Preferred function</label>
                  <select
                    id="preferred_function"
                    name="preferred_function"
                    disabled={createPlayerLoading}
                  >
                    <option value="">Select function</option>
                    {PLAYER_FUNCTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="auth-field">
                  <label htmlFor="self_reported_level">Self-reported level</label>
                  <select
                    id="self_reported_level"
                    name="self_reported_level"
                    disabled={createPlayerLoading}
                  >
                    <option value="">Select level</option>
                    {SELF_REPORTED_LEVELS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div
                  className="modal-actions"
                  style={{
                    display: "flex",
                    gap: "0.75rem",
                    justifyContent: "flex-end",
                    marginTop: "1.5rem",
                  }}
                >
                  <button
                    type="button"
                    className="admin-btn"
                    onClick={handleCloseCreatePlayerModal}
                    disabled={createPlayerLoading}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="auth-submit"
                    disabled={createPlayerLoading}
                  >
                    {createPlayerLoading
                      ? "Creating…"
                      : "Create Player Profile"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
      {showCreateCoachModal && (
        <div
          className="modal-overlay"
          onClick={handleCloseCreateCoachModal}
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-coach-title"
        >
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <header className="modal-header">
              <h2 id="create-coach-title">Create Coach Profile</h2>
              <button
                className="modal-close"
                onClick={handleCloseCreateCoachModal}
                aria-label="Close"
              >
                ×
              </button>
            </header>
            <div className="modal-body">
              <form onSubmit={handleCreateCoachSubmit} noValidate>
                {createCoachError && (
                  <div className="auth-flash auth-flash-error" role="alert">
                    {createCoachError}
                  </div>
                )}
                <div className="auth-field">
                  <label htmlFor="coach_display_name">
                    Display name <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="coach_display_name"
                    name="display_name"
                    type="text"
                    required
                    autoComplete="off"
                    disabled={createCoachLoading}
                  />
                </div>
                {!accountEmail && (
                  <div className="auth-field">
                    <label htmlFor="coach_email">Email</label>
                    <input
                      id="coach_email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      disabled={createCoachLoading}
                    />
                  </div>
                )}
                <div className="auth-field">
                  <label htmlFor="coaching_level">Coaching level</label>
                  <select
                    id="coaching_level"
                    name="coaching_level"
                    disabled={createCoachLoading}
                  >
                    <option value="">Select level</option>
                    <option value="assistant">Assistant</option>
                    <option value="level1">Level 1</option>
                    <option value="level2">Level 2</option>
                    <option value="level3">Level 3</option>
                    <option value="level4">Level 4</option>
                  </select>
                </div>
                <div className="auth-field">
                  <label htmlFor="qualifications">Qualifications</label>
                  <textarea
                    id="qualifications"
                    name="qualifications"
                    disabled={createCoachLoading}
                    rows={3}
                  />
                </div>
                <div
                  className="modal-actions"
                  style={{
                    display: "flex",
                    gap: "0.75rem",
                    justifyContent: "flex-end",
                    marginTop: "1.5rem",
                  }}
                >
                  <button
                    type="button"
                    className="admin-btn"
                    onClick={handleCloseCreateCoachModal}
                    disabled={createCoachLoading}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="auth-submit"
                    disabled={createCoachLoading}
                  >
                    {createCoachLoading ? "Creating…" : "Create Coach Profile"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
      {canManageProfiles && <ProfileManagementDashboard />}
    </div>
  );
}
