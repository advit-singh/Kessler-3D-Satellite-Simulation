# Kessler — Data Model Specification
**Version:** 1.0.0
**Status:** Authoritative
**Last Updated:** 2026-03-02
**Depends On:** 03-feature-inventory.md, 04-api-contract.md

---

## Overview

Kessler has no persistent database. All data lives in one of three layers:

1. **Server-side cache** — Redis (Upstash) storing serialized TLE catalog JSON
2. **Client-side memory** — TypeScript objects and typed arrays held in the
   browser tab for the session lifetime
3. **GPU memory** — Three.js `InstancedMesh` buffers and attribute arrays
   residing on the GPU, updated each frame from client-side memory

This document specifies every entity, its fields, its relationships to other
entities, and the in-memory data structures used to drive the 3D scene and
all UI panels. It also specifies the shape of data passed between the main
thread and Web Workers.

---

## Entity Index

| ID  | Entity                  | Layer         | Description                              |
|-----|-------------------------|---------------|------------------------------------------|
| E-1 | TLEObject               | Server + Client | Raw catalog entry from Celestrak        |
| E-2 | SatelliteRecord         | Client        | Enriched runtime object — TLE + computed |
| E-3 | PropagatedState         | Client        | Position + velocity at a given epoch     |
| E-4 | OrbitalElements         | Client        | Keplerian elements derived from TLE      |
| E-5 | ConjunctionEvent        | Client        | A detected close-approach event          |
| E-6 | FilterState             | Client        | Current user filter configuration        |
| E-7 | SimulationState         | Client        | Global clock and playback configuration  |
| E-8 | CatalogMetadata         | Server + Client | Provenance info for the TLE dataset     |
| E-9 | SceneObjectIndex        | Client        | Maps NORAD IDs to InstancedMesh indices  |

---

## E-1 — TLEObject

The raw data shape as returned by the API and stored in Redis.
Fully specified in the API Contract (Document 4).
Reproduced here for completeness and cross-reference.
```typescript
type TLEObject = {
  noradId: number              // Primary key. NORAD Catalog Number.
  name: string                 // Max 24 chars. As published by Celestrak.
  tle1: string                 // TLE Line 1. Always exactly 69 characters.
  tle2: string                 // TLE Line 2. Always exactly 69 characters.
  type: ObjectType
  country: string              // ISO 3166-1 alpha-3 or org code
  launchYear: number           // 4-digit integer. Range: 1957–current year.
  cosparId: string             // e.g. "1998-067A". May be empty string.
  operationalStatus: OperationalStatus
}

type ObjectType =
  | 'PAYLOAD'
  | 'ROCKET_BODY'
  | 'DEBRIS'
  | 'UNKNOWN'

type OperationalStatus =
  | 'OPERATIONAL'
  | 'NON-OPERATIONAL'
  | 'PARTIALLY_OPERATIONAL'
  | 'STANDBY'
  | 'UNKNOWN'
```

### Constraints
- `noradId`: unsigned integer, 1–99999, unique across the full catalog
- `tle1` + `tle2`: must pass checksum validation before being stored in cache
- `name`: never null, never empty string — if Celestrak provides no name,
  use `"OBJECT {noradId}"` as a fallback during parsing
- `country`: may be an organization code rather than a country (e.g.
  `"ISS"`, `"ESA"`, `"ITSO"`) — do not assume it is always a nation state

