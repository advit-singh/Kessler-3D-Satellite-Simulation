/**
 * HeatmapRings — renders orbital density heatmap as torus rings
 * around Earth at various altitude bands.
 *
 * Source: docs/03-feature-inventory.md (F-04 Orbital Density Heatmap)
 *
 * Computes object density in 50km altitude bands from 100–2000km (LEO focus).
 * Each band is a TorusGeometry colored by density using the --color-heat-N
 * CSS variable spectrum. Recomputed every 10 simulation seconds when active.
 */

import * as THREE from "three";

import type { SatelliteRecord } from "@/types";

const BAND_WIDTH_KM = 50;
const MIN_ALTITUDE_KM = 100;
const MAX_ALTITUDE_KM = 2000;
const EARTH_RADIUS_KM = 6371;
const TORUS_TUBE_RADIUS = 0.003;

/**
 * Heatmap color spectrum (achromatic per design system).
 * Maps from --color-heat-0 (cold/dim) to --color-heat-9 (hot/bright).
 * These are the hex equivalents of the CSS custom properties.
 */
const HEAT_COLORS: readonly number[] = [
  0x1a1a2e, // heat-0: minimal
  0x242440, // heat-1
  0x303050, // heat-2
  0x404068, // heat-3
  0x505078, // heat-4
  0x606090, // heat-5
  0x7878a8, // heat-6
  0x9090c0, // heat-7
  0xb0b0d8, // heat-8
  0xd0d0f0, // heat-9: maximum density
] as const;

interface DensityBand {
  readonly altitudeMin_km: number;
  readonly altitudeMax_km: number;
  readonly count: number;
  readonly normalizedDensity: number;
}

let currentRings: THREE.Mesh[] = [];
let isActive = false;

/**
 * Computes density bands from the satellite catalog.
 *
 * WHY 50km bands: The spec defines 50km altitude bands for spatial
 * partitioning. This matches the conjunction worker's grid resolution
 * and provides sufficient visual granularity for LEO.
 */
export function computeDensityBands(
  catalog: readonly SatelliteRecord[],
): DensityBand[] {
  const bandCount = Math.ceil(
    (MAX_ALTITUDE_KM - MIN_ALTITUDE_KM) / BAND_WIDTH_KM,
  );
  const counts = new Array<number>(bandCount).fill(0);

  /* Count objects per altitude band */
  for (const record of catalog) {
    if (!record.isVisible) continue;

    const alt = record.elements.apogee_km;
    if (alt < MIN_ALTITUDE_KM || alt > MAX_ALTITUDE_KM) continue;

    const bandIndex = Math.floor((alt - MIN_ALTITUDE_KM) / BAND_WIDTH_KM);
    if (bandIndex >= 0 && bandIndex < bandCount) {
      counts[bandIndex] = (counts[bandIndex] ?? 0) + 1;
    }
  }

  /* Find max count for normalization */
  let maxCount = 0;
  for (const c of counts) {
    if (c > maxCount) maxCount = c;
  }

  /* Build band descriptors */
  const bands: DensityBand[] = [];
  for (let i = 0; i < bandCount; i++) {
    const count = counts[i] ?? 0;
    if (count === 0) continue;

    bands.push({
      altitudeMin_km: MIN_ALTITUDE_KM + i * BAND_WIDTH_KM,
      altitudeMax_km: MIN_ALTITUDE_KM + (i + 1) * BAND_WIDTH_KM,
      count,
      normalizedDensity: maxCount > 0 ? count / maxCount : 0,
    });
  }

  return bands;
}

/**
 * Renders density bands as torus rings in the scene.
 * Disposes any existing rings before creating new ones.
 */
export function renderDensityBands(
  scene: THREE.Scene,
  bands: DensityBand[],
): void {
  /* Dispose existing rings */
  disposeDensityBands(scene);

  for (const band of bands) {
    const midAltitude_km = (band.altitudeMin_km + band.altitudeMax_km) / 2;
    const sceneRadius = (EARTH_RADIUS_KM + midAltitude_km) / EARTH_RADIUS_KM;

    /* Map normalized density to color index (0-9) */
    const colorIndex = Math.min(Math.floor(band.normalizedDensity * 9), 9);
    const hexColor = HEAT_COLORS[colorIndex] ?? 0x1a1a2e;

    /* Scale tube radius by density for visual emphasis */
    const tubeScale = 0.5 + band.normalizedDensity * 1.5;
    const tubeRadius = TORUS_TUBE_RADIUS * tubeScale;

    const geometry = new THREE.TorusGeometry(sceneRadius, tubeRadius, 8, 64);
    const material = new THREE.MeshBasicMaterial({
      color: hexColor,
      transparent: true,
      opacity: 0.3 + band.normalizedDensity * 0.4,
      depthWrite: false,
    });

    const ring = new THREE.Mesh(geometry, material);
    ring.name = `heatmap-band-${band.altitudeMin_km}`;

    /* Torus lies in XZ plane by default — rotate to equatorial plane */
    ring.rotation.x = Math.PI / 2;
    ring.renderOrder = -1;

    scene.add(ring);
    currentRings.push(ring);
  }

  isActive = true;
}

/**
 * Disposes all heatmap rings from the scene.
 */
export function disposeDensityBands(scene: THREE.Scene): void {
  for (const ring of currentRings) {
    scene.remove(ring);
    ring.geometry.dispose();
    const mat = ring.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => m.dispose());
    } else {
      mat.dispose();
    }
  }
  currentRings = [];
  isActive = false;
}

/**
 * Returns whether the heatmap is currently rendered.
 */
export function isHeatmapActive(): boolean {
  return isActive;
}

/**
 * Toggles heatmap visibility. When hiding, disposes all rings.
 * When showing, requires a fresh computeDensityBands + renderDensityBands call.
 */
export function hideHeatmap(scene: THREE.Scene): void {
  disposeDensityBands(scene);
}
