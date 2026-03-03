# Kessler — Feature Inventory
**Version:** 1.0.0
**Status:** Authoritative
**Last Updated:** 2026-03-02
**Depends On:** 01-product-vision.md, 02-user-journey-flows.md

---

## Feature Index

| ID    | Feature Name                        | Priority |
|-------|-------------------------------------|----------|
| F-01  | TLE Data Ingestion Pipeline         | P0       |
| F-02  | SGP4 Orbital Propagation Engine     | P0       |
| F-03  | 3D Scene Renderer                   | P0       |
| F-04  | Orbital Camera Controls             | P0       |
| F-05  | Object Selection & Info Panel       | P0       |
| F-06  | Conjunction Detection Engine        | P0       |
| F-07  | Timeline & Time Warp Control        | P0       |
| F-08  | Object Filtering System             | P1       |
| F-09  | Density Heatmap Layer               | P1       |
| F-10  | Status Bar HUD                      | P1       |
| F-11  | Conjunction Results Panel           | P0       |
| F-12  | "Jump to Event" Navigation          | P1       |
| F-13  | Error & Degradation Handling        | P0       |
| F-14  | Loading & Initial Reveal Sequence   | P0       |

---

## F-01 — TLE Data Ingestion Pipeline

### Description
A server-side Next.js API route that fetches, parses, caches, and serves
Two-Line Element (TLE) data from Celestrak. Acts as a proxy to protect
against upstream rate limits and ensure consistent client-facing response
shape. Runs a background refresh on a 2-hour schedule.

### Data Source
Primary: `https://celestrak.org/SOCRATES/query.php` for conjunction data
         `https://celestrak.org/SATCAT/csv/` for satellite catalog metadata
TLE feeds:
  - Active satellites: `https://celestrak.org/SOCRATES/query.php`
  - Full catalog:      `https://celestrak.org/pub/TLE/catalog.txt`
  - Debris:            `https://celestrak.org/pub/TLE/iridium-33-debris.txt`
                       `https://celestrak.org/pub/TLE/cosmos-2251-debris.txt`
  - Supplemental:      `https://celestrak.org/pub/TLE/supplemental/`

### Inputs
- HTTP GET `/api/tle/catalog` — client requests full catalog
- HTTP GET `/api/tle/refresh` — internal cron trigger (Vercel cron job)
- Optional query param: `?group=active` | `debris` | `all` (default: `all`)

### Outputs
```json
{
  "metadata": {
    "fetchedAt": "2026-03-02T14:00:00Z",
    "objectCount": 15247,
    "source": "CELESTRAK",
    "ageSeconds": 843
  },
  "objects": [
    {
      "noradId": 25544,
      "name": "ISS (ZARYA)",
      "tle1": "1 25544U 98067A ...",
      "tle2": "2 25544 ...",
      "type": "PAYLOAD",
      "country": "ISS",
      "launchYear": 1998,
      "operationalStatus": "OPERATIONAL",
      "cosparId": "1998-067A"
    }
  ]
}
```

### Caching Strategy
- Server-side: Redis (Upstash) with key `tle:catalog:all`, TTL: 7200s (2h)
- If Redis unavailable: in-memory Node.js Map as fallback, same TTL
- Client-side: HTTP Cache-Control header `max-age=3600, stale-while-revalidate=3600`
- Fallback dataset: `public/data/demo-catalog.json` — 1,000 object static
  snapshot bundled at build time, served if all upstream fetches fail

### Edge Cases
- Celestrak returns malformed TLE line (wrong character count): skip that
  object, log warning, continue parsing remainder
- Celestrak returns HTTP 429 (rate limit): serve cached data; schedule
  retry at next available window; do not propagate 429 to client
- Object count in response < 1,000: treat as partial/corrupt fetch,
  serve last valid cache, trigger retry

