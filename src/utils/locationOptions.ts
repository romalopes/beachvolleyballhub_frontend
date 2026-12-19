/**
 * Option lists for the location forms: Countries from the API (with flag emojis)
 * and the IANA time zones the runtime knows about. Both render as native selects,
 * so they expose plain {value, label} pairs — computed once, sorted for the
 * current locale.
 */

import { useEffect, useState } from "react";
import { api } from "../api";

export interface SelectOption {
  value: string;
  label: string;
  id?: number; // Country database ID for mapping code -> id
}

let cachedCountries: SelectOption[] | null = null;
let countriesLoading = false;

/** Fetch countries from the API and cache them. */
async function loadCountries(): Promise<void> {
  if (cachedCountries || countriesLoading) return;
  countriesLoading = true;
  try {
    const response = await api.getCountries();
    cachedCountries = response.countries
      .map((country) => ({
        value: country.code,
        label: `${country.flag_emoji ? `${country.flag_emoji} ` : ""}${country.name} (${country.code})`,
        id: country.id,
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  } catch (error) {
    console.error("Failed to load countries:", error);
    // Fallback to empty array - the form will still work with an empty list
    cachedCountries = [];
  } finally {
    countriesLoading = false;
  }
}

/** Every country from the API, labelled "🇦🇺 Australia (AU)", locale-sorted. */
export async function countryOptions(): Promise<SelectOption[]> {
  await loadCountries();
  return cachedCountries ?? [];
}

/** Synchronous version for immediate rendering (returns empty if not loaded yet). */
export function countryOptionsSync(): SelectOption[] {
  return cachedCountries ?? [];
}

/**
 * React hook: loads the country options once and exposes them plus a lookup by
 * country id. Shared by the organisation create/edit forms, which both render
 * the represented-country selector.
 */
export function useCountries(): {
  countries: SelectOption[];
  countriesLoading: boolean;
  countryIdFor: (code: string | null | undefined) => number | null;
} {
  const [countries, setCountries] = useState<SelectOption[]>([]);
  const [countriesLoading, setCountriesLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setCountriesLoading(true);
    countryOptions().then((opts) => {
      if (!cancelled) {
        setCountries(opts);
        setCountriesLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const countryIdFor = (code: string | null | undefined): number | null => {
    if (!code) return null;
    const found = countries.find((c) => c.value === code.toUpperCase());
    return found?.id ?? null;
  };

  return { countries, countriesLoading, countryIdFor };
}

/** Fallback for runtimes without Intl.supportedValuesOf (pre-2022 browsers). */
const FALLBACK_TIME_ZONES = [
  "Australia/Adelaide",
  "Australia/Brisbane",
  "Australia/Darwin",
  "Australia/Hobart",
  "Australia/Melbourne",
  "Australia/Perth",
  "Australia/Sydney",
  "Pacific/Auckland",
  "Europe/London",
  "Europe/Lisbon",
  "Europe/Madrid",
  "Europe/Paris",
  "America/New_York",
  "America/Los_Angeles",
  "America/Sao_Paulo",
  "Asia/Tokyo",
  "Asia/Singapore",
  "UTC",
];

let cachedTimeZones: SelectOption[] | null = null;

/** Every IANA time zone the runtime supports, locale-sorted. */
export function timeZoneOptions(): SelectOption[] {
  cachedTimeZones ??= (typeof Intl.supportedValuesOf === "function"
    ? Intl.supportedValuesOf("timeZone")
    : FALLBACK_TIME_ZONES
  )
    .map((zone) => ({ value: zone, label: zone.replaceAll("_", " ") }))
    .sort((a, b) => a.label.localeCompare(b.label));
  return cachedTimeZones;
}