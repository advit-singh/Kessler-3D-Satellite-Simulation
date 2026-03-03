/**
 * ConjunctionLines — renders threat lines between conjunction event
 * participants in the 3D scene.
 *
 * Source: docs/03-feature-inventory.md (F-06 Conjunction Assessment)
 *
 * Each conjunction event draws a line segment between the two objects.
 * Lines are rendered with depthTest: false so they're always visible.
 * Color intensity varies by severity (luminance only, no hue).
 */

import * as THREE from "three";

import type { ConjunctionEvent, ConjunctionSeverity } from "@/types";

/* Severity → luminance mapping (achromatic per design system) */
const SEVERITY_COLOR_MAP: Record<ConjunctionSeverity, number> = {
  CRITICAL: 0xe8e8ff,
  HIGH: 0xb0b0c8,
  MODERATE: 0x787898,
  LOW: 0x505068,
} as const;

const LINE_OPACITY = 0.35;
const EARTH_RADIUS_KM = 6371;

let currentLines: THREE.LineSegments | null = null;

/**
 * Converts ECI km position to scene coordinates.
 *
 * WHY duplicate of orbital-math: This module runs in the render layer
 * and avoids importing from utils to prevent circular dependencies
 * with the scene graph modules.
 */
function eciToScene(
  eciX_km: number,
  eciY_km: number,
  eciZ_km: number,
): THREE.Vector3 {
  return new THREE.Vector3(
    eciX_km / EARTH_RADIUS_KM,
    eciZ_km / EARTH_RADIUS_KM,
    -eciY_km / EARTH_RADIUS_KM,
  );
}

/**
 * Builds line segment geometry from conjunction events.
 * Each event contributes 2 vertices (object A position → object B position).
 */
function buildLineGeometry(events: ConjunctionEvent[]): THREE.BufferGeometry {
  const positions = new Float32Array(events.length * 6);
  const colors = new Float32Array(events.length * 6);

  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (!ev) continue;

    const posA = eciToScene(
      ev.objectA.position_km.x,
      ev.objectA.position_km.y,
      ev.objectA.position_km.z,
    );
    const posB = eciToScene(
      ev.objectB.position_km.x,
      ev.objectB.position_km.y,
      ev.objectB.position_km.z,
    );

    const offset = i * 6;
    positions[offset] = posA.x;
    positions[offset + 1] = posA.y;
    positions[offset + 2] = posA.z;
    positions[offset + 3] = posB.x;
    positions[offset + 4] = posB.y;
    positions[offset + 5] = posB.z;

    /* Achromatic color based on severity */
    const hexColor = SEVERITY_COLOR_MAP[ev.severity] ?? 0x505068;
    const color = new THREE.Color(hexColor);
    colors[offset] = color.r;
    colors[offset + 1] = color.g;
    colors[offset + 2] = color.b;
    colors[offset + 3] = color.r;
    colors[offset + 4] = color.g;
    colors[offset + 5] = color.b;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));

  return geometry;
}

/**
 * Updates the conjunction lines in the scene.
 * Disposes the old geometry and creates new lines from the latest events.
 */
export function updateConjunctionLines(
  scene: THREE.Scene,
  events: ConjunctionEvent[],
): void {
  /* Dispose existing lines */
  clearConjunctionLines(scene);

  if (events.length === 0) return;

  const geometry = buildLineGeometry(events);
  const material = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: LINE_OPACITY,
    depthTest: false,
  });

  currentLines = new THREE.LineSegments(geometry, material);
  currentLines.name = "conjunction-lines";
  currentLines.renderOrder = 1;
  scene.add(currentLines);
}

/**
 * Removes and disposes conjunction lines from the scene.
 */
export function clearConjunctionLines(scene: THREE.Scene): void {
  if (currentLines) {
    scene.remove(currentLines);
    currentLines.geometry.dispose();
    const mat = currentLines.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => m.dispose());
    } else {
      mat.dispose();
    }
    currentLines = null;
  }
}

/**
 * Returns whether conjunction lines are currently visible.
 */
export function isConjunctionLinesVisible(): boolean {
  return currentLines !== null;
}
