/**
 * Conjunction Detection Web Worker
 * Source: docs/03-feature-inventory.md (F-06 Conjunction Detection Engine)
 *
 * Algorithm phases:
 *   1. Forward propagation to 6 epochs (T+0, +6h, +12h, +24h, +48h, +72h)
 *   2. Spatial grid partitioning (50km altitude bands, 8×8 angular cells for LEO)
 *   3. Closest approach computation for candidate pairs
 *   4. Severity scoring and sorting
 *
 * PROTOCOL:
 *   Main → Worker: START_SCAN { tles[], startEpochMs, durationHours }
 *   Worker → Main: PROGRESS { progress: 0–100 }
 *   Worker → Main: SCAN_COMPLETE { events[], durationMs, objectsScanned }
 *   Worker → Main: ERROR { message }
 */

import * as satellite from "satellite.js";

import type {
  ConjunctionEvent,
  ConjunctionParticipant,
  ConjunctionSeverity,
  ConjunctionWorkerRequest,
  ConjunctionWorkerResponse,
  ObjectType,
  OperationalStatus,
} from "@/types";

const EARTH_RADIUS_KM = 6371;
const PROXIMITY_THRESHOLD_KM = 10;
const MAX_EVENTS = 500;
const ALTITUDE_BAND_KM = 50;
const LEO_CEILING_KM = 2000;
const ANGULAR_GRID_SIZE = 8;

/** Mass proxy for severity scoring per spec */
const MASS_PROXY: Record<string, number> = {
  PAYLOAD: 3,
  ROCKET_BODY: 2,
  DEBRIS: 1,
  UNKNOWN: 1,
};

/**
 * Maximum observed raw score — used for normalization.
 * Calibrated empirically for typical LEO conjunctions.
 */
const MAX_OBSERVED_SCORE = 50;

type ObjectEntry = {
  index: number;
  noradId: number;
  name: string;
  objectType: ObjectType;
  country: string;
  operationalStatus: OperationalStatus;
  cosparId: string;
  tle1: string;
  tle2: string;
  satrec: satellite.SatRec;
};

type EpochPositions = {
  epochMs: number;
  /** Flat Float32Array [x0,y0,z0, x1,y1,z1, ...] in km (ECI). */
  positions: Float32Array;
  /** Flat Float32Array [vx0,vy0,vz0, ...] in km/s (ECI). */
  velocities: Float32Array;
  /** Per-object altitude in km. */
  altitudes: Float32Array;
};

function postProgress(progress: number): void {
  const msg: ConjunctionWorkerResponse = { type: "PROGRESS", progress };
  (self as unknown as Worker).postMessage(msg);
}

/* ═══════════════════════════════════════════════════════════════════
   Phase 1 — Forward Propagation
   ═══════════════════════════════════════════════════════════════════ */

function propagateToEpochs(
  objects: ObjectEntry[],
  startEpochMs: number,
  durationHours: number,
): EpochPositions[] {
  /** 6 epochs spread over the scan window */
  const epochOffsets_h = [0, 6, 12, 24, 48, Math.min(72, durationHours)];
  const count = objects.length;
  const results: EpochPositions[] = [];

  for (let e = 0; e < epochOffsets_h.length; e++) {
    const offset_h = epochOffsets_h[e];
    if (offset_h === undefined) continue;
    const epochMs = startEpochMs + offset_h * 3_600_000;
    const date = new Date(epochMs);

    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const altitudes = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const obj = objects[i];
      if (!obj) continue;

      try {
        const result = satellite.propagate(obj.satrec, date);
        if (typeof result.position === "boolean" || !result.position) {
          positions[i * 3] = NaN;
          altitudes[i] = NaN;
          continue;
        }

        const pos = result.position as { x: number; y: number; z: number };
        const vel =
          typeof result.velocity === "boolean" || !result.velocity
            ? { x: 0, y: 0, z: 0 }
            : (result.velocity as { x: number; y: number; z: number });

        if (
          !Number.isFinite(pos.x) ||
          !Number.isFinite(pos.y) ||
          !Number.isFinite(pos.z)
        ) {
          positions[i * 3] = NaN;
          altitudes[i] = NaN;
          continue;
        }

        positions[i * 3] = pos.x;
        positions[i * 3 + 1] = pos.y;
        positions[i * 3 + 2] = pos.z;
        velocities[i * 3] = vel.x;
        velocities[i * 3 + 1] = vel.y;
        velocities[i * 3 + 2] = vel.z;
        altitudes[i] =
          Math.sqrt(pos.x ** 2 + pos.y ** 2 + pos.z ** 2) - EARTH_RADIUS_KM;
      } catch {
        positions[i * 3] = NaN;
        altitudes[i] = NaN;
      }
    }

    results.push({ epochMs, positions, velocities, altitudes });

    /* Report progress: Phase 1 = 0–40% */
    postProgress(Math.round((e / epochOffsets_h.length) * 40));
  }

  return results;
}