### Acceptance Criteria
```
GIVEN the server receives GET /api/tle/catalog
WHEN valid cached data exists (age < 2h)
THEN return cached JSON with 200, include metadata.ageSeconds

GIVEN the cache is empty or expired
WHEN Celestrak is reachable
THEN fetch fresh TLE data, parse, cache in Redis, return with 200

GIVEN Celestrak returns a non-2xx response
WHEN stale cache exists (any age)
THEN return stale cache with 200 and metadata.stale: true

GIVEN no cache exists and Celestrak is unreachable
WHEN client requests catalog
THEN return demo-catalog.json with 200 and metadata.demo: true

GIVEN the cron job triggers /api/tle/refresh
WHEN fetch succeeds
THEN update cache and return { refreshed: true, objectCount: N }
```

---

## F-02 — SGP4 Orbital Propagation Engine

### Description
Converts raw TLE data into real-world 3D Cartesian positions in
Earth-Centered Inertial (ECI) coordinates. Runs exclusively in a dedicated
Web Worker to keep the main thread free. Uses the `satellite.js` library
(which implements the SGP4/SDP4 standard).

### Library
`satellite.js` v4.x — NPM package, well-maintained, battle-tested
SGP4 implementation matching NORAD's standard. No custom propagation code.

### Worker Architecture
```
Main Thread                     PropagationWorker
    │                                   │
    │── postMessage({                   │
    │     type: 'PROPAGATE_BATCH',      │
    │     tles: [...],                  │
    │     epoch: Date.now()             │
    │   }) ─────────────────────────────▶
    │                                   │── satellite.twoline2satrec(tle1, tle2)
    │                                   │── satellite.propagate(satrec, date)
    │                                   │── ECI → scene units conversion
    │                                   │── return Float32Array of positions
    │◀──────────────────────────────── postMessage({
    │     type: 'POSITIONS',            │
    │     positions: Float32Array,      │
    │     epoch: timestamp              │
    │   })                              │
```

A second `ConjunctionWorker` handles forward propagation for the scan.
Workers are created once at app init and reused for the session lifetime.

### Coordinate Conversion
ECI output from satellite.js is in km.
Scene unit = Earth radius = 6371 km.
Conversion: `scenePos = eciPos_km / 6371`

### Inputs
- Array of TLE objects (from F-01 output)
- Epoch: JavaScript `Date` object representing simulation time
- For conjunction scan: array of N future epochs (6 epochs × 72h window)

### Outputs
- `Float32Array` of length `objectCount × 3` (x, y, z per object)
  packed as `[x0, y0, z0, x1, y1, z1, ...]`
- This array is transferred (zero-copy `Transferable`) from worker to
  main thread and applied directly to `InstancedMesh` matrix updates

### Performance Requirements
- Full catalog propagation (15,000 objects) at single epoch: < 200ms in worker
- Per-frame incremental propagation (realtime 1× speed): only objects whose
  orbital period would produce > 0.5km movement since last frame are
  re-propagated (optimization: skip re-propagation for GEO objects on short
  time steps — they barely move)
- Conjunction pre-propagation (6 epochs × 15,000 objects): < 2,500ms

### Edge Cases
- TLE epoch older than 30 days: propagate anyway but flag the object with
  `stale: true` in its metadata; display warning in info panel
- Propagation returns `NaN` or `Infinity` (orbit has decayed):
  mark object as `DECAYED`, set position to (0,0,0), exclude from render
- Deep-space object (SDP4 required, period > 225 min): satellite.js handles
  automatically via internal flag in satrec

### Acceptance Criteria
```
GIVEN a valid TLE pair and a current epoch
WHEN propagation is called
THEN return an ECI position within 1km RMS of the SGP4 reference
  implementation for that object at that epoch

GIVEN a batch of 15,000 TLE objects
WHEN propagated in the Web Worker
THEN complete within 200ms on a mid-tier laptop CPU

GIVEN a TLE with epoch > 30 days old
WHEN propagated
THEN return a position AND set stale flag — do NOT throw or return null

GIVEN propagation returns NaN for any object
WHEN applying positions to the scene
THEN skip that object's matrix update silently — do NOT crash the render loop
```

