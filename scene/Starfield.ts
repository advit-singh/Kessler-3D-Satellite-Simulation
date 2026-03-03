/**
 * Starfield — static background star field.
 * Source: docs/03-feature-inventory.md (F-03), docs/06 scene architecture
 *
 * ~5,000 random points on a sphere at radius 150 scene units.
 * Created once, never updated. Provides visual depth reference.
 */

import * as THREE from "three";

const STAR_COUNT = 5000;
const SPHERE_RADIUS = 150;

export function createStarfield(): THREE.Points {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(STAR_COUNT * 3);

  for (let i = 0; i < STAR_COUNT; i++) {
    /* Uniform distribution on sphere surface using rejection-free method */
    const u = Math.random();
    const v = Math.random();
    const theta = 2 * Math.PI * u;
    const phi = Math.acos(2 * v - 1);

    positions[i * 3] = SPHERE_RADIUS * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = SPHERE_RADIUS * Math.sin(phi) * Math.sin(theta);
    positions[i * 3 + 2] = SPHERE_RADIUS * Math.cos(phi);
  }

  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));

  const material = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 0.15,
    sizeAttenuation: false,
  });

  const stars = new THREE.Points(geometry, material);
  stars.name = "starfield";
  return stars;
}

/**
 * Disposes starfield geometry and material.
 */
export function disposeStarfield(stars: THREE.Points): void {
  stars.geometry.dispose();
  const mat = stars.material;
  if (Array.isArray(mat)) {
    mat.forEach((m) => m.dispose());
  } else {
    mat.dispose();
  }
}
