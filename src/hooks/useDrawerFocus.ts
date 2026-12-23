import { useEffect, useRef } from "react";

const FOCUSABLE_SELECTOR =
  "button, a, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])";

/**
 * Accessible drawer focus management (Phase 6).
 *
 * - On open: remembers the previously focused element and moves focus to the
 *   first focusable control inside the drawer.
 * - While open: traps Tab within the drawer and closes on Escape.
 * - On close: returns focus to the element that was focused before opening.
 *
 * Returns a ref to attach to the drawer container.
 */
export function useDrawerFocus(open: boolean, onClose: () => void) {
  const containerRef = useRef<HTMLElement | null>(null);
  const lastFocusedRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    if (document.activeElement instanceof HTMLElement) {
      lastFocusedRef.current = document.activeElement;
    }
    const first = containerRef.current?.querySelector<HTMLElement>(
      FOCUSABLE_SELECTOR,
    );
    first?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const focusables = Array.from(
        containerRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ??
          [],
      );
      if (focusables.length === 0) return;
      const firstEl = focusables[0];
      const lastEl = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === firstEl) {
        event.preventDefault();
        lastEl.focus();
      } else if (!event.shiftKey && document.activeElement === lastEl) {
        event.preventDefault();
        firstEl.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  // Restore focus when the drawer closes.
  useEffect(() => {
    if (open) return;
    if (lastFocusedRef.current) {
      lastFocusedRef.current.focus();
      lastFocusedRef.current = null;
    }
  }, [open]);

  return containerRef;
}
