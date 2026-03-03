/**
 * SceneManager — orchestrates the Three.js scene, render loop, and
 * all scene module lifecycle.
 *
 * Source: docs/06-system-architecture.md (scene/SceneManager.ts)
 *
 * WHY a class: The render loop must maintain mutable state (camera,
 * controls, animation frame ID, timing) across frames. A class
 * provides clear ownership and cleanup via dispose().
 *
 * RENDER LOOP PERFORMANCE RULE:
 * Every operation in the rAF callback must complete in < 2ms.
 * Propagation is non-blocking (fire-and-forget to worker).
 * No synchronous computation in the render loop.
 */

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

import { useSimulationStore } from "@/store/simulation";
import {
  getCatalog,
  getSceneIndex,
  useCatalogStore,
  getRecordByNoradId,
} from "@/store/catalog";
import { useConjunctionStore } from "@/store/conjunction";
import { requestPropagation } from "@/workers/index";
import { createStarfield, disposeStarfield } from "@/scene/Starfield";
import {
  createEarthMesh,
  updateEarthRotation,
  disposeEarthMesh,
} from "@/scene/EarthMesh";
import { createSunLight, updateSunPosition } from "@/scene/SunLight";
import {
  createOrbitalObjects,
  applyPositions,
  handleRaycast,
  highlightSelected,
  disposeOrbitalObjects,
} from "@/scene/OrbitalObjects";
import {
  showOrbitRing,
  hideOrbitRing,
  updateOrbitRing,
} from "@/scene/OrbitRing";
import {
  updateConjunctionLines,
  clearConjunctionLines,
} from "@/scene/ConjunctionLines";

import type { OrbitalObjectMeshes } from "@/scene/OrbitalObjects";
import type { EarthGroup } from "@/scene/EarthMesh";
import type { SunLightGroup } from "@/scene/SunLight";
import type { MeshType } from "@/types";

/* ═══════════════════════════════════════════════════════════════════
   Constants
   ═══════════════════════════════════════════════════════════════════ */

const CAMERA_FOV = 60;
const CAMERA_NEAR = 0.01;
const CAMERA_FAR = 1000;
const INITIAL_CAMERA_POSITION = new THREE.Vector3(0, 2.5, 5.0);

const CONTROLS_DAMPING_FACTOR = 0.06;
const CONTROLS_ROTATE_SPEED = 0.5;
const CONTROLS_ZOOM_SPEED = 0.8;
const CONTROLS_MIN_DISTANCE = 1.15;
const CONTROLS_MAX_DISTANCE = 40;

const RAYCASTER_THRESHOLD = 0.008;

/** Propagation interval depends on simulation speed. */
const PROPAGATION_INTERVAL_SLOW_MS = 500;
const PROPAGATION_INTERVAL_FAST_MS = 1000;
const FAST_SPEED_THRESHOLD = 10;

/** Orbit ring and heatmap update interval in simulation seconds. */
const SCENE_UPDATE_INTERVAL_SIM_S = 10;

/** Camera tracking lerp duration per spec. */
const CAMERA_LOCK_DURATION_MS = 480;

/* ═══════════════════════════════════════════════════════════════════
   SceneManager
   ═══════════════════════════════════════════════════════════════════ */

export class SceneManager {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly scene: THREE.Scene;
  private readonly controls: OrbitControls;
  private readonly raycaster: THREE.Raycaster;
  private readonly mouse: THREE.Vector2;

  /* Scene modules */
  private starfield: THREE.Points | null = null;
  private earth: EarthGroup | null = null;
  private sunLight: SunLightGroup | null = null;
  private orbitalObjects: OrbitalObjectMeshes | null = null;

  /* Timing state */
  private animFrameId: number | null = null;
  private lastFrameTime = 0;
  private lastPropagationTime = 0;
  private lastSceneUpdateSimS = 0;
  private isPropagating = false;

  /* Camera tracking */
  private isTrackingObject = false;
  private trackStartTime = 0;
  private trackStartPos = new THREE.Vector3();
  private trackTargetPos = new THREE.Vector3();

  /* Selection state */
  private previousSelectedMeshType: MeshType | null = null;
  private previousSelectedInstanceIndex: number | null = null;

  /* First frame callback for loading screen */
  private onFirstFrame: (() => void) | null = null;
  private hasRenderedFirstFrame = false;