### Sample Records
```json
[
  {
    "noradId": 25544,
    "name": "ISS (ZARYA)",
    "tle1": "1 25544U 98067A   26061.60069444  .00007691  00000+0  14368-3 0  9993",
    "tle2": "2 25544  51.6433 137.5160 0003456  58.7114  27.3862 15.49912761498745",
    "type": "PAYLOAD",
    "country": "ISS",
    "launchYear": 1998,
    "cosparId": "1998-067A",
    "operationalStatus": "OPERATIONAL"
  },
  {
    "noradId": 48274,
    "name": "STARLINK-2183",
    "tle1": "1 48274U 21044AW  26061.50000000  .00002182  00000+0  15431-3 0  9991",
    "tle2": "2 48274  53.0541  22.4100 0001420  87.2710 272.8450 15.06407283248811",
    "type": "PAYLOAD",
    "country": "USA",
    "launchYear": 2021,
    "cosparId": "2021-044AW",
    "operationalStatus": "OPERATIONAL"
  },
  {
    "noradId": 34427,
    "name": "COSMOS 2251 DEB",
    "tle1": "1 34427U 93036ACL 26061.50000000  .00000872  00000+0  13205-3 0  9996",
    "tle2": "2 34427  74.0391 112.5421 0071042  87.2930 273.5140 14.67201348742219",
    "type": "DEBRIS",
    "country": "CIS",
    "launchYear": 1993,
    "cosparId": "1993-036ACL",
    "operationalStatus": "NON-OPERATIONAL"
  }
]
```

---

## E-2 — SatelliteRecord

The enriched runtime representation of each tracked object. Created once
at catalog load time on the client by combining a `TLEObject` with a parsed
`satrec` (satellite record) from `satellite.js`. This is the primary in-memory
entity for the session lifetime.
```typescript
import type { SatRec } from 'satellite.js'

type SatelliteRecord = {
  // Identity (from TLEObject — immutable for session)
  noradId: number
  name: string
  type: ObjectType
  country: string
  launchYear: number
  cosparId: string
  operationalStatus: OperationalStatus

  // Raw TLE strings (kept for reference and re-propagation)
  tle1: string
  tle2: string

  // Parsed satellite record from satellite.js
  // Pre-computed once at load — expensive to recreate
  satrec: SatRec

  // Derived orbital elements (computed once from TLE at load)
  // These are epoch-specific but change slowly — recomputed on TLE refresh
  elements: OrbitalElements

  // Runtime state (mutable — updated each simulation tick)
  propagatedState: PropagatedState | null  // null until first propagation

  // Scene index — which InstancedMesh and which instance index this
  // object maps to in the GPU buffer
  meshType: 'active' | 'rocketBody' | 'debris'
  instanceIndex: number

  // Derived flags
  isTLEStale: boolean    // true if TLE epoch > 7 days old
  isDecayed: boolean     // true if propagation returned NaN (re-entry)
  isVisible: boolean     // true if passes all current filter predicates
  isSelected: boolean    // true if this is the currently selected object
  conjunctionSeverity: 'CRITICAL' | 'HIGH' | 'MODERATE' | 'LOW' | null
  // null = not involved in any active scan result
}
```

### In-Memory Storage
The full `SatelliteRecord` array is stored in a module-level variable:
```typescript
// store/catalog.ts
let catalog: SatelliteRecord[] = []
let catalogIndex: Map<number, SatelliteRecord> = new Map()
// Key: noradId → Value: SatelliteRecord
// O(1) lookup by NORAD ID for info panel and conjunction result display
```

Choosing a flat array + Map index over a normalized structure because:
- Array is iterated in tight loops (propagation batch prep, filter sweeps)
- Map provides O(1) lookup when a specific object needs to be accessed
  (object selection, conjunction event rendering)
- Total memory footprint: ~15,000 records × ~400 bytes each ≈ ~6MB
  (well within browser memory limits)

---

## E-3 — PropagatedState

