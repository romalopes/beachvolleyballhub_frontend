/**
 * Player-profile vocabularies shared by every form and display that renders
 * them (Identity, people forms, public profile). Values match the Rails
 * enums in PlayerProfile (PREFERRED_POSITIONS / PREFERRED_FUNCTIONS /
 * SELF_REPORTED_LEVELS); labels are what the UI shows.
 */

/** Preferred court side. */
export const PLAYER_POSITIONS = [
  { value: "left", label: "Left" },
  { value: "right", label: "Right" },
  { value: "any_side", label: "Any side" },
] as const;

/** Preferred on-court function: defence, blocking, or a split role. */
export const PLAYER_FUNCTIONS = [
  { value: "defender", label: "Defender" },
  { value: "full_time_defender", label: "Full time defender" },
  { value: "blocker", label: "Blocker" },
  { value: "full_time_blocker", label: "Full time blocker" },
  { value: "split", label: "Split" },
] as const;

/**
 * Self-reported skill level — same letter scale as the official skill level
 * (SkillLevelFromScore: B..AAAA), so the two are directly comparable.
 */
export const SELF_REPORTED_LEVELS = [
  { value: "B", label: "B" },
  { value: "BB", label: "BB" },
  { value: "BBB", label: "BBB" },
  { value: "A", label: "A" },
  { value: "AA", label: "AA" },
  { value: "AAA", label: "AAA" },
  { value: "AAAA", label: "AAAA" },
] as const;

export const PLAYER_POSITION_LABELS: Record<string, string> =
  Object.fromEntries(PLAYER_POSITIONS.map((o) => [o.value, o.label]));
export const PLAYER_FUNCTION_LABELS: Record<string, string> =
  Object.fromEntries(PLAYER_FUNCTIONS.map((o) => [o.value, o.label]));
export const SELF_REPORTED_LEVEL_LABELS: Record<string, string> =
  Object.fromEntries(SELF_REPORTED_LEVELS.map((o) => [o.value, o.label]));