---

## F-03 — 3D Scene Renderer

### Description
The WebGL/Three.js scene that renders Earth, the starfield, all orbital
objects, and all visual overlays. The entire 3D world that the user sees.

### Scene Composition
```
Scene
├── Earth
│   ├── SphereGeometry (radius: 1.0, segments: 64×64)
│   ├── MeshPhongMaterial
│   │   ├── map:          earth_daymap_2k.jpg
│   │   ├── specularMap:  earth_specular_2k.jpg
│   │   ├── normalMap:    earth_normal_2k.jpg
│   │   └── specular:     0x222222
│   └── Atmosphere (separate sphere, radius: 1.012)
│       └── Custom ShaderMaterial (Fresnel rim, white, opacity: 0.10)
│
├── Clouds (SphereGeometry radius: 1.005)
│   └── MeshLambertMaterial, map: earth_clouds_2k.jpg, transparent: true
│       Rotates at 0.7× Earth's rotation rate
│
├── Starfield
│   ├── BufferGeometry, ~5,000 points
│   ├── Positions: random on sphere, radius: 150 units
│   └── PointsMaterial, color: 0xffffff, size: 0.15, sizeAttenuation: false
│
├── Sun (DirectionalLight)
│   ├── color: 0xffffff, intensity: 1.4
│   └── Position computed from simulation epoch (simplified solar model)
│
├── AmbientLight: color 0x111122, intensity: 0.3
│
├── OrbitalObjects (Three groups, one per type)
│   ├── ActiveSatellites: InstancedMesh, ~9,000 instances
│   ├── RocketBodies:     InstancedMesh, ~2,000 instances
│   └── Debris:           InstancedMesh, ~14,000 instances
│   Each uses: SphereGeometry (radius: 0.004), MeshBasicMaterial
│   (no lighting on objects — they should always be visible against
│    dark space regardless of sun angle)
│
├── SelectedOrbitRing (Line geometry, computed on demand)
├── ConjunctionLines (LineSegments, updated per scan results)
└── HeatmapRings (TorusGeometry array, computed on demand)
```

### Renderer Settings
```javascript
renderer = new THREE.WebGLRenderer({
  antialias: true,
  alpha: false,
  powerPreference: 'high-performance',
  logarithmicDepthBuffer: true  // prevents z-fighting at LEO/GEO scale
})
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.shadowMap.enabled = false  // no shadows — not needed, costly
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 0.9
```

### Earth Textures
All textures sourced from NASA Visible Earth public domain dataset.
Stored in `public/textures/`:
- `earth_daymap_2k.jpg`     — 2048×1024 blue marble day texture
- `earth_specular_2k.jpg`   — specular map (ocean reflectivity)
- `earth_normal_2k.jpg`     — surface normal map
- `earth_clouds_2k.jpg`     — cloud alpha map (grayscale)

### Render Loop
```javascript
function animate() {
  requestAnimationFrame(animate)
  
  const delta = clock.getDelta()       // seconds since last frame
  const simDelta = delta * speedMultiplier  // simulated seconds
  
  simulationEpoch += simDelta * 1000   // advance epoch (ms)
  
  updateEarthRotation(simDelta)
  updateSunPosition(simulationEpoch)
  
  // Request new positions from worker (non-blocking)
  // Worker response handler updates InstancedMesh matrices
  
  controls.update()
  renderer.render(scene, camera)
  updateHUD(simulationEpoch)
}
```

### Performance Strategy
- `InstancedMesh` for all orbital objects — single draw call per type
- `frustumCulled: false` on orbital InstancedMesh (objects are small,
  culling overhead exceeds benefit)
- Texture mipmapping enabled (Three.js default)
- No post-processing effects (no bloom, no SSAO) — too costly for this
  object count. The aesthetic relies on the scene itself, not FX passes.
- Earth geometry: 64 segments (not 128) — sufficient detail at typical
  zoom distances

