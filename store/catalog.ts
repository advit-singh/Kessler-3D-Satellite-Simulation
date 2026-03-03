/**
 * Catalog Store — central client-state for all tracked objects.
 * Source: docs/05-data-model.md (E-2 SatelliteRecord, E-9 SceneObjectIndex)
 *
 * WHY module-level arrays: The catalog (15k+ records) is iterated in
 * tight loops every frame. Zustand state updates trigger React renders,
 * but the actual SatelliteRecord[] lives outside Zustand to avoid
 * serialization and reference equality overhead. Zustand tracks
 * metadata (count, selection, flags) that React needs.
 */

import * as satellite from "satellite.js";
import { create } from "zustand";

import { applyFilters, DEFAULT_FILTER_STATE } from "@/store/filter";
import { deriveOrbitalElements } from "@/utils/orbital-math";

import type {
  CatalogMetadata,
  CatalogResponse,
  MeshType,
  SatelliteRecord,
  SceneObjectIndex,
  TLEObject,
} from "@/types";

/* ═══════════════════════════════════════════════════════════════════
   Module-level storage (outside Zustand for performance)
   ═══════════════════════════════════════════════════════════════════ */

/** Full catalog of satellite records. Indexed by array position. */
let catalog: SatelliteRecord[] = [];

/** O(1) lookup by NORAD ID. */
let catalogIndex: Map<number, SatelliteRecord> = new Map();

/** Maps NORAD IDs ↔ InstancedMesh indices. */
let sceneIndex: SceneObjectIndex = {
  noradToInstance: new Map(),
  instanceToNorad: { active: [], rocketBody: [], debris: [] },
};

/* ═══════════════════════════════════════════════════════════════════
   Public accessors for module-level data
   ═══════════════════════════════════════════════════════════════════ */

export function getCatalog(): SatelliteRecord[] {
  return catalog;
}

export function getCatalogIndex(): Map<number, SatelliteRecord> {
  return catalogIndex;
}

export function getSceneIndex(): SceneObjectIndex {
  return sceneIndex;
}

export function getRecordByNoradId(
  noradId: number,
): SatelliteRecord | undefined {
  return catalogIndex.get(noradId);
}

/* ═══════════════════════════════════════════════════════════════════
   Internal helpers
   ═══════════════════════════════════════════════════════════════════ */

const TLE_STALE_THRESHOLD_MS = 7 * 24 * 60 * 60 * 1000;

function determineMeshType(type: TLEObject["type"]): MeshType {
  switch (type) {
    case "PAYLOAD":
      return "active";
    case "ROCKET_BODY":
      return "rocketBody";
    case "DEBRIS":
      return "debris";
    case "UNKNOWN":
      return "debris";
    default:
      return "debris";
  }
}

function parseTleEpoch(tle1: string): Date {
  const epochYr = parseInt(tle1.substring(18, 20), 10);
  const epochDay = parseFloat(tle1.substring(20, 32));
  const fullYear = epochYr >= 57 ? 1900 + epochYr : 2000 + epochYr;
  const jan1 = new Date(Date.UTC(fullYear, 0, 1));
  return new Date(jan1.getTime() + (epochDay - 1) * 86_400_000);
}

/**
 * Builds the SceneObjectIndex from a sorted catalog.
 */
function buildSceneObjectIndex(records: SatelliteRecord[]): SceneObjectIndex {
  const noradToInstance = new Map<
    number,
    { meshType: MeshType; instanceIndex: number }
  >();
  const instanceToNorad: SceneObjectIndex["instanceToNorad"] = {
    active: [],
    rocketBody: [],
    debris: [],
  };

  let activeIdx = 0;
  let rocketIdx = 0;
  let debrisIdx = 0;

  for (const record of records) {
    let instanceIndex: number;
    switch (record.meshType) {
      case "active":
        instanceIndex = activeIdx++;
        break;
      case "rocketBody":
        instanceIndex = rocketIdx++;
        break;
      case "debris":
        instanceIndex = debrisIdx++;
        break;
      default:
        instanceIndex = debrisIdx++;
    }

    record.instanceIndex = instanceIndex;
    noradToInstance.set(record.noradId, {
      meshType: record.meshType,
      instanceIndex,
    });
    instanceToNorad[record.meshType][instanceIndex] = record.noradId;
  }

  return { noradToInstance, instanceToNorad };
}

/* ═══════════════════════════════════════════════════════════════════
   Zustand Store
   ═══════════════════════════════════════════════════════════════════ */

type CatalogStoreState = {
  /** Total object count in the loaded catalog. */
  objectCount: number;
  /** Number of currently visible objects after filtering. */
  visibleCount: number;
  /** Catalog provenance metadata. */
  metadata: CatalogMetadata | null;
  /** NORAD ID of the currently selected object, or null. */
  selectedNoradId: number | null;
  /** Whether the catalog is currently loading. */
  isLoading: boolean;
  /** Whether the catalog has been loaded at least once. */
  isLoaded: boolean;
};

type CatalogActions = {
  /**
   * Ingests a CatalogResponse from the API and builds all in-memory
   * data structures (SatelliteRecords, SceneObjectIndex, catalogIndex).
   */
  loadCatalog: (response: CatalogResponse) => void;

  /**
   * Updates the propagated positions for all objects from the worker's
   * Float32Array result. Called every propagation cycle.
   */
  updatePositions: (positions: Float32Array, epochMs: number) => void;

  /** Selects an object by NORAD ID. */
  selectObject: (noradId: number) => void;

  /** Deselects the currently selected object. */
  deselectObject: () => void;

  /** Re-applies filters and updates visible count. */
  reapplyFilters: () => void;

  /** Sets loading state. */
  setLoading: (isLoading: boolean) => void;
};

