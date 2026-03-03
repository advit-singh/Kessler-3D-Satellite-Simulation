/**
 * SunLight — Directional and ambient lighting.
 * Source: docs/03-feature-inventory.md (F-03 3D Scene Renderer)
 *
 * Simplified solar model — accuracy within ~1° is sufficient.
 * The sun position updates each simulation tick to create day/night
 * illumination on the Earth surface.
 */

import * as THREE from "three";

const SUN_DISTANCE = 100;

/**
 * J2000 epoch reference for solar position calculations.
 * 2000-01-01T12:00:00Z
 */
const J2000_MS = Date.UTC(2000, 0, 1, 12, 0, 0);
const DAYS_PER_MS = 1 / 86_400_000;
const DEG_TO_RAD = Math.PI / 180;

export type SunLightGroup = {
  directionalLight: THREE.DirectionalLight;
  ambientLight: THREE.AmbientLight;
};

/**
 * Computes the approximate sun position in scene coordinates.
 *
 * WHY simplified model: A full VSOP87 solar ephemeris is overkill
 * for a visualization tool. This approximation uses the ecliptic
 * longitude model from the Astronomical Almanac, accurate to ~1°.
 */
export function computeSunPosition(epochMs: number): THREE.Vector3 {
  const daysSinceJ2000 = (epochMs - J2000_MS) * DAYS_PER_MS;

  /* Mean longitude of the sun (degrees) */
  const L = (280.46 + 0.9856474 * daysSinceJ2000) % 360;

  /* Mean anomaly (degrees) */
  const g = ((357.528 + 0.9856003 * daysSinceJ2000) % 360) * DEG_TO_RAD;

  /* Ecliptic longitude (degrees) */
  const lambda =
    (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * DEG_TO_RAD;

  /* Obliquity of the ecliptic (~23.44°) */
  const epsilon = 23.439 * DEG_TO_RAD;

  /* Convert to ECI-like coordinates */
  const x = Math.cos(lambda);
  const y = Math.cos(epsilon) * Math.sin(lambda);
  const z = Math.sin(epsilon) * Math.sin(lambda);

  return new THREE.Vector3(x, z, -y).normalize().multiplyScalar(SUN_DISTANCE);
}

/**
 * Creates the directional (sun) and ambient lights.
 */
export function createSunLight(): SunLightGroup {
  const directionalLight = new THREE.DirectionalLight(0xffffff, 1.4);
  directionalLight.name = "sun-light";

  /* Set initial position based on current time */
  const initialPos = computeSunPosition(Date.now());
  directionalLight.position.copy(initialPos);

  const ambientLight = new THREE.AmbientLight(0x111122, 0.3);
  ambientLight.name = "ambient-light";

  return { directionalLight, ambientLight };
}

/**
 * Updates the sun position based on the current simulation epoch.
 */
export function updateSunPosition(
  lights: SunLightGroup,
  epochMs: number,
): void {
  const pos = computeSunPosition(epochMs);
  lights.directionalLight.position.copy(pos);
}
