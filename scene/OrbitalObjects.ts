/**
 * OrbitalObjects — InstancedMesh management for all tracked objects.
 * Source: docs/03-feature-inventory.md (F-03), docs/05-data-model.md (E-9)
 *
 * Three InstancedMesh instances (active, rocketBody, debris) share the
 * same SphereGeometry but different MeshBasicMaterial colors.
 * Hidden objects use scale(0,0,0) — never removed from the scene graph.
 *
 * WHY MeshBasicMaterial: Orbital objects are tiny points that should be
 * visible everywhere in their orbit, including the dark side. Lighting
 * on thousands of tiny spheres would add GPU cost for no visual benefit.
 */

import * as THREE from "three";

import type { MeshType, SceneObjectIndex } from "@/types";

const MAX_INSTANCES = 25_000;
const OBJECT_RADIUS = 0.004;

/** Design token hex values — extracted from CSS variables at build time. */
const COLORS: Record<MeshType, number> = {
  active: 0xd0d0e8,
  rocketBody: 0x808098,
  debris: 0x505068,
};

const SELECTED_COLOR = new THREE.Color(0xffffff);

export type OrbitalObjectMeshes = {
  activeMesh: THREE.InstancedMesh;
  rocketBodyMesh: THREE.InstancedMesh;
  debrisMesh: THREE.InstancedMesh;
};

/* Reusable scratch objects — allocated once, used every frame */
const _matrix = new THREE.Matrix4();
const _position = new THREE.Vector3();
const _scale0 = new THREE.Vector3(0, 0, 0);
const _scale1 = new THREE.Vector3(1, 1, 1);
const _color = new THREE.Color();

