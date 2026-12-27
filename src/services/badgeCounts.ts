import { api } from "../api";

// One polling store for BOTH header badges (notification bell + messages
// badge). The bell is mounted twice (sidebar + mobile header) and used to
// refetch independently on every route change, focus and read-state event —
// each a full auth-chain round-trip. Every trigger now funnels through this
// single debounced fetch with one in-flight guard and one shared 45s poll, and
// both badges read the same response.
export type BadgeCounts = { unread_count: number; unread_messages_total: number };

const POLL_INTERVAL_MS = 45_000;
// Trailing debounce: a route change, a focus blip and a read-state event
// landing together produce exactly one request.
const DEBOUNCE_MS = 400;
// A refetch this soon after a completed one is dropped (poll/focus overlap).
const MIN_REFETCH_GAP_MS = 5_000;

const listeners = new Set<(counts: BadgeCounts) => void>();
let counts: BadgeCounts = { unread_count: 0, unread_messages_total: 0 };
let pollTimer: number | null = null;
let debounceTimer: number | null = null;
let lastFetchAt = 0;
let inFlight = false;
let windowHooksAttached = false;

function notify() {
  for (const listener of listeners) listener(counts);
}

function fetchNow() {
  if (inFlight) return;
  inFlight = true;
  lastFetchAt = Date.now();
  api
    .unreadBadges()
    .then((data) => {
      counts = {
        unread_count: data.unread_count ?? 0,
        unread_messages_total: data.unread_messages_total ?? 0,
      };
      notify();
    })
    .catch(() => {
      // A failing badge must never break the header: degrade to zero.
      counts = { unread_count: 0, unread_messages_total: 0 };
      notify();
    })
    .finally(() => {
      inFlight = false;
    });
}

function schedule() {
  if (Date.now() - lastFetchAt < MIN_REFETCH_GAP_MS) return;
  if (debounceTimer !== null) window.clearTimeout(debounceTimer);
  debounceTimer = window.setTimeout(() => {
    debounceTimer = null;
    fetchNow();
  }, DEBOUNCE_MS);
}

const onWindowFocus = () => schedule();
const onVisibilityChange = () => {
  if (document.visibilityState === "visible") schedule();
};

function attachWindowHooks() {
  if (windowHooksAttached) return;
  windowHooksAttached = true;
  window.addEventListener("focus", onWindowFocus);
  document.addEventListener("visibilitychange", onVisibilityChange);
}

function detachWindowHooks() {
  if (!windowHooksAttached) return;
  windowHooksAttached = false;
  window.removeEventListener("focus", onWindowFocus);
  document.removeEventListener("visibilitychange", onVisibilityChange);
}

function ensurePolling() {
  attachWindowHooks();
  if (pollTimer === null) {
    pollTimer = window.setInterval(() => {
      if (document.visibilityState === "visible") fetchNow();
    }, POLL_INTERVAL_MS);
  }
}

function stopIfIdle() {
  if (listeners.size > 0) return;
  if (pollTimer !== null) {
    window.clearInterval(pollTimer);
    pollTimer = null;
  }
  if (debounceTimer !== null) {
    window.clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  detachWindowHooks();
}

/** Subscribe a badge to the shared counts; fires immediately with the cache. */
export function subscribeBadgeCounts(cb: (next: BadgeCounts) => void): () => void {
  listeners.add(cb);
  ensurePolling();
  cb(counts);
  schedule();
  return () => {
    listeners.delete(cb);
    stopIfIdle();
  };
}

/** Read state changed (mark read, new notification…) — refresh, throttled. */
export function emitBadgeCountsChanged(): void {
  schedule();
}

/** Isolate module state between tests. */
export function __resetBadgeCountsForTests(): void {
  counts = { unread_count: 0, unread_messages_total: 0 };
  lastFetchAt = 0;
  inFlight = false;
  if (debounceTimer !== null) {
    window.clearTimeout(debounceTimer);
    debounceTimer = null;
  }
}