  constructor(canvas: HTMLCanvasElement) {
    /* Renderer per spec: docs/06-system-architecture.md */
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      logarithmicDepthBuffer: true,
      powerPreference: "high-performance",
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.9;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = false;

    /* Camera */
    this.camera = new THREE.PerspectiveCamera(
      CAMERA_FOV,
      window.innerWidth / window.innerHeight,
      CAMERA_NEAR,
      CAMERA_FAR,
    );
    this.camera.position.copy(INITIAL_CAMERA_POSITION);

    /* Scene */
    this.scene = new THREE.Scene();

    /* Controls */
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = CONTROLS_DAMPING_FACTOR;
    this.controls.rotateSpeed = CONTROLS_ROTATE_SPEED;
    this.controls.zoomSpeed = CONTROLS_ZOOM_SPEED;
    this.controls.minDistance = CONTROLS_MIN_DISTANCE;
    this.controls.maxDistance = CONTROLS_MAX_DISTANCE;

    /* Raycaster */
    this.raycaster = new THREE.Raycaster();
    this.raycaster.params.Points = { threshold: RAYCASTER_THRESHOLD };
    this.mouse = new THREE.Vector2();

    /* Canvas click handler */
    canvas.addEventListener("click", this.handleCanvasClick);

    /* Keyboard shortcuts */
    window.addEventListener("keydown", this.handleKeyDown);
  }

  /** Registers callback invoked once after first render frame. */
  setOnFirstFrame(callback: () => void): void {
    this.onFirstFrame = callback;
  }

  /**
   * Initializes all scene modules and starts the render loop.
   */
  start(): void {
    /* Create scene modules */
    this.starfield = createStarfield();
    this.scene.add(this.starfield);

    this.earth = createEarthMesh();
    this.scene.add(this.earth.group);

    this.sunLight = createSunLight();
    this.scene.add(this.sunLight.directionalLight);
    this.scene.add(this.sunLight.ambientLight);

    this.orbitalObjects = createOrbitalObjects();
    this.scene.add(this.orbitalObjects.activeMesh);
    this.scene.add(this.orbitalObjects.rocketBodyMesh);
    this.scene.add(this.orbitalObjects.debrisMesh);

    /* Start render loop */
    this.lastFrameTime = performance.now();
    this.renderLoop();
  }

  /**
   * The rAF render loop. Every operation must be < 2ms.
   */
  private renderLoop = (): void => {
    this.animFrameId = requestAnimationFrame(this.renderLoop);

    const now = performance.now();
    const deltaMs = Math.min(now - this.lastFrameTime, 100);
    this.lastFrameTime = now;

    /* 1. Tick simulation clock */
    useSimulationStore.getState().tick(deltaMs);
    const { epochMs, speed, isPlaying } = useSimulationStore.getState();

    /* 2. Update controls */
    this.controls.update();

    /* 3. Update earth rotation */
    if (this.earth) {
      const deltaSimS = (deltaMs * speed) / 1000;
      updateEarthRotation(this.earth, deltaSimS);
    }

    /* 4. Update sun position */
    if (this.sunLight) {
      updateSunPosition(this.sunLight, epochMs);
    }

    /* 5. Dispatch propagation to worker (non-blocking) */
    if (isPlaying) {
      this.maybePropagatePositions(now, epochMs, speed);
    }

    /* 6. Update orbit ring (every 10 sim seconds) */
    const currentSimS = epochMs / 1000;
    if (
      Math.abs(currentSimS - this.lastSceneUpdateSimS) >=
      SCENE_UPDATE_INTERVAL_SIM_S
    ) {
      this.lastSceneUpdateSimS = currentSimS;
      this.updateOrbitRingIfNeeded();
      this.updateConjunctionLinesIfNeeded();
    }

    /* 7. Update camera tracking */
    if (this.isTrackingObject) {
      this.updateCameraTracking(now);
    }

    /* 8. Render */
    this.renderer.render(this.scene, this.camera);

    /* 9. First frame notification */
    if (!this.hasRenderedFirstFrame) {
      this.hasRenderedFirstFrame = true;
      this.onFirstFrame?.();
    }
  };

