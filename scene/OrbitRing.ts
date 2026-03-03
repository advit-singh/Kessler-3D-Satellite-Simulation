/**
 * OrbitRing — renders the orbital ellipse of the selected object.
 * Source: docs/03-feature-inventory.md (F-05 Object Selection)
 *
 * 360 points computed from Keplerian elements, rendered as a LineLoop.
 * Created when an object is selected, disposed when deselected.
 * Updated every 10 simulation seconds for RAAN precession.
 */

import * as THREE from "three";

import type { OrbitalElements } from "@/types";

const ORBIT_POINT_COUNT = 360;
const ORBIT_COLOR = 0x58587a;
const ORBIT_OPACITY = 0.4;
const EARTH_RADIUS_KM = 6371;

let currentRing: THREE.LineLoop | null = null;

/**
 * Computes 360 points along the orbital ellipse in scene coordinates.
 *
 * WHY direct Keplerian: We compute the orbital path from the classical
 * elements rather than propagating 360 time steps through SGP4. This is
 * faster and produces the theoretical orbital shape, which is more useful
 * for visualizing the orbit geometry.
 */
function computeOrbitPoints(elements: OrbitalElements): Float32Array {
  const positions = new Float32Array(ORBIT_POINT_COUNT * 3);

  const a = elements.semiMajorAxis_km;
  const e = elements.eccentricity;
  const i = elements.inclination_deg * (Math.PI / 180);
  const raan = elements.raan_deg * (Math.PI / 180);
  const argPe = elements.argumentOfPerigee_deg * (Math.PI / 180);

  /* Precompute rotation matrix components */
  const cosRaan = Math.cos(raan);
  const sinRaan = Math.sin(raan);
  const cosInc = Math.cos(i);
  const sinInc = Math.sin(i);
  const cosArgPe = Math.cos(argPe);
  const sinArgPe = Math.sin(argPe);

  for (let p = 0; p < ORBIT_POINT_COUNT; p++) {
    const trueAnomaly = (p / ORBIT_POINT_COUNT) * 2 * Math.PI;

    /* Radius at this true anomaly */
    const r = (a * (1 - e * e)) / (1 + e * Math.cos(trueAnomaly));

    /* Position in orbital plane */
    const xOrb = r * Math.cos(trueAnomaly);
    const yOrb = r * Math.sin(trueAnomaly);

    /* Rotate orbital plane → ECI (argument of perigee + RAAN + inclination) */
    const cosTA = Math.cos(trueAnomaly + argPe - argPe);
    const xPeri = xOrb * cosArgPe - yOrb * sinArgPe;
    const yPeri = xOrb * sinArgPe + yOrb * cosArgPe;

    /* Apply inclination and RAAN */
    const xEci = cosRaan * xPeri - sinRaan * yPeri * cosInc;
    const yEci = sinRaan * xPeri + cosRaan * yPeri * cosInc;
    const zEci = yPeri * sinInc;

    /* Convert to scene units */
    positions[p * 3] = xEci / EARTH_RADIUS_KM;
    positions[p * 3 + 1] = zEci / EARTH_RADIUS_KM;
    positions[p * 3 + 2] = -yEci / EARTH_RADIUS_KM;
  }

  return positions;
}

/**
 * Shows the orbit ring for the given orbital elements.
 */
export function showOrbitRing(
  scene: THREE.Scene,
  elements: OrbitalElements,
): void {
  /* Dispose previous ring */
  hideOrbitRing(scene);

  const positions = computeOrbitPoints(elements);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));

  const material = new THREE.LineBasicMaterial({
    color: ORBIT_COLOR,
    transparent: true,
    opacity: ORBIT_OPACITY,
    depthTest: true,
  });

  currentRing = new THREE.LineLoop(geometry, material);
  currentRing.name = "orbit-ring";
  scene.add(currentRing);
}

/**
 * Hides and disposes the orbit ring.
 */
export function hideOrbitRing(scene: THREE.Scene): void {
  if (currentRing) {
    scene.remove(currentRing);
    currentRing.geometry.dispose();
    const mat = currentRing.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => m.dispose());
    } else {
      mat.dispose();
    }
    currentRing = null;
  }
}

/**
 * Updates the orbit ring geometry (called every 10 simulation seconds).
 */
export function updateOrbitRing(
  scene: THREE.Scene,
  elements: OrbitalElements,
): void {
  if (!currentRing) return;

  const positions = computeOrbitPoints(elements);
  const posAttr = currentRing.geometry.getAttribute("position");
  if (posAttr instanceof THREE.BufferAttribute) {
    posAttr.array.set(positions);
    posAttr.needsUpdate = true;
  }
}

/**
 * Returns whether an orbit ring is currently visible.
 */
export function isOrbitRingVisible(): boolean {
  return currentRing !== null;
}