### Edge Cases
- Window resize: renderer and camera aspect ratio update immediately
- Device pixel ratio > 2: capped at 2 to prevent overdraw on retina
- WebGL context lost (GPU reset): event listener on `webglcontextlost`
  triggers graceful recovery flow (F-13)
- Zero objects in a category: InstancedMesh created with count=1 and
  hidden (Three.js requires count ≥ 1)

### Acceptance Criteria
```
GIVEN 15,000 objects are loaded and visible
WHEN the scene renders on a mid-tier GPU (Intel Iris Xe equivalent)
THEN maintain ≥ 45 FPS (measured via Stats.js in dev mode)

GIVEN the browser window is resized
WHEN the resize event fires
THEN the renderer and camera update within the same frame — no visual pop

GIVEN antialias is enabled and pixel ratio is ≤ 2
WHEN Earth and object points are rendered
THEN no visible aliasing on Earth edges or object halos
```

---

## F-04 — Orbital Camera Controls

### Description
Free-roam 3D camera using Three.js `OrbitControls`. The camera always
orbits around the Earth (scene origin). Fully documented in F-002 of the
User Journey spec. This entry covers the technical implementation contract.

### Configuration
```javascript
controls = new OrbitControls(camera, renderer.domElement)
controls.enableDamping = true
controls.dampingFactor = 0.06      // inertia feeling
controls.rotateSpeed = 0.5
controls.zoomSpeed = 0.8
controls.panSpeed = 0.5
controls.minDistance = 1.15        // just above atmosphere
controls.maxDistance = 40          // ~GEO belt overview
controls.minPolarAngle = 0.087     // ~5 degrees
controls.maxPolarAngle = 3.054     // ~175 degrees
controls.enablePan = true
controls.panBBox = new THREE.Box3( // soft pan limit
  new THREE.Vector3(-8, -8, -8),
  new THREE.Vector3(8, 8, 8)
)
```

### Camera Reset
Smooth camera reset to default position on keypress `R`:
```
Default position: (0, 2.5, 5.0)
Default target:   (0, 0, 0)
Tween duration:   600ms, --ease-space cubic-bezier
```
Uses a simple linear interpolation loop inside `requestAnimationFrame`,
not a heavy tween library.

### Object Lock (Camera Tracking)
When an object is selected (F-05):
- Camera target smoothly lerps from current target to object position
  over 480ms
- Each subsequent frame: target is updated to object's new propagated
  position (the object moves, camera follows)
- Camera distance is NOT overridden — user keeps their current zoom level
- OrbitControls remain enabled during tracking — user can still orbit
  around the tracked object

### Acceptance Criteria
```
GIVEN the user holds left mouse and drags
WHEN the drag moves 100px horizontally
THEN the camera rotates proportionally with no stutter

GIVEN the user is zoomed in to minDistance
WHEN the user scrolls to zoom in further
THEN the camera does not penetrate the Earth — hard stop at 1.15 units

GIVEN the user presses R
WHEN the camera is anywhere in the scene
THEN camera smoothly returns to default position over 600ms
```

---

## F-05 — Object Selection & Info Panel

### Description
Raycasting-based object selection that identifies the clicked orbital
object, locks the camera onto it, and renders a metadata panel.
Full UX spec in F-003 of User Journey document.

### Raycasting Implementation
```javascript
raycaster.setFromCamera(mouse, camera)
// Test against all InstancedMesh objects
const intersects = raycaster.intersectObjects([
  activeSatellitesMesh, rocketBodiesMesh, debrisMesh
])
// intersects[0].instanceId gives the index into the TLE catalog array
```
`raycaster.params.Points.threshold = 0.008`

### Info Panel Data Fields
Computed from TLE elements at current simulation epoch:
- `altitude_km`: magnitude of ECI position vector minus Earth radius
- `velocity_km_s`: magnitude of ECI velocity vector
- `orbitalPeriod_min`: `(2π / n) × (1/60)` where n = mean motion (rad/s)
- `apogee_km` / `perigee_km`: from TLE eccentricity and semi-major axis
- `inclination_deg`: directly from TLE line 2
- `eccentricity`: directly from TLE line 2