The result of running SGP4 propagation on a `SatelliteRecord` at a given
epoch. Holds the object's 3D position and velocity in ECI coordinates
and derived scene-ready values.
```typescript
type PropagatedState = {
  epochMs: number               // Simulation epoch this state was computed for

  // ECI coordinates (km) — raw output from satellite.js
  eciPosition: { x: number; y: number; z: number }
  eciVelocity: { x: number; y: number; z: number }

  // Scene coordinates (scene units, 1 unit = 6371km)
  // Derived from eciPosition / 6371
  // Applied directly to InstancedMesh matrix
  scenePosition: { x: number; y: number; z: number }

  // Derived scalar values (computed alongside propagation)
  altitude_km: number           // |eciPosition| - 6371
  speed_km_s: number            // |eciVelocity|
  latitude_deg: number          // geodetic latitude
  longitude_deg: number         // geodetic longitude
}
```

### Float32Array Packing for Worker Transfer
When the propagation worker returns a batch of positions, it packs all
`scenePosition` values into a single `Float32Array` for zero-copy transfer:
```
positions[i*3 + 0] = scenePosition.x  for object at catalog index i
positions[i*3 + 1] = scenePosition.y
positions[i*3 + 2] = scenePosition.z
```

The main thread unpacks this and applies each `(x, y, z)` triplet to the
corresponding `InstancedMesh` matrix using a shared `_matrix` scratch object:
```typescript
const _matrix = new THREE.Matrix4()
const _pos = new THREE.Vector3()

for (let i = 0; i < objectCount; i++) {
  _pos.set(positions[i*3], positions[i*3+1], positions[i*3+2])
  _matrix.setPosition(_pos)
  mesh.setMatrixAt(i, _matrix)
}
mesh.instanceMatrix.needsUpdate = true
```

No rotation or scale is applied to instance matrices — orbital objects
are rendered as uniform points regardless of orientation.

---

## E-4 — OrbitalElements

Keplerian orbital elements derived from TLE data. Computed once per object
at catalog load time. Used for orbit ring rendering and the info panel display.
Not re-propagated every frame — only recomputed when TLE data refreshes.
```typescript
type OrbitalElements = {
  semiMajorAxis_km: number      // a = (μ/n²)^(1/3), μ = 398600.4418 km³/s²
  eccentricity: number          // e, dimensionless, 0–1
  inclination_deg: number       // i, degrees
  raan_deg: number              // Ω, Right Ascension of Ascending Node
  argumentOfPerigee_deg: number // ω, degrees
  meanAnomaly_deg: number       // M₀ at TLE epoch, degrees
  meanMotion_rev_per_day: number // n, from TLE line 2 directly
  orbitalPeriod_min: number     // T = 1440 / n
  apogee_km: number             // a(1+e) - 6371
  perigee_km: number            // a(1-e) - 6371
  tleEpoch: Date                // Parsed from TLE line 1 epoch field
}
```

### Computation from TLE
```typescript
function deriveOrbitalElements(tle2: string, tleEpoch: Date): OrbitalElements {
  // TLE line 2 field positions (0-indexed):
  // Inclination:    [8–15]
  // RAAN:           [17–24]
  // Eccentricity:   [26–32] (decimal point assumed before first digit)
  // Arg of Perigee: [34–41]
  // Mean Anomaly:   [43–50]
  // Mean Motion:    [52–62] (rev/day)

  const n = parseFloat(tle2.substring(52, 63))     // rev/day
  const e = parseFloat('0.' + tle2.substring(26, 33))
  const mu = 398600.4418                            // km³/s²
  const n_rad_s = (n * 2 * Math.PI) / 86400        // rad/s
  const a = Math.pow(mu / (n_rad_s ** 2), 1/3)     // km

  return {
    semiMajorAxis_km: a,
    eccentricity: e,
    inclination_deg: parseFloat(tle2.substring(8, 16)),
    raan_deg: parseFloat(tle2.substring(17, 25)),
    argumentOfPerigee_deg: parseFloat(tle2.substring(34, 42)),
    meanAnomaly_deg: parseFloat(tle2.substring(43, 51)),
    meanMotion_rev_per_day: n,
    orbitalPeriod_min: 1440 / n,
    apogee_km: a * (1 + e) - 6371,
    perigee_km: a * (1 - e) - 6371,
    tleEpoch
  }
}
```