export type CatalogStore = CatalogStoreState & CatalogActions;

export const useCatalogStore = create<CatalogStore>((set) => ({
  objectCount: 0,
  visibleCount: 0,
  metadata: null,
  selectedNoradId: null,
  isLoading: false,
  isLoaded: false,

  loadCatalog: (response: CatalogResponse) => {
    const now = Date.now();
    const records: SatelliteRecord[] = [];

    for (const obj of response.objects) {
      try {
        const satrec = satellite.twoline2satrec(obj.tle1, obj.tle2);
        const tleEpoch = parseTleEpoch(obj.tle1);
        const elements = deriveOrbitalElements(obj.tle2, tleEpoch);
        const meshType = determineMeshType(obj.type);
        const isTLEStale = now - tleEpoch.getTime() > TLE_STALE_THRESHOLD_MS;

        records.push({
          noradId: obj.noradId,
          name: obj.name,
          type: obj.type,
          country: obj.country,
          launchYear: obj.launchYear,
          cosparId: obj.cosparId,
          operationalStatus: obj.operationalStatus,
          tle1: obj.tle1,
          tle2: obj.tle2,
          satrec,
          elements,
          propagatedState: null,
          meshType,
          instanceIndex: 0,
          isTLEStale,
          isDecayed: false,
          isVisible: true,
          isSelected: false,
          conjunctionSeverity: null,
        });
      } catch (err) {
        /* Skip objects that fail satrec parsing — logged for diagnostics */
        console.warn(
          JSON.stringify({
            level: "warn",
            event: "SATREC_PARSE_FAILED",
            timestamp: new Date().toISOString(),
            metadata: {
              noradId: obj.noradId,
              name: obj.name,
              error: String(err),
            },
          }),
        );
      }
    }

    /* Build index structures */
    catalog = records;
    catalogIndex = new Map(records.map((r) => [r.noradId, r]));
    sceneIndex = buildSceneObjectIndex(records);

    /* Apply default filters */
    const visibleCount = applyFilters(records, DEFAULT_FILTER_STATE);

    const meta: CatalogMetadata = {
      fetchedAt: new Date(response.metadata.fetchedAt),
      servedAt: new Date(response.metadata.servedAt),
      objectCount: records.length,
      source: response.metadata.source,
      ageSeconds: response.metadata.ageSeconds,
      isStale: response.metadata.stale,
      isDemo: response.metadata.demo,
    };

    set({
      objectCount: records.length,
      visibleCount,
      metadata: meta,
      isLoading: false,
      isLoaded: true,
    });
  },

  updatePositions: (_positions: Float32Array, _epochMs: number) => {
    /**
     * Position updates are applied directly to module-level catalog
     * and do not trigger React re-renders (intentional — 60fps updates
     * would be too frequent for React). The UI reads current position
     * from the record imperatively via getRecordByNoradId().
     *
     * The actual unpacking happens in the scene layer via
     * OrbitalObjects.applyPositions() which reads from the Float32Array
     * directly. Here we just update the metadata on SatelliteRecords
     * for the info panel and filter logic.
     */
    const posArray = _positions;
    const epochMs = _epochMs;

    for (let i = 0; i < catalog.length; i++) {
      const record = catalog[i];
      if (!record) continue;

      const xIdx = i * 3;
      const yIdx = i * 3 + 1;
      const zIdx = i * 3 + 2;
      const x = posArray[xIdx];
      const y = posArray[yIdx];
      const z = posArray[zIdx];

      /* NaN indicates decayed or failed propagation */
      if (
        x === undefined ||
        y === undefined ||
        z === undefined ||
        Number.isNaN(x) ||
        Number.isNaN(y) ||
        Number.isNaN(z)
      ) {
        record.isDecayed = true;
        continue;
      }

      /* EARTH_RADIUS_KM = 6371, scene scale: 1 unit = 6371 km */
      const EARTH_RADIUS_KM = 6371;
      const eciX = x * EARTH_RADIUS_KM;
      const eciY = y * EARTH_RADIUS_KM;
      const eciZ = z * EARTH_RADIUS_KM;
      const alt_km =
        Math.sqrt(eciX * eciX + eciY * eciY + eciZ * eciZ) - EARTH_RADIUS_KM;

      record.propagatedState = {
        epochMs,
        eciPosition: { x: eciX, y: eciY, z: eciZ },
        eciVelocity: { x: 0, y: 0, z: 0 },
        scenePosition: { x, y, z },
        altitude_km: alt_km,
        speed_km_s: 0,
        latitude_deg: 0,
        longitude_deg: 0,
      };
      record.isDecayed = false;
    }
  },

  selectObject: (noradId: number) => {
    /* Deselect previous */
    const prev = catalog.find((r) => r.isSelected);
    if (prev) prev.isSelected = false;

    /* Select new */
    const record = catalogIndex.get(noradId);
    if (record) record.isSelected = true;

    set({ selectedNoradId: noradId });
  },

  deselectObject: () => {
    const prev = catalog.find((r) => r.isSelected);
    if (prev) prev.isSelected = false;
    set({ selectedNoradId: null });
  },

  reapplyFilters: () => {
    const filterState = DEFAULT_FILTER_STATE;
    const visibleCount = applyFilters(catalog, filterState);
    set({ visibleCount });
  },

  setLoading: (isLoading: boolean) => {
    set({ isLoading });
  },
}));