### Orbit Ring Geometry
When an object is selected, its full orbital ellipse is rendered:
- Compute 360 points along the true orbital ellipse in ECI coordinates
  at the current epoch
- Convert to scene coordinates
- Render as `LineLoop` geometry, `LineBasicMaterial`
- Color: `--color-border-bright`, opacity: 0.4
- Updated every 10 simulation seconds (orbit precesses slowly)

### Acceptance Criteria
```
GIVEN the user clicks directly on an object point
WHEN the raycaster fires
THEN the correct object (by instanceId) is selected within one frame

GIVEN an object is selected
WHEN the simulation time advances
THEN the altitude and velocity values in the info panel update each frame

GIVEN the user clicks on empty space
WHEN no raycaster intersection is found
THEN any active selection is cleared and the panel slides out
```

---

## F-06 — Conjunction Detection Engine

### Description
The core analytical feature. A Web Worker-based engine that forward-
propagates all visible objects across 6 future epochs and identifies
pairs that come within 10km of each other. Full UX in F-004.

### Algorithm (Full Specification)

**Phase 1 — Forward Propagation**
For all N visible objects, propagate to 6 epochs:
`T+0, T+6h, T+12h, T+24h, T+48h, T+72h`
Result: 6 × N × 3 position arrays (Float32Array)

**Phase 2 — Spatial Partitioning (Grid Filter)**
For each epoch:
1. Divide orbital space into a 3D grid:
   - Altitude shells: 50km bands (0→40,000km = 800 shells)
   - Only LEO shells (0→2000km, 40 shells) are subdivided further:
     - Each LEO shell divided into 8×8 angular grid = 64 cells
   - MEO/GEO shells: treated as single cells per altitude band
2. Assign each object to its cell(s) at each epoch
3. Build an inverted index: `Map<cellId, Set<objectIndex>>`
4. Candidate pairs: any two objects that share the same cell at ANY epoch

This reduces ~113M pairs (15k objects, O(n²)) to typically ~50k–200k
candidate pairs.

**Phase 3 — Closest Approach Computation**
For each candidate pair:
1. Interpolate object positions between the 6 epochs using linear
   interpolation (sufficient precision for this proximity threshold)
2. Find the time of closest approach using ternary search over the
   interpolated trajectory
3. Compute minimum distance at that time
4. If minimum distance < 10km: record as conjunction event

**Phase 4 — Severity Scoring**
```
massProxy = { PAYLOAD: 3, ROCKET_BODY: 2, DEBRIS: 1 }
relativeVelocity = |v_a - v_b| at closest approach epoch (km/s)
missDistance = minimum distance (km)

rawScore = (massProxy_a + massProxy_b) * relativeVelocity / (missDistance^2)
normalizedScore = clamp(rawScore / MAX_OBSERVED_SCORE * 100, 0, 100)

severity:
  CRITICAL: score >= 80
  HIGH:     score 50–79
  MODERATE: score 20–49
  LOW:      score < 20
```

**Phase 5 — Results**
Sort events by score descending. Return top 500 events maximum.

### Worker Communication Protocol
```typescript
// Main → Worker
type ScanRequest = {
  type: 'START_SCAN'
  tles: TLEObject[]
  epochMs: number
  windowHours: 72
}

// Worker → Main (progress)
type ScanProgress = {
  type: 'PROGRESS'
  phase: 1 | 2 | 3 | 4
  percentComplete: number
}

// Worker → Main (result)
type ScanResult = {
  type: 'SCAN_COMPLETE'
  events: ConjunctionEvent[]
  totalPairsTested: number
  durationMs: number
}

type ConjunctionEvent = {
  objectA: { noradId: number; name: string; type: string }
  objectB: { noradId: number; name: string; type: string }
  missDistance_km: number
  relativeVelocity_km_s: number
  closestApproachEpochMs: number
  timeToEvent_s: number
  severity: 'CRITICAL' | 'HIGH' | 'MODERATE' | 'LOW'
  score: number
  positionA: [number, number, number]  // scene coords at closest approach
  positionB: [number, number, number]
}
```

