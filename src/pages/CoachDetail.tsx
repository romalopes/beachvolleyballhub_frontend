import { Fragment, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Archive, ArchiveRestore, ArrowLeft, Pencil } from "lucide-react";
import { api, type Coach } from "../api";
import { useAuth } from "../auth/AuthContext";
import AssessmentList from "../components/people/AssessmentList";
import ClaimInvitationPanel from "../components/people/ClaimInvitationPanel";
import CoachingRelationships from "../components/people/CoachingRelationships";
import ProfileMergePanel from "../components/identity/ProfileMergePanel";
import EmptyState from "../components/EmptyState";
import MembershipSections from "../components/MembershipSections";
import Tag from "../components/Tag";
import DeleteConfirm from "../components/settings/DeleteConfirm";
import {
  archiveCoach,
  canEditProfile,
  deleteCoachProfile,
  isArchived,
  restoreCoach,
} from "../utils/people";

/**
 * Coach detail: the identity behind the profile plus the coaching attributes.
 *
 * Unlike players, coaches have no training history here — attendance belongs to
 * the participant rows, and a CoachProfile is never a participant. What matters
 * on this page is who the person is, what they coach, and the profile state
 * (account, visibility, archived).
 */
export default function CoachDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  // const canMerge = Boolean(
  //   user?.roles.some((role) => role === "admin" || role === "curator"),
  // );
  const [coach, setCoach] = useState<Coach | null>(null);
  const canMerge =
    coach != null &&
    Boolean(
      user?.roles.some((role) => role === "admin" || role === "curator") ||
      // Guard the account comparison: two undefined ids are not an ownership
      // match.
      (coach.account?.id != null && coach.account?.id === user?.account_id) ||
      coach.created_by?.id === user?.id,
    );
  const numericId = Number(id);
  const invalidId = !id || Number.isNaN(numericId);
  const canEdit = canEditProfile(user, coach);
  const [loading, setLoading] = useState(!invalidId);
  const [error, setError] = useState<string | null>(
    invalidId ? "Coach not found." : null,
  );
  const [confirmingArchive, setConfirmingArchive] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [working, setWorking] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (invalidId) return;
    let cancelled = false;
    api
      .coach(numericId)
      .then((loaded) => {
        if (cancelled) return;
        setCoach(loaded);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        console.error(err);
        setError(err instanceof Error ? err.message : "Failed to load coach.");
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [invalidId, numericId]);

  /** Archive/restore are the same PATCH the edit form uses. */
  const handleArchive = async () => {
    if (!coach) return;
    setWorking(true);
    setActionError(null);
    try {
      const updated = await archiveCoach(coach.id);
      setCoach({ ...coach, status: updated.status });
      setConfirmingArchive(false);
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : "Failed to archive the coach.",
      );
    } finally {
      setWorking(false);
    }
  };

  const handleRestore = async () => {
    if (!coach) return;
    setWorking(true);
    setActionError(null);
    try {
      const updated = await restoreCoach(coach.id);
      setCoach({ ...coach, status: updated.status });
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : "Failed to restore the coach.",
      );
    } finally {
      setWorking(false);
    }
  };

  const handleDelete = async () => {
    if (!coach) return;
    setWorking(true);
    setActionError(null);
    try {
      await deleteCoachProfile(coach.id);
      navigate("/coaches");
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : "Failed to delete the coach.",
      );
    } finally {
      setWorking(false);
    }
  };

  if (loading) return <div className="loading">Loading...</div>;
  if (error || !coach)
    return (
      <EmptyState title="Coach not found" description={error ?? undefined} />
    );

  // Mirrors the API's `subject_owner?` for a coach profile: an admin, or the
  // coach who recorded it. Computed after the loading guards so `coach` is known.
  const invitationBlockedReason = !user
    ? "Sign in to invite this coach to claim their profile."
    : !user.roles.includes("admin") &&
        !user.roles.includes("curator") &&
        !(user.roles.includes("coach") && coach.created_by?.id === user.id)
      ? "Only an administrator or the coach who recorded this profile can invite a coach to claim it."
      : null;
  const coachName =
    coach.full_name ??
    coach.person?.first_name ??
    coach.display_name ??
    `Coach profile #${coach.id}`;
  const canManageOwnMemberships = Boolean(
    coach.account?.id && user?.account_id === coach.account.id,
  );
  const canManageCreatedProfileMemberships = Boolean(
    !canManageOwnMemberships && coach.created_by?.id === user?.id,
  );

  return (
    <div className="page">
      <div className="detail-header">
        <button className="back-link" onClick={() => navigate("/coaches")}>
          <ArrowLeft size={16} />
          Back to Coaches
        </button>
        <span className="section-label">Coach</span>
        <h1>{coachName}</h1>
        <div className="tags" style={{ marginTop: "1rem" }}>
          <Tag>
            {coach.account_status === "connected"
              ? "Account connected"
              : "Profile only"}
          </Tag>
          {coach.coaching_level && <Tag>{coach.coaching_level}</Tag>}
          {coach.visibility === "private" && <Tag>Private</Tag>}
          {isArchived(coach) && <Tag>Archived</Tag>}
        </div>
        {canEdit && (
          <div className="admin-actions-bar">
            <div className="admin-table-actions">
              <button
                type="button"
                className="admin-btn admin-btn-add"
                onClick={() => navigate(`/coaches/${coach.id}/edit`)}
              >
                <Pencil size={14} />
                Edit
              </button>
              {isArchived(coach) ? (
                <button
                  type="button"
                  className="admin-btn"
                  disabled={working}
                  onClick={handleRestore}
                >
                  <ArchiveRestore size={14} />
                  Restore
                </button>
              ) : (
                <button
                  type="button"
                  className="admin-btn admin-btn-remove"
                  disabled={working}
                  onClick={() => setConfirmingArchive(true)}
                >
                  <Archive size={14} />
                  Archive
                </button>
              )}
            </div>
            {coach.status === "active" && canEdit && (
              <button
                type="button"
                className="admin-btn admin-btn-delete"
                disabled={working}
                onClick={() => setConfirmingDelete(true)}
              >
                {/* <span className="sr-only">Delete</span> */}
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <polyline points="3 6 5 6 21 6" />
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                  <line x1="10" y1="11" x2="10" y2="17" />
                  <line x1="14" y1="11" x2="14" y2="17" />
                </svg>
                <span>Delete</span>
              </button>
            )}
          </div>
        )}
      </div>

      {actionError && <div className="admin-error">{actionError}</div>}

      <div className="detail-page-content">
        {confirmingArchive && (
          <DeleteConfirm
            entityName={coachName}
            title={`Archive “${coachName}”?`}
            warning="The coach leaves the catalogue. Their profile and past trainings are kept, and this can be undone."
            confirmLabel="Archive"
            pendingLabel="Archiving..."
            deleting={working}
            error={actionError}
            onCancel={() => {
              setConfirmingArchive(false);
              setActionError(null);
            }}
            onConfirm={handleArchive}
          />
        )}

        {confirmingDelete && (
          <DeleteConfirm
            entityName={coachName}
            title={`Delete “${coachName}”?`}
            warning="This permanently removes the coach profile. It cannot be undone. The coach must not be referenced in any assessment session."
            confirmLabel="Delete"
            pendingLabel="Deleting..."
            deleting={working}
            error={actionError}
            onCancel={() => {
              setConfirmingDelete(false);
              setActionError(null);
            }}
            onConfirm={handleDelete}
          />
        )}

        <main>
          <section className="detail-section">
            <h2>Coach Details</h2>

            {/* Basic Information */}
            <div className="detail-card-grid">
              <div>
                <h3>Personal Information</h3>
                <dl className="detail-list">
                  {coach.full_name && [
                    <dt key="full-name-label">Full Name</dt>,
                    <dd key="full-name-value">{coach.full_name}</dd>,
                  ]}
                  {coach.person?.first_name && (
                    <>
                      <dt>First Name</dt>
                      <dd>{coach.person.first_name}</dd>
                    </>
                  )}
                  {coach.person?.last_name && (
                    <>
                      <dt>Last Name</dt>
                      <dd>{coach.person.last_name}</dd>
                    </>
                  )}
                  {coach.display_name && (
                    <>
                      <dt>Display Name</dt>
                      <dd>{coach.display_name}</dd>
                    </>
                  )}
                  {coach.person?.email && (
                    <>
                      <dt>Email</dt>
                      <dd>{coach.person.email}</dd>
                    </>
                  )}
                  {coach.email && coach.email !== coach.person?.email && (
                    <>
                      <dt>Profile Email</dt>
                      <dd>{coach.email}</dd>
                    </>
                  )}
                  {coach.person?.date_of_birth && (
                    <>
                      <dt>Date of Birth</dt>
                      <dd>
                        {new Date(
                          coach.person.date_of_birth,
                        ).toLocaleDateString()}
                      </dd>
                    </>
                  )}
                  {coach.person?.phone && (
                    <>
                      <dt>Phone</dt>
                      <dd>{coach.person.phone}</dd>
                    </>
                  )}
                </dl>
              </div>

              <div>
                <h3>Profile Information</h3>
                <dl className="detail-list">
                  {coach.coaching_level && (
                    <>
                      <dt>Coaching Level</dt>
                      <dd>{coach.coaching_level}</dd>
                    </>
                  )}
                  {coach.qualifications && (
                    <>
                      <dt>Qualifications</dt>
                      <dd>{coach.qualifications}</dd>
                    </>
                  )}
                  <dt>Status</dt>
                  <dd>
                    <Tag>{coach.status}</Tag>
                  </dd>
                  {coach.visibility === "private" && (
                    <>
                      <dt>Visibility</dt>
                      <dd>
                        <Tag>Private</Tag>
                      </dd>
                    </>
                  )}
                  <dt>Created At</dt>
                  <dd>{new Date(coach.created_at).toLocaleString()}</dd>
                  {coach.created_by && (
                    <Fragment>
                      <dt>Created By</dt>
                      <dd>{coach.created_by?.name}</dd>
                    </Fragment>
                  )}
                  {coach.merged_into_profile_id && (
                    <>
                      <dt>Merged Into</dt>
                      <dd>
                        <a
                          href={`/coaches/${coach.merged_into_profile_id}`}
                          className="link-primary"
                        >
                          Coach Profile #{coach.merged_into_profile_id}
                        </a>
                        {coach.merged_at && (
                          <span
                            style={{
                              marginLeft: "0.5rem",
                              color: "var(--text-muted)",
                            }}
                          >
                            on {new Date(coach.merged_at).toLocaleString()}
                          </span>
                        )}
                      </dd>
                    </>
                  )}
                </dl>
              </div>
            </div>

            {/* Linked Account */}
            <div
              style={{
                marginTop: "1.5rem",
                paddingTop: "1rem",
                borderTop: "1px solid var(--border-color)",
              }}
            >
              <h3>Linked Account</h3>
              {coach.account_status === "connected" && coach.account ? (
                <p className="related-item-meta">
                  Linked to account:&nbsp;
                  <a href={`/accounts/${coach.account.id}`}>
                    <strong>{coach.account.full_name}</strong>
                  </a>
                </p>
              ) : (
                <p className="related-item-meta">
                  This profile has no linked account. Create an invitation to
                  let its owner claim it.
                </p>
              )}
              {coach.account_status !== "connected" && (
                <ClaimInvitationPanel
                  key={`${coach.id}:${coach.status}`}
                  claimableType="CoachProfile"
                  claimableId={coach.id}
                  blockedReason={invitationBlockedReason}
                  ineligibleReason={
                    isArchived(coach)
                      ? "Restore this profile before creating claim invitations."
                      : null
                  }
                  inviteeEmail={null}
                />
              )}
            </div>
          </section>
          <MembershipSections
            organisationMemberships={coach.organisation_memberships}
            groupMemberships={coach.group_memberships}
            canManageOwnMemberships={
              canManageOwnMemberships || canManageCreatedProfileMemberships
            }
            managedProfile={
              canManageCreatedProfileMemberships
                ? { type: "CoachProfile", id: coach.id }
                : undefined
            }
            onMembershipsChanged={() => window.location.reload()}
          />

          <section className="detail-section">
            <h2>Coaching relationships</h2>
            <CoachingRelationships
              side="coach"
              profileId={coach.coach_profile_id!}
              canManage={
                canEdit &&
                (Boolean(user?.roles.includes("admin")) ||
                  Boolean(
                    user?.coach_profile_ids?.includes(
                      coach.coach_profile_id!,
                    ) || user?.coach_profile_id === coach.coach_profile_id,
                  ))
              }
              isAdmin={Boolean(user?.roles.includes("admin"))}
            />
          </section>

          <section className="detail-section">
            <h2>Coaching details</h2>
            <p>
              {coach.coaching_level ?? "No coaching level yet"}
              <br />
              {coach.qualifications ?? "No qualifications yet"}
            </p>
            <p className="related-item-meta">
              Visibility:{" "}
              {coach.visibility === "private" ? "Private" : "Shared"}
            </p>
          </section>
        </main>

        <aside>
          <div className="detail-card-grid">
            {canMerge && coach.status === "active" && (
              <ProfileMergePanel
                kind="coach"
                sourceId={coach.id}
                sourceName={coachName}
                accountId={coach.account?.id}
                onMerged={(canonicalId) =>
                  navigate(`/coaches/${canonicalId}`, { replace: true })
                }
              />
            )}

            <section className="detail-section assessment-section">
              <h2>Recorded assessments</h2>
              <p className="related-item-meta">
                {coach.assessments_recorded_count ?? 0} published assessment
                {(coach.assessments_recorded_count ?? 0) === 1 ? "" : "s"}{" "}
                attributed to this coach.
              </p>
              <AssessmentList
                assessments={coach.recent_assessments}
                emptyTitle="No assessments recorded"
                emptyDescription="Ratings attributed to this coach will appear here."
                showHistory={false}
              />
            </section>
          </div>
        </aside>
      </div>
    </div>
  );
}
