/**
 * Kessler — Shared TypeScript Types
 * Source of truth: docs/05-data-model.md
 *
 * All shared types are defined here and re-exported.
 * Components, stores, workers, and utilities import from '@/types'.
 */

import type { SatRec } from "satellite.js";

/* ═══════════════════════════════════════════════════════════════════
   OBJECT CLASSIFICATION (as const — no enums)
   ═══════════════════════════════════════════════════════════════════ */

export const OBJECT_TYPES = {
  PAYLOAD: "PAYLOAD",
  ROCKET_BODY: "ROCKET_BODY",
  DEBRIS: "DEBRIS",
  UNKNOWN: "UNKNOWN",
} as const;

export type ObjectType = (typeof OBJECT_TYPES)[keyof typeof OBJECT_TYPES];

export const OPERATIONAL_STATUSES = {
  OPERATIONAL: "OPERATIONAL",
  NON_OPERATIONAL: "NON-OPERATIONAL",
  PARTIALLY_OPERATIONAL: "PARTIALLY_OPERATIONAL",
  STANDBY: "STANDBY",
  UNKNOWN: "UNKNOWN",
} as const;

export type OperationalStatus =
  | "OPERATIONAL"
  | "NON-OPERATIONAL"
  | "PARTIALLY_OPERATIONAL"
  | "STANDBY"
  | "UNKNOWN";

export const ORBITAL_REGIMES = {
  LEO: "LEO",
  MEO: "MEO",
  GEO: "GEO",
  HEO: "HEO",
} as const;

export type OrbitalRegime =
  (typeof ORBITAL_REGIMES)[keyof typeof ORBITAL_REGIMES];

export const CONJUNCTION_SEVERITIES = {
  CRITICAL: "CRITICAL",
  HIGH: "HIGH",
  MODERATE: "MODERATE",
  LOW: "LOW",
} as const;

export type ConjunctionSeverity =
  (typeof CONJUNCTION_SEVERITIES)[keyof typeof CONJUNCTION_SEVERITIES];

export type MeshType = "active" | "rocketBody" | "debris";

export type DataSource = "CELESTRAK" | "CACHE" | "DEMO";

/* ═══════════════════════════════════════════════════════════════════
   E-1 — TLEObject (Server + Client)
   ═══════════════════════════════════════════════════════════════════ */

export type TLEObject = {
  noradId: number;
  name: string;
  tle1: string;
  tle2: string;
  type: ObjectType;
  country: string;
  launchYear: number;
  cosparId: string;
  operationalStatus: OperationalStatus;
};

/* ═══════════════════════════════════════════════════════════════════
   E-3 — PropagatedState
   ═══════════════════════════════════════════════════════════════════ */

export type EciPosition = { x: number; y: number; z: number };
export type EciVelocity = { x: number; y: number; z: number };
export type ScenePosition = { x: number; y: number; z: number };

export type PropagatedState = {
  epochMs: number;
  eciPosition: EciPosition;
  eciVelocity: EciVelocity;
  scenePosition: ScenePosition;
  altitude_km: number;
  speed_km_s: number;
  latitude_deg: number;
  longitude_deg: number;
};

/* ═══════════════════════════════════════════════════════════════════
   E-4 — OrbitalElements
   ═══════════════════════════════════════════════════════════════════ */

export type OrbitalElements = {
  semiMajorAxis_km: number;
  eccentricity: number;
  inclination_deg: number;
  raan_deg: number;
  argumentOfPerigee_deg: number;
  meanAnomaly_deg: number;
  meanMotion_rev_per_day: number;
  orbitalPeriod_min: number;
  apogee_km: number;
  perigee_km: number;
  tleEpoch: Date;
};

/* ═══════════════════════════════════════════════════════════════════
   E-2 — SatelliteRecord (Client)
   ═══════════════════════════════════════════════════════════════════ */

export type SatelliteRecord = {
  noradId: number;
  name: string;
  type: ObjectType;
  country: string;
  launchYear: number;
  cosparId: string;
  operationalStatus: OperationalStatus;
  tle1: string;
  tle2: string;
  satrec: SatRec;
  elements: OrbitalElements;
  propagatedState: PropagatedState | null;
  meshType: MeshType;
  instanceIndex: number;
  isTLEStale: boolean;
  isDecayed: boolean;
  isVisible: boolean;
  isSelected: boolean;
  conjunctionSeverity: ConjunctionSeverity | null;
};

/* ═══════════════════════════════════════════════════════════════════
   E-5 — ConjunctionEvent
   ═══════════════════════════════════════════════════════════════════ */

export type ConjunctionParticipant = {
  noradId: number;
  name: string;
  type: ObjectType;
  country: string;
  operationalStatus: OperationalStatus;
};

export type ConjunctionEvent = {
  id: string;
  objectA: ConjunctionParticipant;
  objectB: ConjunctionParticipant;
  missDistance_km: number;
  relativeVelocity_km_s: number;
  closestApproachEpochMs: number;
  timeToEvent_s: number;
  score: number;
  severity: ConjunctionSeverity;
  positionA: [number, number, number];
  positionB: [number, number, number];
  midpoint: [number, number, number];
};