### Edge Cases
- Candidate pair involves the same object twice: skip (guard with
  `if (indexA === indexB) continue`)
- Relative velocity ≈ 0 (co-orbital objects, formation flying):
  score will be near 0 regardless of distance — correctly low severity
- Object decays during scan window (position becomes NaN): exclude from
  all pair tests for epochs after decay
- Scan requested while previous scan is running: cancel previous worker
  task (terminate + recreate worker), start fresh

### Acceptance Criteria
```
GIVEN 10,000 visible objects and a 72h forward window
WHEN the scan runs in the Web Worker
THEN complete in < 3,000ms on a mid-tier CPU

GIVEN two objects whose orbits bring them within 0.5km of each other
WHEN the scan runs with those objects in the visible set
THEN the event is detected and scored CRITICAL

GIVEN zero objects pass the 10km proximity threshold
WHEN the scan completes
THEN return an empty events array — do NOT return null or throw

GIVEN the user applies filters that reduce the visible set to 200 objects
WHEN the scan runs
THEN only those 200 objects are included — not the full catalog
```

---

## F-07 — Timeline & Time Warp Control

### Description
A simulation clock that drives all object position updates and Earth/Sun
state. Allows real-time, accelerated, reversed, and scrubbed time modes.
Full UX spec in F-005 of User Journey document.

### Clock Implementation
```typescript
class SimulationClock {
  private epochMs: number        // current simulation time
  private speed: number          // multiplier (-10000 to +10000)
  private lastFrameTime: number  // wall clock time of last frame
  
  tick(wallClockNow: number): number {
    const wallDelta = wallClockNow - this.lastFrameTime
    const simDelta = wallDelta * this.speed
    this.epochMs += simDelta
    this.lastFrameTime = wallClockNow
    return this.epochMs
  }
  
  setSpeed(s: number): void
  setEpoch(ms: number): void  // for scrubber drag jumps
  jumpToLive(): void          // set epochMs = Date.now(), speed = 1
}
```

### Speed Steps
```typescript
const SPEED_STEPS = [0, 0.1, 1, 10, 100, 1000, 10000, -10000]
// Index 2 (1×) is the default
```

### Throttled Propagation During Scrub
During scrubber drag: propagation requests throttled to 100ms intervals
(leading edge throttle — fires immediately on first drag event, then no
more than once per 100ms). Prevents overwhelming the Web Worker.

### Edge Cases
- Speed = 0 (paused): no position updates dispatched to worker; scene
  renders static; Earth rotation frozen; HUD clock frozen
- Scrubber dragged beyond ±7 days from initial epoch: clamp to boundary,
  show soft visual bounce on slider thumb
- Simulation time advances > 30 days past any object's TLE epoch:
  show warning banner (see F-005 error state in User Journey spec)

### Acceptance Criteria
```
GIVEN speed = 10,000×
WHEN 1 wall-clock second elapses
THEN simulation epoch advances by exactly 10,000 seconds (2h 46m 40s)

GIVEN the user drags the scrubber
WHEN the drag is in progress
THEN propagation fires at most once per 100ms — not every mousemove event

GIVEN the [LIVE] button is clicked
WHEN the simulation epoch is anywhere in the ±7 day range
THEN epochMs is set to Date.now() and speed is set to 1× in one operation
```

---

## F-08 — Object Filtering System

### Description
Client-side predicate filtering of the orbital object catalog. No network
requests. Filters operate on the in-memory catalog and update InstancedMesh
instance visibility by setting scale to `(0,0,0)` for hidden objects.

