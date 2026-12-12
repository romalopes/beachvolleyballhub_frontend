import { useEffect, useState } from "react";

/**
 * Returns a debounced version of the input value.
 * Useful for search inputs to avoid excessive API calls.
 */
export function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => {
      clearTimeout(handler);
    };
  }, [value, delay]);

  return debouncedValue;
}

/**
 * Custom hook for debounced search with loading and error states.
 * Handles stale request cancellation automatically.
 */
export function useDebouncedSearch<T>(
  searchFn: (query: string) => Promise<T>,
  options: {
    delay?: number;
    minQueryLength?: number;
    enabled?: boolean;
  } = {}
) {
  const { delay = 300, minQueryLength = 2, enabled = true } = options;
  const [query, setQuery] = useState("");
  const [debouncedQuery] = useDebounce(query, delay);
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    if (debouncedQuery.length < minQueryLength) {
      setData(null);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    searchFn(debouncedQuery)
      .then((result) => {
        if (!cancelled) {
          setData(result);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Search failed");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [debouncedQuery, searchFn, minQueryLength, enabled]);

  return {
    query,
    setQuery,
    data,
    loading,
    error,
    clear: () => setQuery(""),
  };
}