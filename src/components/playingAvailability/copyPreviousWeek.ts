// Copying a previous week's availability onto the current week — the pragmatic
// v1 of "recurring weekly availability" (plan §14.1): a UX affordance that
// pre-fills the selection, not a stored recurring rule. The user still reviews
// and saves through the normal idempotent weekly replace.
//
// Matching is by weekday + local wall-clock label, never by the UTC instant:
// the instants shift across DST changes while the weekly pattern does not, and
// a DST-skipped local slot simply has no counterpart in the target week, so it
// is dropped. Matching is per weekday — "every Tuesday 18:00" must not leak
// onto other days that share the 18:00 label.
import type { PlayingScheduleSlot } from "../../api";

function patternKey(slot: PlayingScheduleSlot): string {
  const weekday = new Date(`${slot.slot_date}T00:00:00`).getDay();
  return `${weekday}|${slot.time_label}`;
}

/**
 * The current-week slots that should be selected so the week repeats the
 * caller's availability from `previousWeekSlots`. Order follows the current
 * week's payload; the result is meant to feed `selection` directly.
 */
export function mapPreviousWeekToCurrent(
  previousWeekSlots: PlayingScheduleSlot[],
  currentWeekSlots: PlayingScheduleSlot[],
): PlayingScheduleSlot[] {
  const pattern = new Set(
    previousWeekSlots.filter((slot) => slot.mine).map(patternKey),
  );
  return currentWeekSlots.filter((slot) => pattern.has(patternKey(slot)));
}