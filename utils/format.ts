/**
 * Data formatting utilities — pure display formatting functions.
 * Source: docs/02-user-journey-flow.md (StatusBar, InfoPanel field formats)
 *
 * WHY separate file: Formatting is a distinct concern from computation.
 * All functions return strings ready for direct rendering in UI.
 */

/**
 * Formats a Unix timestamp (ms) to "YYYY-MM-DD HH:MM:SS UTC".
 * WHY this format: Technical readout aesthetic, monospace-friendly.
 */
export function formatEpoch(epochMs: number): string {
  const d = new Date(epochMs);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  const hours = String(d.getUTCHours()).padStart(2, "0");
  const minutes = String(d.getUTCMinutes()).padStart(2, "0");
  const seconds = String(d.getUTCSeconds()).padStart(2, "0");
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds} UTC`;
}

/**
 * Formats the age of a timestamp relative to now as "XX MINUTES AGO" etc.
 * WHY uppercase: Matches the space-console ALL-CAPS label aesthetic.
 */
export function formatDataAge(date: Date): string {
  const deltaMs = Date.now() - date.getTime();
  const deltaSec = Math.floor(deltaMs / 1000);

  if (deltaSec < 60) {
    return `${deltaSec} SECONDS AGO`;
  }

  const deltaMin = Math.floor(deltaSec / 60);
  if (deltaMin < 60) {
    return `${deltaMin} MINUTE${deltaMin === 1 ? "" : "S"} AGO`;
  }

  const deltaHr = Math.floor(deltaMin / 60);
  if (deltaHr < 24) {
    return `${deltaHr} HOUR${deltaHr === 1 ? "" : "S"} AGO`;
  }

  const deltaDays = Math.floor(deltaHr / 24);
  return `${deltaDays} DAY${deltaDays === 1 ? "" : "S"} AGO`;
}

/**
 * Formats altitude as "XXX.X km".
 */
export function formatAltitude(altitude_km: number): string {
  return `${altitude_km.toFixed(1)} km`;
}

/**
 * Formats velocity as "X.XX km/s".
 */
export function formatVelocity(speed_km_s: number): string {
  return `${speed_km_s.toFixed(2)} km/s`;
}

/**
 * Formats a duration in seconds as "+XXh YYm" or "+YYm ZZs".
 * WHY plus prefix: Convention for time-to-event in conjunction displays.
 */
export function formatDuration(totalSeconds: number): string {
  const isNegative = totalSeconds < 0;
  const absSec = Math.abs(totalSeconds);
  const prefix = isNegative ? "-" : "+";

  const hours = Math.floor(absSec / 3600);
  const minutes = Math.floor((absSec % 3600) / 60);

  if (hours > 0) {
    return `${prefix}${hours}h ${String(minutes).padStart(2, "0")}m`;
  }

  const seconds = Math.floor(absSec % 60);
  return `${prefix}${minutes}m ${String(seconds).padStart(2, "0")}s`;
}

/**
 * Formats a distance in km for conjunction display.
 */
export function formatDistance(distance_km: number): string {
  if (distance_km < 1) {
    return `${(distance_km * 1000).toFixed(0)} m`;
  }
  return `${distance_km.toFixed(2)} km`;
}

/**
 * Formats inclination in degrees for orbital element display.
 */
export function formatDegrees(degrees: number): string {
  return `${degrees.toFixed(4)}°`;
}

/**
 * Formats eccentricity (dimensionless).
 */
export function formatEccentricity(eccentricity: number): string {
  return eccentricity.toFixed(7);
}

/**
 * Formats orbital period in minutes.
 */
export function formatPeriod(period_min: number): string {
  return `${period_min.toFixed(1)} min`;
}

/**
 * Formats latitude/longitude for display.
 */
export function formatCoordinate(degrees: number, isLatitude: boolean): string {
  const abs = Math.abs(degrees);
  const dir = isLatitude
    ? degrees >= 0
      ? "N"
      : "S"
    : degrees >= 0
      ? "E"
      : "W";
  return `${abs.toFixed(2)}° ${dir}`;
}

/**
 * Formats object count with thousands separator.
 */
export function formatObjectCount(count: number): string {
  return count.toLocaleString("en-US");
}

/**
 * Formats speed multiplier for timeline display.
 */
export function formatSpeedMultiplier(speed: number): string {
  if (speed === 0) return "PAUSED";
  if (speed < 0) return `${speed.toLocaleString("en-US")}×`;
  return `${speed.toLocaleString("en-US")}×`;
}