---

## E-5 — ConjunctionEvent

Represents a single detected close-approach event between two objects.
Produced by the `ConjunctionWorker` and stored in the client-side
conjunction results store.
```typescript
type ConjunctionEvent = {
  id: string                    // `${noradIdA}-${noradIdB}-${epochMs}`
                                // Stable unique ID for React key prop

  objectA: ConjunctionParticipant
  objectB: ConjunctionParticipant

  // Closest approach metrics
  missDistance_km: number       // Minimum separation at closest approach
  relativeVelocity_km_s: number // |v_a - v_b| at closest approach epoch
  closestApproachEpochMs: number // Wall-clock ms of predicted closest approach
  timeToEvent_s: number         // Seconds from scan time to closest approach

  // Scoring
  score: number                 // 0–100, normalized severity score
  severity: ConjunctionSeverity

  // 3D scene positions at closest approach (scene units)
  // Used to render conjunction lines and for "jump to event" camera target
  positionA: [number, number, number]
  positionB: [number, number, number]
  midpoint: [number, number, number]  // (posA + posB) / 2
}

type ConjunctionParticipant = {
  noradId: number
  name: string
  type: ObjectType
  country: string
  operationalStatus: OperationalStatus
}

type ConjunctionSeverity = 'CRITICAL' | 'HIGH' | 'MODERATE' | 'LOW'
```

### In-Memory Storage
```typescript
// store/conjunction.ts
type ConjunctionStore = {
  events: ConjunctionEvent[]         // Sorted by score desc
  scanEpochMs: number                // When the scan was initiated
  scanDurationMs: number             // How long the scan took
  objectsScanned: number             // How many objects were in scope
  status: 'idle' | 'scanning' | 'complete' | 'error'
  progress: number                   // 0–100 during scanning
}

let conjunctionStore: ConjunctionStore = {
  events: [],
  scanEpochMs: 0,
  scanDurationMs: 0,
  objectsScanned: 0,
  status: 'idle',
  progress: 0
}
```

---

## E-6 — FilterState

Represents the user's current filter configuration. Held in a React
context / Zustand store and evaluated against each `SatelliteRecord`
to determine `isVisible`.
```typescript
type FilterState = {
  // Object type toggles
  showPayloads: boolean             // default: true
  showRocketBodies: boolean         // default: true
  showDebris: boolean               // default: true

  // Country filter — empty Set means "show all countries"
  countries: Set<string>            // default: empty (show all)

  // Altitude range (km)
  altitudeMin_km: number            // default: 0
  altitudeMax_km: number            // default: 40000

  // Orbital regime toggles
  showLEO: boolean                  // < 2,000km, default: true
  showMEO: boolean                  // 2,000–35,586km, default: true
  showGEO: boolean                  // 35,586–35,986km ±200km, default: true
  showHEO: boolean                  // highly elliptical, default: true

  // Operational status toggles
  showOperational: boolean          // default: true
  showNonOperational: boolean       // default: true
  showPartiallyOperational: boolean // default: true
  showUnknownStatus: boolean        // default: true

  // Launch year range
  launchYearMin: number             // default: 1957
  launchYearMax: number             // default: current year
}
```

