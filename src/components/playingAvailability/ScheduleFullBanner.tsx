// The schedule-full experience (plan §3.4 / §4.4): a member who is not yet a
// participant sees a clear, non-colour-only explanation while existing
// participants keep editing. The frontend only *reflects* the API's decision;
// the API remains the enforcement point.
interface ScheduleFullBannerProps {
  participantsCount: number;
  maxParticipants: number;
  isParticipant: boolean;
}

export default function ScheduleFullBanner({
  participantsCount,
  maxParticipants,
  isParticipant,
}: ScheduleFullBannerProps) {
  // No cap configured (null on the API, 0 used as the "unlimited" sentinel by
  // callers) or still room left: nothing to say.
  if (!maxParticipants || participantsCount < maxParticipants) return null;

  return (
    <div className="pa-banner" role="status">
      {isParticipant
        ? `Schedule is full (${participantsCount} / ${maxParticipants} participants). You are already in — you can still change or withdraw your own availability.`
        : `Schedule is full (${participantsCount} / ${maxParticipants} participants). New players can join when someone withdraws or the organiser raises the limit.`}
    </div>
  );
}
