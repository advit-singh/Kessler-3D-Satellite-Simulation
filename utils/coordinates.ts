/**
 * Coordinate conversion utilities.
 * Source: docs/05-data-model.md E-3
 *
 * WHY separate file: Coordinate math is reused across workers, scene, and store.
 * ECI ↔ geodetic conversions are needed for lat/lon display in info panel.
 */

import { EARTH_RADIUS_KM } from "@/utils/orbital-math";

import type { EciPosition } from "@/types";

type GeodeticCoords = {
  latitude_deg: number;
  longitude_deg: number;
  altitude_km: number;
};

/**
 * Converts ECI position to geodetic coordinates (lat, lon, alt).
 * WHY simple model: We need display-quality lat/lon, not survey-grade.
 * Uses a spherical Earth approximation — sufficient for visualization.
 *
 * @param eciPos - Position in ECI frame (km)
 * @param epochMs - Unix timestamp (ms) for GMST calculation
 */
export function eciToGeodetic(
  eciPos: EciPosition,
  epochMs: number,
): GeodeticCoords {
  const { x, y, z } = eciPos;
  const r = Math.sqrt(x * x + y * y + z * z);
  const altitude_km = r - EARTH_RADIUS_KM;

  /* Latitude: angle from equatorial plane */
  const latitude_deg = Math.asin(z / r) * (180 / Math.PI);

  /* Longitude: angle in equatorial plane relative to Greenwich meridian.
     Must subtract GMST to rotate from ECI to Earth-fixed frame. */
  const gmst_rad = computeGMST(epochMs);
  let longitude_deg = (Math.atan2(y, x) - gmst_rad) * (180 / Math.PI);

  /* Normalize longitude to [-180, 180] */
  longitude_deg = ((longitude_deg + 540) % 360) - 180;

  return { latitude_deg, longitude_deg, altitude_km };
}

/**
 * Converts geodetic coordinates to ECI position.
 * Inverse of eciToGeodetic — uses spherical Earth model.
 *
 * @param lat - Latitude in degrees
 * @param lon - Longitude in degrees
 * @param alt_km - Altitude above surface in km
 * @param epochMs - Unix timestamp (ms) for GMST calculation
 */
export function geodeticToEci(
  lat: number,
  lon: number,
  alt_km: number,
  epochMs: number,
): EciPosition {
  const r = EARTH_RADIUS_KM + alt_km;
  const latRad = lat * (Math.PI / 180);
  const gmst_rad = computeGMST(epochMs);
  const lonRad = lon * (Math.PI / 180) + gmst_rad;

  return {
    x: r * Math.cos(latRad) * Math.cos(lonRad),
    y: r * Math.cos(latRad) * Math.sin(lonRad),
    z: r * Math.sin(latRad),
  };
}

/**
 * Computes Greenwich Mean Sidereal Time in radians.
 * WHY this formula: Standard astronomical approximation. Accuracy is
 * within a few arcseconds — more than sufficient for visualization.
 */
function computeGMST(epochMs: number): number {
  /* Julian date from Unix timestamp */
  const jd = epochMs / 86400000 + 2440587.5;
  const t = (jd - 2451545.0) / 36525.0;

  /* GMST in degrees (IAU 1982 model) */
  let gmst_deg =
    280.46061837 +
    360.98564736629 * (jd - 2451545.0) +
    0.000387933 * t * t -
    (t * t * t) / 38710000.0;

  /* Normalize to [0, 360) */
  gmst_deg = ((gmst_deg % 360) + 360) % 360;

  return gmst_deg * (Math.PI / 180);
}