### Filter Predicate Evaluation
```typescript
function objectPassesFilter(
  record: SatelliteRecord,
  filter: FilterState
): boolean {
  // Type check
  if (record.type === 'PAYLOAD' && !filter.showPayloads) return false
  if (record.type === 'ROCKET_BODY' && !filter.showRocketBodies) return false
  if (record.type === 'DEBRIS' && !filter.showDebris) return false

  // Country check (only if countries Set is non-empty)
  if (filter.countries.size > 0 && !filter.countries.has(record.country))
    return false

  // Altitude check (uses current propagated altitude, not TLE-derived)
  const alt = record.propagatedState?.altitude_km ?? 
               record.elements.perigee_km  // fallback before first propagation
  if (alt < filter.altitudeMin_km || alt > filter.altitudeMax_km) return false

  // Orbital regime check
  const regime = deriveRegime(alt, record.elements.eccentricity)
  if (regime === 'LEO' && !filter.showLEO) return false
  if (regime === 'MEO' && !filter.showMEO) return false
  if (regime === 'GEO' && !filter.showGEO) return false
  if (regime === 'HEO' && !filter.showHEO) return false

  // Status check
  if (record.operationalStatus === 'OPERATIONAL' && !filter.showOperational)
    return false
  if (record.operationalStatus === 'NON-OPERATIONAL' && !filter.showNonOperational)
    return false

  // Launch year check
  if (record.launchYear < filter.launchYearMin ||
      record.launchYear > filter.launchYearMax) return false

  return true
}
```

### Default FilterState Export
```typescript
export const DEFAULT_FILTER_STATE: FilterState = {
  showPayloads: true,
  showRocketBodies: true,
  showDebris: true,
  countries: new Set(),
  altitudeMin_km: 0,
  altitudeMax_km: 40000,
  showLEO: true,
  showMEO: true,
  showGEO: true,
  showHEO: true,
  showOperational: true,
  showNonOperational: true,
  showPartiallyOperational: true,
  showUnknownStatus: true,
  launchYearMin: 1957,
  launchYearMax: new Date().getFullYear()
}
```

---

## E-7 — SimulationState

Global simulation clock and playback configuration. The single source of
truth for what "time it is" in the simulation. Held in a Zustand store
and accessed by the render loop, the propagation worker dispatcher, the
timeline scrubber UI, and the status bar.
```typescript
type SimulationState = {
  epochMs: number              // Current simulation time (ms since Unix epoch)
  speedIndex: number           // Index into SPEED_STEPS array (default: 2 = 1×)
  speed: number                // Actual multiplier (derived from speedIndex)
  isPlaying: boolean           // false = paused (speed effectively 0)
  isLive: boolean              // true when epoch ≈ Date.now() and speed = 1×

  // Timeline scrubber bounds (set at app init, never change)
  minEpochMs: number           // Date.now() - 7 days at load time
  maxEpochMs: number           // Date.now() + 7 days at load time
}

const SPEED_STEPS: number[] = [0, 0.1, 1, 10, 100, 1000, 10000, -10000]
const DEFAULT_SPEED_INDEX = 2  // 1× realtime
```

### isLive Derivation
```typescript
function deriveIsLive(state: SimulationState): boolean {
  const wallNow = Date.now()
  const epochDelta = Math.abs(state.epochMs - wallNow)
  return epochDelta < 30000 && state.speed === 1
  // Within 30 seconds of real time AND running at 1×
}
```

---

## E-8 — CatalogMetadata

Provenance information about the TLE dataset currently loaded. Displayed
in the status bar and used to determine data freshness warnings.
```typescript
type CatalogMetadata = {
  fetchedAt: Date              // When Celestrak was last queried
  servedAt: Date               // When the API served this response
  objectCount: number          // Total objects in the loaded catalog
  source: 'CELESTRAK' | 'CACHE' | 'DEMO'
  ageSeconds: number           // Seconds since fetchedAt
  stale: boolean               // true if ageSeconds > 7200
  demo: boolean                // true if serving the bundled demo dataset
}
```

---

## E-9 — SceneObjectIndex

A critical mapping structure that connects NORAD IDs to Three.js
`InstancedMesh` instance indices. Required because the InstancedMesh
does not know what object it is rendering at any given index —
it only manages a flat array of transformation matrices.
```typescript
type SceneObjectIndex = {
  // Forward: NORAD ID → InstancedMesh instance index
  noradToInstance: Map<number, { meshType: MeshType; instanceIndex: number }>

  // Reverse: InstancedMesh type + instance index → NORAD ID
  // Used in raycasting: intersect returns instanceId, we look up the object
  instanceToNorad: {
    active:     number[]  // active[instanceIndex] = noradId
    rocketBody: number[]  // rocketBody[instanceIndex] = noradId
    debris:     number[]  // debris[instanceIndex] = noradId
  }
}

type MeshType = 'active' | 'rocketBody' | 'debris'
```

