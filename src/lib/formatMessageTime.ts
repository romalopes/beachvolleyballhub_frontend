/**
 * Timestamp formatting shared by the messaging screens (IDENTITY-291):
 * clock time for today, calendar date otherwise — the same convention chat
 * UIs use so the thread reads naturally.
 */
export function formatMessageTime(value: string): string {
  const date = new Date(value);
  const sameDay = new Date().toDateString() === date.toDateString();
  return sameDay
    ? date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString();
}