/* ═══════════════════════════════════════════════════════════════════
   Phase 2 — Spatial Grid Partitioning
   ═══════════════════════════════════════════════════════════════════ */

function computeCellId(
  alt_km: number,
  x: number,
  y: number,
  z: number,
): string {
  const altBand = Math.floor(alt_km / ALTITUDE_BAND_KM);

  if (alt_km < LEO_CEILING_KM) {
    /* LEO: further subdivide by angular position */
    const theta = Math.atan2(y, x) + Math.PI;
    const phi = Math.acos(z / Math.sqrt(x * x + y * y + z * z));
    const thetaCell =
      Math.floor((theta / (2 * Math.PI)) * ANGULAR_GRID_SIZE) %
      ANGULAR_GRID_SIZE;
    const phiCell =
      Math.floor((phi / Math.PI) * ANGULAR_GRID_SIZE) % ANGULAR_GRID_SIZE;
    return `${altBand}:${thetaCell}:${phiCell}`;
  }

  /* MEO/GEO: single cell per altitude band */
  return `${altBand}`;
}

function findCandidatePairs(
  objects: ObjectEntry[],
  epochPositions: EpochPositions[],
): Set<string> {
  const candidatePairs = new Set<string>();
  const count = objects.length;

  for (const epoch of epochPositions) {
    /* Build spatial grid for this epoch */
    const grid = new Map<string, number[]>();

    for (let i = 0; i < count; i++) {
      const x = epoch.positions[i * 3];
      const alt = epoch.altitudes[i];
      if (
        x === undefined ||
        alt === undefined ||
        Number.isNaN(x) ||
        Number.isNaN(alt)
      )
        continue;

      const y = epoch.positions[i * 3 + 1] ?? 0;
      const z = epoch.positions[i * 3 + 2] ?? 0;
      const cellId = computeCellId(alt, x, y, z);

      let cell = grid.get(cellId);
      if (!cell) {
        cell = [];
        grid.set(cellId, cell);
      }
      cell.push(i);
    }

    /* Generate pairs from co-located objects */
    for (const [, indices] of grid) {
      if (indices.length < 2) continue;
      for (let a = 0; a < indices.length; a++) {
        for (let b = a + 1; b < indices.length; b++) {
          const idxA = indices[a];
          const idxB = indices[b];
          if (idxA === undefined || idxB === undefined) continue;

          /* Canonical pair key (smaller index first) */
          const key = idxA < idxB ? `${idxA}:${idxB}` : `${idxB}:${idxA}`;
          candidatePairs.add(key);
        }
      }
    }
  }

  postProgress(60);
  return candidatePairs;
}

/* ═══════════════════════════════════════════════════════════════════
   Phase 3 — Closest Approach Computation
   ═══════════════════════════════════════════════════════════════════ */