### Construction
Built once during catalog initialization, after objects are sorted into
their mesh groups:
```typescript
function buildSceneObjectIndex(catalog: SatelliteRecord[]): SceneObjectIndex {
  const noradToInstance = new Map()
  const instanceToNorad = { active: [], rocketBody: [], debris: [] }

  let activeIdx = 0, rocketIdx = 0, debrisIdx = 0

  for (const record of catalog) {
    const meshType = record.meshType
    const instanceIndex =
      meshType === 'active'     ? activeIdx++ :
      meshType === 'rocketBody' ? rocketIdx++ : debrisIdx++

    noradToInstance.set(record.noradId, { meshType, instanceIndex })
    instanceToNorad[meshType][instanceIndex] = record.noradId

    record.instanceIndex = instanceIndex
  }

  return { noradToInstance, instanceToNorad }
}
```

---

## Data Flow Summary
```
Celestrak (external)
    │
    ▼ raw TLE text
lib/fetch-celestrak.ts
    │
    ▼ validated TLEObject[]
lib/tle-parser.ts
    │
    ▼ CatalogResponse JSON
Redis (Upstash)  ◀────────────────────────────── /api/tle/refresh (cron)
    │
    ▼
/api/tle/catalog (HTTP)
    │
    ▼ CatalogResponse (JSON over HTTP)
Client: api-client.ts
    │
    ▼ TLEObject[]
Client: store/catalog.ts
    ├── satellite.twoline2satrec() → SatRec
    ├── deriveOrbitalElements()    → OrbitalElements
    └── SatelliteRecord[] + SceneObjectIndex
              │
              ├──▶ PropagationWorker
              │         │ Float32Array (positions)
              │         ▼
              │    InstancedMesh matrix updates (GPU)
              │
              ├──▶ ConjunctionWorker
              │         │ ConjunctionEvent[]
              │         ▼
              │    store/conjunction.ts
              │
              └──▶ React UI components
                   (FilterPanel, InfoPanel, ConjunctionPanel,
                    Timeline, StatusBar)
```

---

## Redis Key Schema

| Key Pattern              | TTL    | Value                        |
|--------------------------|--------|------------------------------|
| `tle:catalog:all`        | 7200s  | Serialized `CatalogResponse` |
| `tle:catalog:active`     | 7200s  | Serialized `CatalogResponse` |
| `tle:catalog:debris`     | 7200s  | Serialized `CatalogResponse` |
| `tle:catalog:stations`   | 7200s  | Serialized `CatalogResponse` |
| `ratelimit:{ip}`         | 3600s  | Request count integer        |

No other keys are written. There is no session storage, no user data,
and no mutation history in Redis.

---

## Indexing Strategy

Since there is no SQL database, "indexing" refers to in-memory lookup
structures:

| Lookup Need                              | Structure                        |
|------------------------------------------|----------------------------------|
| Object by NORAD ID (info panel)          | `Map<number, SatelliteRecord>`   |
| All objects of a given type              | Pre-sorted sub-arrays at load    |
| Objects by country (filter)              | Computed on filter apply — O(n)  |
| Objects by altitude band (heatmap)       | Recomputed every 10 sim-seconds  |
| InstancedMesh index → NORAD ID (raycast) | `SceneObjectIndex.instanceToNorad`|
| NORAD ID → InstancedMesh index           | `SceneObjectIndex.noradToInstance`|
| Conjunction events by severity           | Pre-sorted on worker return      |

---

*End of Data Model Specification*
