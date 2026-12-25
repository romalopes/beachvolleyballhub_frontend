// A stable key for one availability slot within a week's selection set:
// schedule-local date + the slot's UTC start instant.
import type { PlayingScheduleSlot } from "../../api";

export function slotKey(slot: PlayingScheduleSlot): string {
  return `${slot.slot_date}|${slot.starts_at}`;
}