function computeDistance(
  positions: Float32Array,
  idxA: number,
  idxB: number,
): number {
  const ax = positions[idxA * 3] ?? 0;
  const ay = positions[idxA * 3 + 1] ?? 0;
  const az = positions[idxA * 3 + 2] ?? 0;
  const bx = positions[idxB * 3] ?? 0;
  const by = positions[idxB * 3 + 1] ?? 0;
  const bz = positions[idxB * 3 + 2] ?? 0;
  const dx = ax - bx;
  const dy = ay - by;
  const dz = az - bz;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

function computeRelativeVelocity(
  velocities: Float32Array,
  idxA: number,
  idxB: number,
): number {
  const avx = velocities[idxA * 3] ?? 0;
  const avy = velocities[idxA * 3 + 1] ?? 0;
  const avz = velocities[idxA * 3 + 2] ?? 0;
  const bvx = velocities[idxB * 3] ?? 0;
  const bvy = velocities[idxB * 3 + 1] ?? 0;
  const bvz = velocities[idxB * 3 + 2] ?? 0;
  const dvx = avx - bvx;
  const dvy = avy - bvy;
  const dvz = avz - bvz;
  return Math.sqrt(dvx * dvx + dvy * dvy + dvz * dvz);
}

type RawEvent = {
  idxA: number;
  idxB: number;
  missDistance_km: number;
  relVel_km_s: number;
  closestApproachEpochMs: number;
  posA: [number, number, number];
  posB: [number, number, number];
};

function findClosestApproaches(
  objects: ObjectEntry[],
  epochPositions: EpochPositions[],
  candidatePairs: Set<string>,
): RawEvent[] {
  const events: RawEvent[] = [];
  const pairsArray = Array.from(candidatePairs);
  let processedCount = 0;

  for (const pairKey of pairsArray) {
    const [aStr, bStr] = pairKey.split(":");
    const idxA = parseInt(aStr ?? "0", 10);
    const idxB = parseInt(bStr ?? "0", 10);

    /* Co-orbital filter: skip pairs from same launch (same COSPAR prefix) */
    const objA = objects[idxA];
    const objB = objects[idxB];
    if (objA && objB) {
      const prefixA = objA.cosparId.substring(0, 8);
      const prefixB = objB.cosparId.substring(0, 8);
      if (prefixA.length > 0 && prefixA === prefixB) continue;
    }

    /* Find minimum distance across all epochs */
    let minDist = Infinity;
    let minEpochIdx = 0;

    for (let e = 0; e < epochPositions.length; e++) {
      const epoch = epochPositions[e];
      if (!epoch) continue;

      const posA_x = epoch.positions[idxA * 3];
      const posB_x = epoch.positions[idxB * 3];
      if (posA_x === undefined || posB_x === undefined) continue;
      if (Number.isNaN(posA_x) || Number.isNaN(posB_x)) continue;

      const dist = computeDistance(epoch.positions, idxA, idxB);
      if (dist < minDist) {
        minDist = dist;
        minEpochIdx = e;
      }
    }

    /* Check proximity threshold */
    if (minDist < PROXIMITY_THRESHOLD_KM) {
      const closestEpoch = epochPositions[minEpochIdx];
      if (!closestEpoch) continue;

      const relVel = computeRelativeVelocity(
        closestEpoch.velocities,
        idxA,
        idxB,
      );

      const posAx = closestEpoch.positions[idxA * 3] ?? 0;
      const posAy = closestEpoch.positions[idxA * 3 + 1] ?? 0;
      const posAz = closestEpoch.positions[idxA * 3 + 2] ?? 0;
      const posBx = closestEpoch.positions[idxB * 3] ?? 0;
      const posBy = closestEpoch.positions[idxB * 3 + 1] ?? 0;
      const posBz = closestEpoch.positions[idxB * 3 + 2] ?? 0;

      events.push({
        idxA,
        idxB,
        missDistance_km: minDist,
        relVel_km_s: relVel,
        closestApproachEpochMs: closestEpoch.epochMs,
        posA: [
          posAx / EARTH_RADIUS_KM,
          posAy / EARTH_RADIUS_KM,
          posAz / EARTH_RADIUS_KM,
        ],
        posB: [
          posBx / EARTH_RADIUS_KM,
          posBy / EARTH_RADIUS_KM,
          posBz / EARTH_RADIUS_KM,
        ],
      });
    }

    processedCount++;
    /* Report progress: Phase 3 = 60–90% */
    if (processedCount % 1000 === 0) {
      postProgress(60 + Math.round((processedCount / pairsArray.length) * 30));
    }
  }

  return events;
}

/* ═══════════════════════════════════════════════════════════════════
   Phase 4 — Severity Scoring
   ═══════════════════════════════════════════════════════════════════ */

function scoreSeverity(score: number): ConjunctionSeverity {
  if (score >= 80) return "CRITICAL";
  if (score >= 50) return "HIGH";
  if (score >= 20) return "MODERATE";
  return "LOW";
}

function buildConjunctionEvents(
  objects: ObjectEntry[],
  rawEvents: RawEvent[],
  startEpochMs: number,
): ConjunctionEvent[] {
  const results: ConjunctionEvent[] = [];

  for (const raw of rawEvents) {
    const objA = objects[raw.idxA];
    const objB = objects[raw.idxB];
    if (!objA || !objB) continue;

    const massProxyA = MASS_PROXY[objA.objectType] ?? 1;
    const massProxyB = MASS_PROXY[objB.objectType] ?? 1;
    const distSq = raw.missDistance_km ** 2;
    /* Guard against division by zero */
    const safeDist = distSq > 0.001 ? distSq : 0.001;
    const rawScore = ((massProxyA + massProxyB) * raw.relVel_km_s) / safeDist;
    const normalizedScore = Math.min(
      100,
      Math.max(0, (rawScore / MAX_OBSERVED_SCORE) * 100),
    );
    const severity = scoreSeverity(normalizedScore);

    const participantA: ConjunctionParticipant = {
      noradId: objA.noradId,
      name: objA.name,
      type: objA.objectType,
      country: objA.country,
      operationalStatus: objA.operationalStatus,
    };

    const participantB: ConjunctionParticipant = {
      noradId: objB.noradId,
      name: objB.name,
      type: objB.objectType,
      country: objB.country,
      operationalStatus: objB.operationalStatus,
    };

    const midpoint: [number, number, number] = [
      (raw.posA[0] + raw.posB[0]) / 2,
      (raw.posA[1] + raw.posB[1]) / 2,
      (raw.posA[2] + raw.posB[2]) / 2,
    ];

    const timeToEvent_s = Math.max(
      0,
      (raw.closestApproachEpochMs - startEpochMs) / 1000,
    );

    results.push({
      id: `${objA.noradId}-${objB.noradId}-${raw.closestApproachEpochMs}`,
      objectA: participantA,
      objectB: participantB,
      missDistance_km: raw.missDistance_km,
      relativeVelocity_km_s: raw.relVel_km_s,
      closestApproachEpochMs: raw.closestApproachEpochMs,
      timeToEvent_s,
      score: Math.round(normalizedScore * 10) / 10,
      severity,
      positionA: raw.posA,
      positionB: raw.posB,
      midpoint,
    });
  }

  /* Sort by score descending, cap at MAX_EVENTS */
  results.sort((a, b) => b.score - a.score);
  return results.slice(0, MAX_EVENTS);
}

/* ═══════════════════════════════════════════════════════════════════
   Main scan orchestrator
   ═══════════════════════════════════════════════════════════════════ */

function runScan(request: ConjunctionWorkerRequest): void {
  const startTime = performance.now();

  /* Parse all TLEs into satellite records */
  const objects: ObjectEntry[] = [];
  for (let i = 0; i < request.tles.length; i++) {
    const tle = request.tles[i];
    if (!tle) continue;

    try {
      const satrec = satellite.twoline2satrec(tle.tle1, tle.tle2);
      objects.push({
        index: i,
        noradId: tle.noradId,
        name: tle.name,
        objectType: tle.objectType,
        country: tle.country,
        operationalStatus: tle.operationalStatus,
        cosparId: tle.cosparId,
        tle1: tle.tle1,
        tle2: tle.tle2,
        satrec,
      });
    } catch {
      /* Skip invalid TLEs */
    }
  }

  /* Phase 1: Forward propagation */
  const epochPositions = propagateToEpochs(
    objects,
    request.startEpochMs,
    request.durationHours,
  );

  /* Phase 2: Spatial partitioning */
  const candidatePairs = findCandidatePairs(objects, epochPositions);
  postProgress(60);

  /* Phase 3: Closest approach computation */
  const rawEvents = findClosestApproaches(
    objects,
    epochPositions,
    candidatePairs,
  );
  postProgress(90);

  /* Phase 4: Severity scoring */
  const events = buildConjunctionEvents(
    objects,
    rawEvents,
    request.startEpochMs,
  );
  const durationMs = Math.round(performance.now() - startTime);

  postProgress(100);

  const response: ConjunctionWorkerResponse = {
    type: "SCAN_COMPLETE",
    events,
    durationMs,
    objectsScanned: objects.length,
  };
  (self as unknown as Worker).postMessage(response);
}

/* ═══════════════════════════════════════════════════════════════════
   Worker message handler
   ═══════════════════════════════════════════════════════════════════ */

self.onmessage = (event: MessageEvent<ConjunctionWorkerRequest>) => {
  const request = event.data;

  try {
    if (request.type === "START_SCAN") {
      runScan(request);
    }
  } catch (err) {
    const errorResponse: ConjunctionWorkerResponse = {
      type: "ERROR",
      message: `Conjunction worker error: ${String(err)}`,
    };
    (self as unknown as Worker).postMessage(errorResponse);
  }
};
