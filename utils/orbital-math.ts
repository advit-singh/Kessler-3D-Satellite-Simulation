/**
 * Orbital math utilities — pure functions for orbital mechanics.
 * Source: docs/05-data-model.md E-4, docs/03-feature-inventory.md F-02
 *
 * WHY pure functions: These are called in tight loops (worker propagation,
 * filter sweeps) and must have zero side effects for testability.
 */

import type {
  EciPosition,
  OrbitalElements,
  OrbitalRegime,
  ScenePosition,
} from "@/types";

/* ═══════════════════════════════════════════════════════════════════
   PHYSICAL CONSTANTS
   ═══════════════════════════════════════════════════════════════════ */

/** Earth radius in km — used for scene unit conversion */
export const EARTH_RADIUS_KM = 6371;

/** Standard gravitational parameter for Earth (km³/s²) */
export const MU_EARTH_KM3_S2 = 398600.4418;

/** LEO upper boundary (km altitude above surface) */
export const LEO_MAX_ALTITUDE_KM = 2000;

/** MEO upper boundary (km altitude above surface) — just below GEO belt */
export const MEO_MAX_ALTITUDE_KM = 35586;

/** GEO nominal altitude (km above surface) */
export const GEO_ALTITUDE_KM = 35786;

/** GEO belt half-width for classification (±200km) */
export const GEO_BAND_HALF_WIDTH_KM = 200;

/** HEO eccentricity threshold — orbits above this are classified HEO */
export const HEO_ECCENTRICITY_THRESHOLD = 0.25;

/** Minutes in a day — used for mean motion conversion */
export const MINUTES_PER_DAY = 1440;

/** Seconds in a day */
export const SECONDS_PER_DAY = 86400;

/** TLE staleness threshold in days */
export const TLE_STALE_THRESHOLD_DAYS = 7;

/* ═══════════════════════════════════════════════════════════════════
   FUNCTIONS
   ═══════════════════════════════════════════════════════════════════ */

/**
 * Derives Keplerian orbital elements from a TLE line 2 string.
 * WHY parsed from raw TLE: satellite.js satrec is opaque; we need
 * human-readable elements for the info panel and orbit ring rendering.
 */
export function deriveOrbitalElements(
  tle2: string,
  tleEpoch: Date,
): OrbitalElements {
  const meanMotion_rev_per_day = parseFloat(tle2.substring(52, 63));
  const eccentricity = parseFloat("0." + tle2.substring(26, 33).trim());
  const inclination_deg = parseFloat(tle2.substring(8, 16));
  const raan_deg = parseFloat(tle2.substring(17, 25));
  const argumentOfPerigee_deg = parseFloat(tle2.substring(34, 42));
  const meanAnomaly_deg = parseFloat(tle2.substring(43, 51));

  /* Convert mean motion from rev/day to rad/s for semi-major axis calc */
  const n_rad_s = (meanMotion_rev_per_day * 2 * Math.PI) / SECONDS_PER_DAY;
  const semiMajorAxis_km = Math.pow(MU_EARTH_KM3_S2 / n_rad_s ** 2, 1 / 3);

  return {
    semiMajorAxis_km,
    eccentricity,
    inclination_deg,
    raan_deg,
    argumentOfPerigee_deg,
    meanAnomaly_deg,
    meanMotion_rev_per_day: meanMotion_rev_per_day,
    orbitalPeriod_min: MINUTES_PER_DAY / meanMotion_rev_per_day,
    apogee_km: semiMajorAxis_km * (1 + eccentricity) - EARTH_RADIUS_KM,
    perigee_km: semiMajorAxis_km * (1 - eccentricity) - EARTH_RADIUS_KM,
    tleEpoch,
  };
}

/**
 * Classifies an orbit into a regime based on altitude and eccentricity.
 * WHY eccentricity check first: Highly elliptical orbits (Molniya, Tundra)
 * should be classified as HEO regardless of instantaneous altitude.
 */
export function classifyOrbitalRegime(
  altitude_km: number,
  eccentricity: number,
): OrbitalRegime {
  if (eccentricity > HEO_ECCENTRICITY_THRESHOLD) {
    return "HEO";
  }
  if (altitude_km < LEO_MAX_ALTITUDE_KM) {
    return "LEO";
  }
  if (
    altitude_km >= GEO_ALTITUDE_KM - GEO_BAND_HALF_WIDTH_KM &&
    altitude_km <= GEO_ALTITUDE_KM + GEO_BAND_HALF_WIDTH_KM
  ) {
    return "GEO";
  }
  if (altitude_km < MEO_MAX_ALTITUDE_KM) {
    return "MEO";
  }
  return "MEO";
}

/**
 * Converts ECI position (km) to Three.js scene coordinates.
 * WHY divide by EARTH_RADIUS_KM: Scene unit = 1 Earth radius = 6371km.
 * Earth mesh has radius 1.0 in the scene.
 */
export function eciToSceneCoords(eciPos: EciPosition): ScenePosition {
  return {
    x: eciPos.x / EARTH_RADIUS_KM,
    y: eciPos.y / EARTH_RADIUS_KM,
    z: eciPos.z / EARTH_RADIUS_KM,
  };
}

/**
 * Computes altitude above Earth surface from ECI position magnitude.
 */
export function computeAltitude_km(eciPos: EciPosition): number {
  const magnitude = Math.sqrt(eciPos.x ** 2 + eciPos.y ** 2 + eciPos.z ** 2);
  return magnitude - EARTH_RADIUS_KM;
}

/**
 * Computes speed magnitude from ECI velocity vector.
 */
export function computeSpeed_km_s(eciVel: {
  x: number;
  y: number;
  z: number;
}): number {
  return Math.sqrt(eciVel.x ** 2 + eciVel.y ** 2 + eciVel.z ** 2);
}