/* ═══════════════════════════════════════════════════════════════════
   E-6 — FilterState
   ═══════════════════════════════════════════════════════════════════ */

export type FilterState = {
  showPayloads: boolean;
  showRocketBodies: boolean;
  showDebris: boolean;
  countries: Set<string>;
  altitudeMin_km: number;
  altitudeMax_km: number;
  showLEO: boolean;
  showMEO: boolean;
  showGEO: boolean;
  showHEO: boolean;
  showOperational: boolean;
  showNonOperational: boolean;
  showPartiallyOperational: boolean;
  showUnknownStatus: boolean;
  launchYearMin: number;
  launchYearMax: number;
};

/* ═══════════════════════════════════════════════════════════════════
   E-7 — SimulationState
   ═══════════════════════════════════════════════════════════════════ */

export type SimulationState = {
  epochMs: number;
  speedIndex: number;
  speed: number;
  isPlaying: boolean;
  isLive: boolean;
  minEpochMs: number;
  maxEpochMs: number;
};

export const SPEED_STEPS: readonly number[] = [
  0, 0.1, 1, 10, 100, 1000, 10000, -10000,
] as const;
export const DEFAULT_SPEED_INDEX = 2;

/* ═══════════════════════════════════════════════════════════════════
   E-8 — CatalogMetadata
   ═══════════════════════════════════════════════════════════════════ */

export type CatalogMetadata = {
  fetchedAt: Date;
  servedAt: Date;
  objectCount: number;
  source: DataSource;
  ageSeconds: number;
  isStale: boolean;
  isDemo: boolean;
};

/* ═══════════════════════════════════════════════════════════════════
   E-9 — SceneObjectIndex
   ═══════════════════════════════════════════════════════════════════ */

export type SceneObjectIndex = {
  noradToInstance: Map<number, { meshType: MeshType; instanceIndex: number }>;
  instanceToNorad: {
    active: number[];
    rocketBody: number[];
    debris: number[];
  };
};

/* ═══════════════════════════════════════════════════════════════════
   API Response Types
   ═══════════════════════════════════════════════════════════════════ */

export type CatalogResponseMetadata = {
  fetchedAt: string;
  servedAt: string;
  objectCount: number;
  source: DataSource;
  ageSeconds: number;
  stale: boolean;
  demo: boolean;
};

export type CatalogResponse = {
  metadata: CatalogResponseMetadata;
  objects: TLEObject[];
};

export type SingleObjectResponse = {
  object: TLEObject;
  metadata: {
    fetchedAt: string;
    source: DataSource;
    ageSeconds: number;
  };
};

export type RefreshResponse = {
  refreshed: boolean;
  objectCount: number;
  durationMs: number;
  fetchedAt: string;
  warnings?: string[];
  groups: Record<string, { objectCount: number; ageSeconds: number }>;
};

export type HealthStatus = "healthy" | "degraded" | "unhealthy";

export type HealthResponse = {
  status: HealthStatus;
  timestamp: string;
  version: string;
  checks: {
    redis: { status: HealthStatus; latencyMs: number };
    tleCatalog: {
      status: HealthStatus;
      ageSeconds: number;
      objectCount: number;
    };
  };
};

export type ApiError = {
  error: {
    code: string;
    message: string;
    retryable: boolean;
    timestamp: string;
  };
};

/* ═══════════════════════════════════════════════════════════════════
   Worker Message Types (Discriminated Unions)
   ═══════════════════════════════════════════════════════════════════ */

export type PropagationWorkerRequest = {
  type: "PROPAGATE_BATCH";
  tles: Array<{ tle1: string; tle2: string; noradId: number }>;
  epochMs: number;
};

export type PropagationWorkerResponse =
  | { type: "POSITIONS"; positions: Float32Array; epochMs: number }
  | { type: "ERROR"; message: string };

export type ConjunctionWorkerRequest = {
  type: "START_SCAN";
  tles: Array<{
    tle1: string;
    tle2: string;
    noradId: number;
    name: string;
    objectType: ObjectType;
    country: string;
    operationalStatus: OperationalStatus;
    cosparId: string;
  }>;
  startEpochMs: number;
  durationHours: number;
};

export type ConjunctionWorkerResponse =
  | { type: "PROGRESS"; progress: number }
  | {
      type: "SCAN_COMPLETE";
      events: ConjunctionEvent[];
      durationMs: number;
      objectsScanned: number;
    }
  | { type: "ERROR"; message: string };

/* ═══════════════════════════════════════════════════════════════════
   Conjunction Store
   ═══════════════════════════════════════════════════════════════════ */

export type ConjunctionStoreState = {
  events: ConjunctionEvent[];
  scanEpochMs: number;
  scanDurationMs: number;
  objectsScanned: number;
  status: "idle" | "scanning" | "complete" | "error";
  progress: number;
};