### Filter Predicates
```typescript
type FilterState = {
  types: Set<'PAYLOAD' | 'ROCKET_BODY' | 'DEBRIS'>
  countries: Set<string>        // empty = all countries
  altitudeMin_km: number        // 0
  altitudeMax_km: number        // 40000
  regimes: Set<'LEO' | 'MEO' | 'GEO' | 'HEO'>
  statuses: Set<'OPERATIONAL' | 'NON-OPERATIONAL' | 'UNKNOWN' | 'PARTIAL'>
  launchYearMin: number         // 1957
  launchYearMax: number         // current year
}
```

All predicates are AND-combined. An object is visible only if it passes
ALL active filters.

### Altitude Filter Note
The altitude filter operates on the object's CURRENT propagated altitude
(dynamic), not a static TLE-derived apogee/perigee. This means a highly
elliptical object may enter or leave the filter window as it moves.
Re-evaluation of altitude filter happens every 5 simulation seconds.

### Acceptance Criteria
```
GIVEN all filters are at default (show everything)
WHEN the filter is applied
THEN all catalog objects are visible (scale = (1,1,1))

GIVEN type filter is set to "DEBRIS only"
WHEN applied
THEN only objects with type = DEBRIS are visible; others have scale (0,0,0)

GIVEN altitude filter is set to 400–600km
WHEN applied
THEN only objects currently within that altitude band are visible

GIVEN filters reduce the set to 0 visible objects
WHEN applied
THEN show a non-blocking notice: "NO OBJECTS MATCH CURRENT FILTERS"
  and the [ APPLY FILTERS ] button returns to its default state
```

---

## F-09 — Density Heatmap Layer

### Description
A visual overlay that renders altitude-banded density rings around Earth,
colored by object density from the --color-heat spectrum. Toggled via the
Layers panel. Updates every 10 simulation seconds.

### Computation
```
For each altitude band B (0km, 50km, 100km, ..., 2000km):
  count[B] = number of currently VISIBLE objects with altitude in [B, B+50km)

densityMax = max(count[B] for all B)
heatLevel[B] = round(count[B] / densityMax * 9)  // 0–9 index into heat scale
```

### Geometry
For each band with heatLevel > 0:
- `TorusGeometry(radius: (6371 + B + 25) / 6371, tube: 25/6371 * heatLevel,
   radialSegments: 4, tubularSegments: 128)`
- Material: `MeshBasicMaterial`, color from `--color-heat-N`,
  transparent: true, opacity: `0.08 + (heatLevel / 9 * 0.25)`
- Rendered behind all object points (renderOrder: -1)

### Performance
Only bands with at least 1 object are rendered. Empty bands produce no
geometry. Geometry is recomputed (disposed + recreated) every 10 sim-seconds
or on filter change.

### Acceptance Criteria
```
GIVEN the heatmap layer is toggled ON
WHEN the default unfiltered catalog is loaded
THEN the 550–600km altitude band renders as one of the highest density bands
  (reflecting the Starlink shell concentration in real-world data)

GIVEN filters change the visible object set
WHEN the filter is applied
THEN heatmap recomputes within one 10-second update cycle
```

---

## F-10 — Status Bar HUD

### Description
Persistent top-left overlay displaying application identity and live data
status. Always visible. Never interactive (read-only display).
Spec in F-007 of User Journey document.

### Data Refresh
- `TRACKED OBJECTS`: updates whenever filter state changes (shows visible
  count if filters active, total count if no filters)
- `TLE UPDATED`: derives from `metadata.fetchedAt` in the catalog response;
  formatted as human-readable elapsed time; updates every 60 wall-clock seconds
- `SIMULATION`: current simulation epoch formatted as
  `YYYY-MM-DD  HH:MM:SS UTC`; updates every rendered frame

### Acceptance Criteria
```
GIVEN the TLE cache is 90 minutes old
WHEN the status bar renders
THEN "TLE UPDATED" displays "90 MINUTES AGO" in --color-text-base

GIVEN a filter reduces visible objects from 15,247 to 3,400
WHEN the filter is applied
THEN "TRACKED OBJECTS" updates to "3,400" within one frame
```

---

## F-11 — Conjunction Results Panel

### Description
The right-edge panel that displays scan results. Covered extensively in
F-004 of User Journey document. This entry specifies the data contract
and rendering details.

