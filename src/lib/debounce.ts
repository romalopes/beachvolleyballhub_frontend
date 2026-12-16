import { useEffect, useState } from "react";

/**
 * Debounce a value by `delay` milliseconds. Returns the previous value until
 * the delay has elapsed without new changes, then returns the new value.
 */
export function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}