function createInstancedMesh(meshColor: number): THREE.InstancedMesh {
  const geometry = new THREE.SphereGeometry(OBJECT_RADIUS, 6, 4);
  const material = new THREE.MeshBasicMaterial({ color: meshColor });
  const mesh = new THREE.InstancedMesh(geometry, material, MAX_INSTANCES);

  /* Initialize all instances to hidden (scale 0,0,0) */
  _matrix.makeScale(0, 0, 0);
  for (let i = 0; i < MAX_INSTANCES; i++) {
    mesh.setMatrixAt(i, _matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;

  /* Disable frustum culling — we control visibility via scale(0,0,0) */
  mesh.frustumCulled = false;
  mesh.name = `orbital-objects`;

  return mesh;
}

/**
 * Creates all three InstancedMesh groups.
 */
export function createOrbitalObjects(): OrbitalObjectMeshes {
  return {
    activeMesh: createInstancedMesh(COLORS.active),
    rocketBodyMesh: createInstancedMesh(COLORS.rocketBody),
    debrisMesh: createInstancedMesh(COLORS.debris),
  };
}

/**
 * Returns the InstancedMesh for a given mesh type.
 */
export function getMeshByType(
  meshes: OrbitalObjectMeshes,
  meshType: MeshType,
): THREE.InstancedMesh {
  switch (meshType) {
    case "active":
      return meshes.activeMesh;
    case "rocketBody":
      return meshes.rocketBodyMesh;
    case "debris":
      return meshes.debrisMesh;
  }
}

/**
 * Applies Float32Array positions from the propagation worker to
 * InstancedMesh instance matrices.
 *
 * @param meshes - The three InstancedMesh instances
 * @param positions - Flat [x0,y0,z0,...] in scene units
 * @param sceneIndex - NORAD ID ↔ instance index mappings
 * @param catalog - Full catalog for visibility checks
 */
export function applyPositions(
  meshes: OrbitalObjectMeshes,
  positions: Float32Array,
  sceneIndex: SceneObjectIndex,
  catalog: Array<{
    isVisible: boolean;
    isDecayed: boolean;
    meshType: MeshType;
    instanceIndex: number;
  }>,
): void {
  let hasActiveUpdate = false;
  let hasRocketUpdate = false;
  let hasDebrisUpdate = false;

  for (let i = 0; i < catalog.length; i++) {
    const record = catalog[i];
    if (!record) continue;

    const x = positions[i * 3];
    const y = positions[i * 3 + 1];
    const z = positions[i * 3 + 2];

    const mesh = getMeshByType(meshes, record.meshType);
    const idx = record.instanceIndex;

    /* Hide if not visible, decayed, or NaN position */
    if (
      !record.isVisible ||
      record.isDecayed ||
      x === undefined ||
      y === undefined ||
      z === undefined ||
      Number.isNaN(x) ||
      Number.isNaN(y) ||
      Number.isNaN(z)
    ) {
      _matrix.compose(_position.set(0, 0, 0), new THREE.Quaternion(), _scale0);
      mesh.setMatrixAt(idx, _matrix);
    } else {
      _position.set(x, y, z);
      _matrix.compose(_position, new THREE.Quaternion(), _scale1);
      mesh.setMatrixAt(idx, _matrix);
    }

    switch (record.meshType) {
      case "active":
        hasActiveUpdate = true;
        break;
      case "rocketBody":
        hasRocketUpdate = true;
        break;
      case "debris":
        hasDebrisUpdate = true;
        break;
    }
  }

  /* Flag GPU buffer updates only for meshes that changed */
  if (hasActiveUpdate) meshes.activeMesh.instanceMatrix.needsUpdate = true;
  if (hasRocketUpdate) meshes.rocketBodyMesh.instanceMatrix.needsUpdate = true;
  if (hasDebrisUpdate) meshes.debrisMesh.instanceMatrix.needsUpdate = true;
}

/**
 * Sets the color of a specific instance (for selection highlight).
 */
export function setObjectColor(
  meshes: OrbitalObjectMeshes,
  meshType: MeshType,
  instanceIndex: number,
  color: THREE.Color,
): void {
  const mesh = getMeshByType(meshes, meshType);
  mesh.setColorAt(instanceIndex, color);
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

/**
 * Highlights the selected object and resets the previously selected one.
 */
export function highlightSelected(
  meshes: OrbitalObjectMeshes,
  selectedMeshType: MeshType | null,
  selectedInstanceIndex: number | null,
  previousMeshType: MeshType | null,
  previousInstanceIndex: number | null,
): void {
  /* Reset previous */
  if (previousMeshType !== null && previousInstanceIndex !== null) {
    _color.setHex(COLORS[previousMeshType]);
    setObjectColor(meshes, previousMeshType, previousInstanceIndex, _color);
  }

  /* Highlight new */
  if (selectedMeshType !== null && selectedInstanceIndex !== null) {
    setObjectColor(
      meshes,
      selectedMeshType,
      selectedInstanceIndex,
      SELECTED_COLOR,
    );
  }
}

/**
 * Performs raycasting against all three InstancedMesh instances.
 * Returns the closest intersected object info, or null.
 */
export function handleRaycast(
  meshes: OrbitalObjectMeshes,
  raycaster: THREE.Raycaster,
  sceneIndex: SceneObjectIndex,
): { noradId: number; meshType: MeshType; instanceIndex: number } | null {
  let closestDist = Infinity;
  let closestResult: {
    noradId: number;
    meshType: MeshType;
    instanceIndex: number;
  } | null = null;

  const meshEntries: Array<[MeshType, THREE.InstancedMesh]> = [
    ["active", meshes.activeMesh],
    ["rocketBody", meshes.rocketBodyMesh],
    ["debris", meshes.debrisMesh],
  ];

  for (const [meshType, mesh] of meshEntries) {
    const intersections = raycaster.intersectObject(mesh, false);
    for (const hit of intersections) {
      if (hit.instanceId === undefined) continue;
      if (hit.distance < closestDist) {
        closestDist = hit.distance;
        const noradId = sceneIndex.instanceToNorad[meshType][hit.instanceId];
        if (noradId !== undefined) {
          closestResult = {
            noradId,
            meshType,
            instanceIndex: hit.instanceId,
          };
        }
      }
    }
  }

  return closestResult;
}

/**
 * Disposes all InstancedMesh geometry and materials.
 */
export function disposeOrbitalObjects(meshes: OrbitalObjectMeshes): void {
  const allMeshes = [
    meshes.activeMesh,
    meshes.rocketBodyMesh,
    meshes.debrisMesh,
  ];
  for (const mesh of allMeshes) {
    mesh.geometry.dispose();
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => m.dispose());
    } else {
      mat.dispose();
    }
  }
}