### Event Card Sort Order
Default: by `score` descending (most dangerous first).
The user cannot re-sort in v1.0.

### Visual Severity Indicator
Each event card has a left border accent:
- 1px left border, color from luminance scale:
  CRITICAL: `--color-text-star`
  HIGH:     `--color-text-bright`
  MODERATE: `--color-text-base`
  LOW:      `--color-text-dim`
This is the ONLY place a "severity color" is used — and it's still
achromatic. No red/green/amber ever appears in this UI.

### Pulsing Objects (3D Scene)
Objects involved in CRITICAL conjunction events receive a continuous
scale pulse applied in the render loop:
```javascript
const pulse = 1.0 + 0.6 * Math.sin(Date.now() / 700)
// Applied to the instance's matrix scale
```

### Acceptance Criteria
```
GIVEN a scan returns 47 conjunction events
WHEN the panel renders
THEN all 47 events are listed in a scrollable list, highest score first

GIVEN zero events are returned
WHEN the panel renders
THEN display the empty state message — no event list, no scroll area
```

---

## F-12 — "Jump to Event" Navigation

### Description
From any conjunction event card, the user can warp the simulation time
and camera to witness the event as it unfolds. Full UX in F-004 Step 5.

### Time Jump Behavior
1. Set simulation epoch to `event.closestApproachEpochMs - (5 × 60 × 1000)`
   (5 minutes before event)
2. Set simulation speed to `60×`
3. At `epochMs >= event.closestApproachEpochMs - 30000` (30s before):
   gradually reduce speed: lerp from 60× to 1× over 30 sim-seconds
4. At `epochMs >= event.closestApproachEpochMs`: pause (speed = 0)
5. Trigger "closest approach" visual pulse at midpoint

### Camera Jump
Camera lerps to midpoint of `event.positionA` and `event.positionB`,
at a distance of `max(miss_distance * 10, 0.05)` from midpoint,
over 800ms, `--ease-space`.

### Acceptance Criteria
```
GIVEN the user clicks "JUMP TO EVENT" on a CRITICAL event
WHEN the animation completes
THEN:
  (a) simulation clock is paused at closest approach time
  (b) camera is focused on the two objects' positions
  (c) both object info panels are visible
  (d) the visual ripple pulse has played
```

---

## F-13 — Error & Degradation Handling

All error types and recovery flows fully specified in F-008 of the
User Journey document. Technical implementation notes:

- Global error boundary: React `ErrorBoundary` component wrapping the
  entire app, renders the "SYSTEM FAULT" fallback
- WebGL context loss: `renderer.domElement.addEventListener('webglcontextlost')`
  → pause render loop → attempt context restore after 2s
- Fetch errors: all `/api/` calls wrapped in a `fetchWithRetry` utility
  (3 retries, exponential backoff: 2s, 4s, 8s)
- Worker errors: `worker.onerror` handler triggers worker restart + 
  fallback to synchronous propagation

---

## F-14 — Loading & Initial Reveal Sequence

Full sequence specified in F-001 of the User Journey document.
Technical notes:

- Loading screen is pure HTML/CSS (no Three.js, no React hydration wait)
  rendered in the HTML shell's `<body>` background — visible before any
  JS executes
- Orbital ring animation: CSS `@keyframes` rotate, `animation: spin 3s
  linear infinite`
- Progressive object count: TLE response is streamed; client parses
  incrementally and updates the count display as lines are received
  using a `ReadableStream` text decoder
- Fade transition between loading screen and 3D canvas: coordinated
  with the first `renderer.render()` call completing successfully

### Acceptance Criteria
```
GIVEN the user navigates to the app on a 50Mbps connection
WHEN the page loads
THEN the loading screen is visible within 300ms of navigation

GIVEN all assets and TLE data have loaded
WHEN the first frame renders
THEN the loading overlay begins fading out — there is no flash of
  black between loading screen dismissal and canvas appearance
```

---

*End of Feature Inventory*
