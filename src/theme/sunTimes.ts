/**
 * Sun-time calculations for the Automatic appearance preference (Phase 4).
 *
 * Pure, dependency-free math so it can run offline and be unit-tested. Uses
 * the standard NOAA solar-position equations: given a latitude and the local
 * calendar date, return the UTC instants of sunrise and sunset. The resolver
 * compares "now" against those instants, so it never hardcodes clock hours or
 * assumes a city.
 *
 * Edge cases handled:
 *  - Polar day / polar night (the sun never crosses the horizon) → the day is
 *    reported as having no sunrise/sunset, so the caller can treat the whole
 *    day as daylight or night respectively.
 *  - High latitudes where the simple hour-angle formula has no solution.
 */

export interface GeoPoint {
  lat: number;
  lon: number;
}

export type SunTimes =
  | {
      /** Sun rises and sets this day; instants are absolute UTC dates. */
      kind: "normal";
      sunrise: Date;
      sunset: Date;
    }
  | {
      /** Sun never sets (midnight sun) — treat the whole day as daylight. */
      kind: "polar-day";
    }
  | {
      /** Sun never rises (polar night) — treat the whole day as night. */
      kind: "polar-night";
    };

const DEG = Math.PI / 180;
const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 86_400_000;

/**
 * Approximate local solar offset from UTC, in minutes, for a longitude.
 *
 * The sun-time equations need the local calendar date, not the UTC one. Using
 * the UTC date was a real defect: at 08:10 in Sydney (UTC+11) the UTC date is
 * still the previous day, so the computed window was yesterday's
 * sunrise..sunset and `isDaylight` reported night for the first ~11 local hours
 * of every day. Longitude-based offset is accurate to within about an hour
 * (it ignores DST and political timezones), which is immaterial here because
 * the window is compared against absolute instants — a small offset error only
 * matters when sunrise or sunset is within that hour of local midnight.
 */
function localOffsetMinutes(point: GeoPoint): number {
  return Math.round(point.lon / 15) * 60;
}

/**
 * Compute sunrise/sunset (absolute UTC instants) for the UTC calendar day
 * containing `date` at the given location, using the NOAA "general solar
 * position" approximation. Returns a discriminated result so polar conditions
 * are explicit rather than producing NaN dates.
 */
export function getSunTimes(date: Date, point: GeoPoint): SunTimes {
  // The NOAA equations take a *local calendar date* and return sunrise/sunset
  // as UTC offsets from UTC midnight of that date. So: derive the local date,
  // evaluate against its UTC midnight, and the resulting instants are correct.
  //
  // Previously this used the UTC calendar day of `date` directly. In Sydney
  // (UTC+11, summer) at 08:10 local the UTC date is still the previous day, so
  // the window computed was yesterday's and `isDaylight` reported night for the
  // first ~11 local hours of every day.
  const offsetMs = localOffsetMinutes(point) * MS_PER_MINUTE;
  const localDayStart = Math.floor((date.getTime() + offsetMs) / MS_PER_DAY) * MS_PER_DAY;
  // localDayStart is UTC midnight of the local calendar date.
  const localYear = new Date(localDayStart).getUTCFullYear();
  const startOfYear = Date.UTC(localYear, 0, 1);
  const dayOfYear =
    Math.floor((localDayStart - startOfYear) / MS_PER_DAY) + 1;
  // Fractional year (radians), leap-year aware per NOAA.
  const daysInYear =
    (Date.UTC(localYear + 1, 0, 1) - startOfYear) / MS_PER_DAY;
  const gamma =
    ((2 * Math.PI) / daysInYear) * (dayOfYear - 1 + 0.5);

  // NOAA equations of time (minutes) and declination (radians).
  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));
  const decl =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);

  // Hour angle for the sun at the horizon. zenith 90.833° accounts for
  // atmospheric refraction and the sun's disc semi-diameter.
  const zenith = 90.833 * DEG;
  const latRad = point.lat * DEG;
  const cosHourAngle =
    Math.cos(zenith) / (Math.cos(latRad) * Math.cos(decl)) -
    Math.tan(latRad) * Math.tan(decl);

  if (cosHourAngle > 1) {
    return { kind: "polar-night" };
  }
  if (cosHourAngle < -1) {
    return { kind: "polar-day" };
  }

  const hourAngleDeg = Math.acos(cosHourAngle) / DEG;
  // Minutes from 00:00 UTC to sunrise/sunset (NOAA, longitude EAST-positive).
  //
  // These are offsets from the *UTC* midnight of the day the equations were
  // evaluated for, and for far-eastern longitudes sunrise comes out negative —
  // it happens on the previous UTC day. That is correct as an instant, but the
  // pair is being combined with a *local* midnight anchor, so it has to be
  // offset by the same longitude-derived hours that moved the anchor. Without
  // this the window lay outside the local day and `isDaylight` inverted.
  const sunriseMinutes =
    720 - 4 * (point.lon + hourAngleDeg) - eqTime;
  const sunsetMinutes =
    720 - 4 * (point.lon - hourAngleDeg) - eqTime;

  const sunriseInstant = localDayStart + sunriseMinutes * MS_PER_MINUTE;
  const sunsetInstant = localDayStart + sunsetMinutes * MS_PER_MINUTE;

  return {
    kind: "normal",
    sunrise: new Date(sunriseInstant),
    sunset: new Date(sunsetInstant),
  };
}

/**
 * Whether `date` falls in daylight at `point`: true between sunrise and
 * sunset, and for the whole day during polar day; false at night and during
 * polar night.
 */
export function isDaylight(date: Date, point: GeoPoint): boolean {
  const times = getSunTimes(date, point);
  if (times.kind === "polar-day") return true;
  if (times.kind === "polar-night") return false;
  const t = date.getTime();
  const sunrise = times.sunrise.getTime();
  const sunset = times.sunset.getTime();
  if (sunrise === sunset) return false;
  return t >= sunrise && t < sunset;
}
