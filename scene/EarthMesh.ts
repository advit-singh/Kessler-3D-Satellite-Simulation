/**
 * EarthMesh — Earth, atmosphere, and cloud layers.
 * Source: docs/03-feature-inventory.md (F-03 3D Scene Renderer)
 *
 * Three nested spheres:
 *   1. Earth (r=1.0): MeshPhongMaterial with day/specular/normal maps
 *   2. Clouds (r=1.005): MeshLambertMaterial with alpha cloud map, 0.7× rotation
 *   3. Atmosphere (r=1.012): Custom Fresnel shader for edge glow
 *
 * All radii in scene units where 1.0 = Earth radius (6,371 km).
 */

import * as THREE from "three";

const EARTH_SEGMENTS = 64;
const EARTH_RADIUS = 1.0;
const CLOUD_RADIUS = 1.005;
const ATMOSPHERE_RADIUS = 1.012;
const CLOUD_ROTATION_FACTOR = 0.7;

/** Earth rotation: 360°/86400s = ~0.004167°/s at 1× speed */
const EARTH_ROTATION_RATE_RAD_S = (2 * Math.PI) / 86400;

export type EarthGroup = {
  group: THREE.Group;
  earthMesh: THREE.Mesh;
  cloudMesh: THREE.Mesh;
  atmosphereMesh: THREE.Mesh;
};

/**
 * Creates the Earth group with all three layers.
 * Textures are loaded asynchronously — meshes render with fallback colors
 * until textures load.
 */
export function createEarthMesh(): EarthGroup {
  const group = new THREE.Group();
  group.name = "earth-group";

  const textureLoader = new THREE.TextureLoader();

  /* ─── Earth sphere ─── */
  const earthGeometry = new THREE.SphereGeometry(
    EARTH_RADIUS,
    EARTH_SEGMENTS,
    EARTH_SEGMENTS,
  );
  const earthMaterial = new THREE.MeshPhongMaterial({
    color: 0x1a1a2e,
    specular: new THREE.Color(0x222222),
    shininess: 15,
  });

  /* Load textures asynchronously */
  textureLoader.load("/textures/earth_daymap_2k.jpg", (texture) => {
    texture.colorSpace = THREE.SRGBColorSpace;
    earthMaterial.map = texture;
    earthMaterial.needsUpdate = true;
  });

  textureLoader.load("/textures/earth_specular_2k.jpg", (texture) => {
    earthMaterial.specularMap = texture;
    earthMaterial.needsUpdate = true;
  });

  textureLoader.load("/textures/earth_normal_2k.jpg", (texture) => {
    earthMaterial.normalMap = texture;
    earthMaterial.normalScale.set(0.8, 0.8);
    earthMaterial.needsUpdate = true;
  });

  const earthMesh = new THREE.Mesh(earthGeometry, earthMaterial);
  earthMesh.name = "earth";
  group.add(earthMesh);

  /* ─── Cloud layer ─── */
  const cloudGeometry = new THREE.SphereGeometry(
    CLOUD_RADIUS,
    EARTH_SEGMENTS,
    EARTH_SEGMENTS,
  );
  const cloudMaterial = new THREE.MeshLambertMaterial({
    transparent: true,
    opacity: 0.35,
    color: 0xffffff,
    depthWrite: false,
  });

  textureLoader.load("/textures/earth_clouds_2k.jpg", (texture) => {
    cloudMaterial.map = texture;
    cloudMaterial.alphaMap = texture;
    cloudMaterial.needsUpdate = true;
  });

  const cloudMesh = new THREE.Mesh(cloudGeometry, cloudMaterial);
  cloudMesh.name = "clouds";
  group.add(cloudMesh);

  /* ─── Atmosphere (Fresnel rim glow) ─── */
  const atmosphereGeometry = new THREE.SphereGeometry(
    ATMOSPHERE_RADIUS,
    EARTH_SEGMENTS,
    EARTH_SEGMENTS,
  );

  const atmosphereVertexShader = `
    varying vec3 vNormal;
    varying vec3 vPosition;
    void main() {
      vNormal = normalize(normalMatrix * normal);
      vPosition = (modelViewMatrix * vec4(position, 1.0)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `;

  const atmosphereFragmentShader = `
    varying vec3 vNormal;
    varying vec3 vPosition;
    void main() {
      vec3 viewDir = normalize(-vPosition);
      float fresnel = 1.0 - dot(viewDir, vNormal);
      fresnel = pow(fresnel, 3.0);
      gl_FragColor = vec4(0.4, 0.6, 1.0, fresnel * 0.10);
    }
  `;

  const atmosphereMaterial = new THREE.ShaderMaterial({
    vertexShader: atmosphereVertexShader,
    fragmentShader: atmosphereFragmentShader,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
  });

  const atmosphereMesh = new THREE.Mesh(atmosphereGeometry, atmosphereMaterial);
  atmosphereMesh.name = "atmosphere";
  group.add(atmosphereMesh);

  return { group, earthMesh, cloudMesh, atmosphereMesh };
}

/**
 * Updates Earth and cloud rotation based on simulation time delta.
 * @param earth - The Earth group returned by createEarthMesh
 * @param deltaSimSeconds - Simulation seconds elapsed since last frame
 */
export function updateEarthRotation(
  earth: EarthGroup,
  deltaSimSeconds: number,
): void {
  const rotationAngle = EARTH_ROTATION_RATE_RAD_S * deltaSimSeconds;
  earth.earthMesh.rotation.y += rotationAngle;
  earth.cloudMesh.rotation.y += rotationAngle * CLOUD_ROTATION_FACTOR;
}

/**
 * Disposes all Earth geometries and materials.
 */
export function disposeEarthMesh(earth: EarthGroup): void {
  earth.group.children.forEach((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
      const mat = child.material;
      if (mat instanceof THREE.ShaderMaterial) {
        mat.dispose();
      } else if (
        mat instanceof THREE.MeshPhongMaterial ||
        mat instanceof THREE.MeshLambertMaterial
      ) {
        if (mat.map) mat.map.dispose();
        if ("specularMap" in mat && mat.specularMap) mat.specularMap.dispose();
        if ("normalMap" in mat && mat.normalMap) mat.normalMap.dispose();
        if ("alphaMap" in mat && mat.alphaMap) mat.alphaMap.dispose();
        mat.dispose();
      }
    }
  });
}