  /**
   * Dispatches a propagation request to the worker if enough time
   * has elapsed since the last request.
   *
   * WHY time-gated: At 1× speed, position changes are imperceptible
   * at 60fps. We propagate at 500ms intervals for slow speeds and
   * 1000ms for fast speeds (10×+). At 1000×+, we propagate every frame.
   */
  private maybePropagatePositions(
    nowMs: number,
    epochMs: number,
    speed: number,
  ): void {
    if (this.isPropagating) return;

    const absSpeed = Math.abs(speed);
    let interval: number;

    if (absSpeed >= 1000) {
      interval = 0;
    } else if (absSpeed >= FAST_SPEED_THRESHOLD) {
      interval = PROPAGATION_INTERVAL_FAST_MS;
    } else {
      interval = PROPAGATION_INTERVAL_SLOW_MS;
    }

    if (nowMs - this.lastPropagationTime < interval) return;

    this.lastPropagationTime = nowMs;
    this.isPropagating = true;

    const catalog = getCatalog();
    if (catalog.length === 0) {
      this.isPropagating = false;
      return;
    }

    const tles = catalog.map((r) => ({
      tle1: r.tle1,
      tle2: r.tle2,
      noradId: r.noradId,
    }));

    /* Fire-and-forget — never blocks the rAF loop */
    requestPropagation({ type: "PROPAGATE_BATCH", tles, epochMs })
      .then((response) => {
        if (response.type === "POSITIONS") {
          /* Update store metadata */
          useCatalogStore
            .getState()
            .updatePositions(response.positions, response.epochMs);

          /* Apply to InstancedMesh */
          if (this.orbitalObjects) {
            const sceneIndex = getSceneIndex();
            applyPositions(
              this.orbitalObjects,
              response.positions,
              sceneIndex,
              catalog,
            );
          }
        }
      })
      .catch((err) => {
        console.error(
          JSON.stringify({
            level: "error",
            event: "PROPAGATION_FAILED",
            timestamp: new Date().toISOString(),
            metadata: { error: String(err) },
          }),
        );
      })
      .finally(() => {
        this.isPropagating = false;
      });
  }

  /**
   * Updates the orbit ring for the currently selected object.
   */
  private updateOrbitRingIfNeeded(): void {
    const selectedId = useCatalogStore.getState().selectedNoradId;
    if (selectedId === null) return;

    const record = getRecordByNoradId(selectedId);
    if (!record) return;

    updateOrbitRing(this.scene, record.elements);
  }

  /**
   * Updates conjunction visualization lines from the conjunction store.
   */
  private updateConjunctionLinesIfNeeded(): void {
    const { events, status } = useConjunctionStore.getState();
    if (status !== "complete" || events.length === 0) return;

    updateConjunctionLines(this.scene, events);
  }

  /**
   * Updates camera position when tracking a selected object.
   *
   * WHY lerp: Smooth camera transition to tracked object looks
   * professional and maintains spatial awareness. Jump-cuts are
   * disorienting when objects are far apart.
   */
  private updateCameraTracking(nowMs: number): void {
    const selectedId = useCatalogStore.getState().selectedNoradId;
    if (selectedId === null) {
      this.isTrackingObject = false;
      return;
    }

    const record = getRecordByNoradId(selectedId);
    if (!record?.propagatedState) return;

    /* Target: slightly behind and above the object */
    const pos = record.propagatedState.scenePosition;
    this.trackTargetPos.set(pos.x, pos.y, pos.z);

    /* Compute lerp progress */
    const elapsed = nowMs - this.trackStartTime;
    const t = Math.min(elapsed / CAMERA_LOCK_DURATION_MS, 1);

    /* Ease-space curve: cubic-bezier(0.16, 1, 0.3, 1) approximated */
    const easedT = 1 - Math.pow(1 - t, 3);

    /* Lerp controls target toward object */
    this.controls.target.lerpVectors(
      this.trackStartPos,
      this.trackTargetPos,
      easedT,
    );

    if (t >= 1) {
      /* After initial transition, continuously track */
      this.controls.target.copy(this.trackTargetPos);
    }
  }

  /**
   * Initiates camera tracking for the currently selected object.
   */
  trackSelectedObject(): void {
    const selectedId = useCatalogStore.getState().selectedNoradId;
    if (selectedId === null) return;

    const record = getRecordByNoradId(selectedId);
    if (!record?.propagatedState) return;

    this.isTrackingObject = true;
    this.trackStartTime = performance.now();
    this.trackStartPos.copy(this.controls.target);
    this.trackTargetPos.set(
      record.propagatedState.scenePosition.x,
      record.propagatedState.scenePosition.y,
      record.propagatedState.scenePosition.z,
    );
  }

  /**
   * Stops camera tracking.
   */
  stopTracking(): void {
    this.isTrackingObject = false;
  }

  /**
   * Canvas click handler — performs raycasting for object selection.
   */
  private handleCanvasClick = (event: MouseEvent): void => {
    if (!this.orbitalObjects) return;

    /* Normalize mouse position to NDC [-1, 1] */
    this.mouse.set(
      (event.clientX / window.innerWidth) * 2 - 1,
      -(event.clientY / window.innerHeight) * 2 + 1,
    );

    this.raycaster.setFromCamera(this.mouse, this.camera);

    const sceneIndex = getSceneIndex();
    const hit = handleRaycast(this.orbitalObjects, this.raycaster, sceneIndex);

    if (hit) {
      /* Update selection in catalog store */
      useCatalogStore.getState().selectObject(hit.noradId);

      /* Update visual highlight */
      highlightSelected(
        this.orbitalObjects,
        hit.meshType,
        hit.instanceIndex,
        this.previousSelectedMeshType,
        this.previousSelectedInstanceIndex,
      );
      this.previousSelectedMeshType = hit.meshType;
      this.previousSelectedInstanceIndex = hit.instanceIndex;

      /* Show orbit ring */
      const record = getRecordByNoradId(hit.noradId);
      if (record) {
        showOrbitRing(this.scene, record.elements);
      }
    } else {
      /* Clicked empty space — deselect */
      useCatalogStore.getState().deselectObject();

      /* Reset highlight */
      if (this.orbitalObjects) {
        highlightSelected(
          this.orbitalObjects,
          null,
          null,
          this.previousSelectedMeshType,
          this.previousSelectedInstanceIndex,
        );
      }
      this.previousSelectedMeshType = null;
      this.previousSelectedInstanceIndex = null;

      /* Hide orbit ring */
      hideOrbitRing(this.scene);

      /* Stop tracking */
      this.stopTracking();
    }
  };

  /**
   * Keyboard shortcut handler.
   *
   * Keys per spec docs/03-feature-inventory.md:
   *   R   — Reset camera to default position
   *   F   — Focus/track selected object
   *   Space — Toggle play/pause
   *   [   — Decrease speed
   *   ]   — Increase speed
   *   Escape — Deselect / close panels
   *   H   — Toggle heatmap
   */
  private handleKeyDown = (event: KeyboardEvent): void => {
    /* Ignore when typing in an input */
    const target = event.target as HTMLElement | null;
    if (target?.tagName === "INPUT" || target?.tagName === "TEXTAREA") return;

    const sim = useSimulationStore.getState();

    switch (event.key) {
      case "r":
      case "R":
        this.resetCamera();
        break;

      case "f":
      case "F":
        this.trackSelectedObject();
        break;

      case " ":
        event.preventDefault();
        sim.togglePlayback();
        break;

      case "[":
        sim.speedDown();
        break;

      case "]":
        sim.speedUp();
        break;

      case "Escape":
        useCatalogStore.getState().deselectObject();
        hideOrbitRing(this.scene);
        this.stopTracking();
        if (this.orbitalObjects) {
          highlightSelected(
            this.orbitalObjects,
            null,
            null,
            this.previousSelectedMeshType,
            this.previousSelectedInstanceIndex,
          );
        }
        this.previousSelectedMeshType = null;
        this.previousSelectedInstanceIndex = null;
        break;
    }
  };

  /**
   * Resets camera to the initial default position.
   */
  resetCamera(): void {
    this.camera.position.copy(INITIAL_CAMERA_POSITION);
    this.controls.target.set(0, 0, 0);
    this.stopTracking();
  }

  /**
   * Handles window resize events.
   */
  handleResize(width: number, height: number): void {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  /**
   * Handles WebGL context restoration.
   * Re-initializes the renderer state after context loss.
   */
  handleContextRestored(): void {
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.9;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  }

  /**
   * Returns the Three.js scene for external module access.
   */
  getScene(): THREE.Scene {
    return this.scene;
  }

  /**
   * Returns the orbital object meshes for external updates.
   */
  getOrbitalObjects(): OrbitalObjectMeshes | null {
    return this.orbitalObjects;
  }

  /**
   * Cleans up all scene resources and stops the render loop.
   * Called when the React component unmounts.
   */
  dispose(): void {
    /* Stop render loop */
    if (this.animFrameId !== null) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }

    /* Remove event listeners */
    this.renderer.domElement.removeEventListener(
      "click",
      this.handleCanvasClick,
    );
    window.removeEventListener("keydown", this.handleKeyDown);

    /* Dispose scene modules */
    if (this.starfield) {
      disposeStarfield(this.starfield);
      this.scene.remove(this.starfield);
    }

    if (this.earth) {
      disposeEarthMesh(this.earth);
      this.scene.remove(this.earth.group);
    }

    if (this.orbitalObjects) {
      disposeOrbitalObjects(this.orbitalObjects);
      this.scene.remove(this.orbitalObjects.activeMesh);
      this.scene.remove(this.orbitalObjects.rocketBodyMesh);
      this.scene.remove(this.orbitalObjects.debrisMesh);
    }

    /* Dispose orbit ring and conjunction lines */
    hideOrbitRing(this.scene);
    clearConjunctionLines(this.scene);

    /* Dispose controls */
    this.controls.dispose();

    /* Dispose renderer */
    this.renderer.dispose();
  }
}
