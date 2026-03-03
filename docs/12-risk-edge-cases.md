# Kessler — Risk & Edge Case Register
**Version:** 1.0.0
**Status:** Authoritative
**Last Updated:** 2026-03-02
**Depends On:** 03-feature-inventory.md, 07-non-functional-requirements.md

---

## Overview

This document catalogs every known risk, technical ambiguity, and edge
case that was identified during specification. It is organized into four
categories:

1. **Data Risks** — problems originating from the TLE data source
2. **Computation Risks** — problems in orbital math and the workers
3. **Rendering Risks** — problems in the Three.js scene
4. **Infrastructure Risks** — problems in deployment and dependencies

Each entry has a severity rating, a likelihood rating, and a defined
mitigation that must be implemented. Entries marked **[IMPLEMENTED]**
have mitigations specified elsewhere in the documentation and must be
built. Entries marked **[MONITOR]** require awareness but no code
mitigation — only operational vigilance.

---

## Severity & Likelihood Scale
```
Severity:    CRITICAL / HIGH / MEDIUM / LOW
Likelihood:  HIGH (>50%) / MEDIUM (20–50%) / LOW (<20%)
```

---

## 1. Data Risks

---

### DR-01 — Celestrak Format Change
**Severity:** CRITICAL
**Likelihood:** LOW
**[MONITOR]**

Celestrak has changed its TLE distribution format twice in the last
decade. A format change would cause `tle-parser.ts` to silently produce
zero valid objects or throw during parse.

**Indicators:**
- `parseTLECatalog` returns `objects.length === 0` for a non-empty response
- `errors.length` spikes to match `objects.length`
- Health endpoint reports `tleCatalog.status: 'missing'`

**Mitigation:**
The parser validates each record independently and continues on error
rather than throwing globally. If more than 50% of records in a response
fail parsing, treat the entire response as invalid and fall back to cache.
Add a specific `PARSE_FAILURE_RATE_HIGH` log event when this threshold
is crossed so it is immediately visible in Vercel logs.
```typescript
// In tle-parser.ts — guard against catastrophic parse failure
const failureRate = errors.length / totalRecords
if (failureRate > 0.5) {
  throw new TLEParseError(
    0, '',
    `Catastrophic parse failure: ${Math.round(failureRate * 100)}% ` +
    `of records invalid. Possible format change.`
  )
}
```

---

### DR-02 — TLE Data Represents a Decayed Object
**Severity:** MEDIUM
**Likelihood:** HIGH
**[IMPLEMENTED]**

Celestrak's catalog sometimes contains objects that have already
re-entered the atmosphere but whose records have not yet been removed.
`satellite.js` returns `{ position: false }` or `NaN` components for
a decayed satrec at any epoch past its decay.

**Mitigation:**
Propagation worker checks each result for `NaN` or `false` before
packing into the `Float32Array`. Decayed objects are flagged with
`isDecayed: true` and their InstancedMesh instance scale is set to
`(0, 0, 0)`. They remain in the catalog but are invisible and excluded
from conjunction scans.

---

### DR-03 — Stale TLE Produces Incorrect Positions
**Severity:** HIGH
**Likelihood:** MEDIUM
**[IMPLEMENTED]**

SGP4 propagation accuracy degrades significantly beyond 7 days from
the TLE epoch due to unmodeled perturbations (atmospheric drag, solar
radiation pressure, lunar/solar gravity). At 14+ days, LEO object
position errors can exceed 100km.

**Mitigation:**
- `isTLEStale` flag set when `tleEpoch` is > 7 days from current
  simulation epoch
- Info panel shows a visible warning for stale objects
- At simulation times > 30 days from TLE epoch, a global warning
  banner is shown on the timeline scrubber
- This is a fundamental limitation of SGP4 from public TLE data —
  not a bug, but it must be clearly communicated to users

**Edge Case:**
A user scrubs the timeline to a date 6 months in the future. All TLE
data is now hopelessly stale. The simulation still runs — positions
are computed and rendered — but the warning banner must be prominent
and persistent. Do not prevent time travel; disclose the accuracy limit.

---

### DR-04 — NORAD ID Collision in Parsed Catalog
**Severity:** MEDIUM
**Likelihood:** LOW

Celestrak has historically published duplicate NORAD IDs in edge cases
(two fragments assigned the same ID temporarily during tracking updates).
The `catalogIndex` Map uses NORAD ID as key, so a duplicate would silently
overwrite the first record.

**Mitigation:**
During catalog parsing, check for duplicate NORAD IDs. If a duplicate
is detected, keep the record with the more recent TLE epoch and log a
`DUPLICATE_NORAD_ID` warning. Do not throw — the catalog is still valid.
```typescript
// In store/catalog.ts — during catalog build
if (catalogIndex.has(record.noradId)) {
  const existing = catalogIndex.get(record.noradId)!
  if (record.elements.tleEpoch > existing.elements.tleEpoch) {
    catalogIndex.set(record.noradId, record)
  }
  console.warn(JSON.stringify({
    level: 'warn',
    event: 'DUPLICATE_NORAD_ID',
    metadata: { noradId: record.noradId }
  }))
  continue
}
```

---

### DR-05 — Celestrak Rate Limiting During High Traffic
**Severity:** HIGH
**Likelihood:** MEDIUM
**[IMPLEMENTED]**

Celestrak has a documented policy of rate-limiting or blocking IPs
that make excessive automated requests. If a viral traffic event causes
many concurrent users to trigger cache misses simultaneously, the
server could make hundreds of simultaneous requests to Celestrak.

**Mitigation:**
The cache stampede is prevented architecturally: the client never
triggers a Celestrak fetch. Only the cron job refreshes the cache.
Client requests that miss the cache serve stale data or the demo dataset.
No user action can cause a Celestrak request. The `User-Agent` header
identifies the application per Celestrak's guidelines.

---

### DR-06 — Demo Catalog is Outdated at Build Time
**Severity:** LOW
**Likelihood:** HIGH
**[MONITOR]**

The `demo-catalog.json` is a snapshot bundled at build time. Over time,
the objects in it will diverge significantly from reality as satellites
are launched, decommissioned, and debris evolves.

**Mitigation:**
The demo catalog is only served when all live data sources fail — an
extreme fallback. Its purpose is to demonstrate the application's
functionality, not to be accurate. The persistent banner clearly labels
it as demo data. Update the demo catalog snapshot as part of major
release builds by running a one-time fetch and committing the result.

---

## 2. Computation Risks

---

### CR-01 — Conjunction Scan O(n²) Worst Case
**Severity:** HIGH
**Likelihood:** MEDIUM
**[IMPLEMENTED]**

The naive conjunction detection approach tests all pairs of objects —
O(n²) complexity. For 15,000 objects this is ~112 million pair tests
per epoch, multiplied by 6 epochs = ~675 million tests. This would
take minutes, not seconds.

**Mitigation:**
Spatial grid partitioning (documented in Feature Inventory F-06) reduces
candidate pairs to ~50k–200k in practice. The algorithm is correct by
construction: any pair not sharing a grid cell cannot be within the
10km threshold, so no valid conjunctions are missed by the filter.

**Remaining Risk:**
In highly congested orbital shells (550–600km Starlink band), many
objects share grid cells simultaneously, degrading the partitioning
benefit. If the filtered set is concentrated in this band, scan time
may approach the 3-second threshold. This is monitored via worker
timing logs. If scan time consistently exceeds 2.5 seconds, reduce
the default scan window from 72h to 48h.

---

### CR-02 — Web Worker Transfer Overhead
**Severity:** MEDIUM
**Likelihood:** LOW

The `Float32Array` of 15,000 × 3 positions is ~180KB. Transferred
(not cloned) via the `Transferable` interface, this is a zero-copy
operation. However, if the worker buffer is accidentally cloned
(e.g. `postMessage(msg)` instead of `postMessage(msg, [buffer])`),
the copy adds ~5ms per frame at 60fps, consuming 30% of the frame
budget for data transfer alone.

**Mitigation:**
Always use the `Transferable` form of `postMessage`. Add a dev-only
assertion that validates the buffer size of the received message:
```typescript
// In propagation.worker.ts — always transfer, never clone
const positions = new Float32Array(objectCount * 3)
// ... fill positions ...
self.postMessage(
  { type: 'POSITIONS', positions, epochMs },
  [positions.buffer]  // CRITICAL: transfer the buffer, do not clone
)
```

The TypeScript type for the message handler enforces the buffer
is transferred by checking `positions.buffer.byteLength === 0`
after `postMessage` — a transferred buffer's length becomes 0.

---

### CR-03 — Propagation Worker Starving the Main Thread
**Severity:** HIGH
**Likelihood:** LOW

If the propagation worker falls behind the main thread's request rate
(e.g. at 10,000× time warp where new positions are needed every frame),
a queue of unprocessed propagation requests builds up. The main thread
cannot apply positions faster than the worker delivers them, causing
objects to appear frozen while the simulation clock advances.

**Mitigation:**
The main thread never queues multiple outstanding propagation requests.
It tracks whether a propagation result is pending and skips sending
a new request until the previous one resolves. The simulation clock
still advances — only position updates are throttled to worker capacity.
```typescript
// In SceneManager.ts
let isPropagationPending = false

function onAnimationFrame() {
  const newEpoch = clock.tick(performance.now())

  if (!isPropagationPending) {
    isPropagationPending = true
    propagationWorker.postMessage(
      { type: 'PROPAGATE_BATCH', tles: visibleTLEs, epochMs: newEpoch },
      [/* transferables */]
    )
  }
  // Render with last known positions regardless
  renderer.render(scene, camera)
}

propagationWorker.onmessage = (e) => {
  applyPositions(e.data.positions)
  isPropagationPending = false
}
```

---

### CR-04 — Floating Point Precision at GEO Distances
**Severity:** MEDIUM
**Likelihood:** MEDIUM

At GEO altitude (35,786km), the ECI position values in kilometers are
large numbers (~42,164km from Earth center). When divided by 6371 to
get scene units (~6.617), standard 32-bit float precision is sufficient.
However, the Three.js scene camera uses 64-bit doubles internally, while
`Float32Array` position buffers use 32-bit floats. At GEO distances,
32-bit float quantization causes ~1km positional jitter when zoomed in.

**Mitigation:**
The `logarithmicDepthBuffer: true` renderer option is already specified
in the architecture document. This resolves z-fighting at multiple
scales. For GEO position precision: the 1km jitter is imperceptible at
the zoom distances where GEO objects are typically viewed. This is a
known and accepted limitation. No code mitigation required; document
it in the README as a known limitation.

---

### CR-05 — SGP4 Failure for Deep-Space Objects (SDP4)
**Severity:** LOW
**Likelihood:** MEDIUM

Objects with orbital periods > 225 minutes (roughly MEO and above)
require the SDP4 propagator rather than SGP4. `satellite.js` handles
this automatically via an internal flag in the `satrec` object set
during `twoline2satrec()`. No special handling is required in application
code. However, if `satellite.js` is updated and this behavior changes,
deep-space objects would silently produce incorrect positions.

**Mitigation:**
The propagation worker unit test suite includes a GEO object (NORAD ID
in the GPS constellation, ~20,200km) alongside the ISS LEO test case.
This test will catch any regression in SDP4 handling on library updates.

---

### CR-06 — Conjunction False Positives for Formation-Flying Satellites
**Severity:** MEDIUM
**Likelihood:** HIGH

Constellations like Starlink fly satellites in tight formation — some
separated by only 1–5km intentionally. The conjunction engine will
detect these as CRITICAL or HIGH severity events, flooding the results
panel with false alarms that obscure genuinely dangerous conjunctions.

**Mitigation:**
Filter conjunction results to exclude pairs from the same launch
(matching COSPAR ID prefix before the fragment designator). Two
satellites sharing the same launch designator prefix (e.g.
`2021-044*`) are assumed to be intentionally co-orbital and their
conjunctions are suppressed from results.
```typescript
// In conjunction.worker.ts — pre-filter candidate pairs
function isCoOrbital(cosparA: string, cosparB: string): boolean {
  // Extract launch designator: "2021-044AW" → "2021-044"
  const launchA = cosparA.substring(0, 8)
  const launchB = cosparB.substring(0, 8)
  return launchA === launchB
}

// Skip pair if co-orbital
if (isCoOrbital(objectA.cosparId, objectB.cosparId)) continue
```

**Residual Risk:**
This filter may suppress a genuine conjunction between two satellites
from the same launch whose orbits have diverged due to maneuvers. This
is an acceptable trade-off — formation-flying pairs generate 10–50×
more false positives than genuine risk events in the Starlink band.

---

### CR-07 — Simulation Clock Drift at Extreme Speed
**Severity:** LOW
**Likelihood:** MEDIUM

At 10,000× speed, a single 16ms frame advances the simulation by 160
seconds. If the frame rate drops (e.g. due to a conjunction scan running
simultaneously), a 100ms frame advances the simulation by 1,000 seconds
— nearly 17 minutes of simulated time per real frame. Over a session,
this can cause the simulation to drift far beyond the ±7 day scrubber
bounds.

**Mitigation:**
Cap the maximum wall-clock delta used in any single `clock.tick()`
call to 100ms, regardless of actual frame time. This prevents a single
stalled frame from causing a large time jump.
```typescript
tick(wallClockNow: number): number {
  const rawDelta = wallClockNow - this.lastFrameTime
  const clampedDelta = Math.min(rawDelta, 100)  // max 100ms wall time per tick
  const simDelta = clampedDelta * this.speed
  this.epochMs = Math.max(
    this.minEpochMs,
    Math.min(this.maxEpochMs, this.epochMs + simDelta)
  )
  this.lastFrameTime = wallClockNow
  return this.epochMs
}
```

---

## 3. Rendering Risks

---

### RR-01 — InstancedMesh Instance Count Must Be Set at Creation
**Severity:** CRITICAL
**Likelihood:** HIGH
**[IMPLEMENTED]**

Three.js `InstancedMesh` requires the maximum instance count to be
specified at creation time. It cannot be resized dynamically. If the
TLE catalog has 15,247 objects today and 16,000 next month, the mesh
created with 15,247 instances will silently clip the extra objects.

**Mitigation:**
Create all `InstancedMesh` objects with a fixed maximum count of
**25,000 instances** per type, regardless of the current catalog size.
Unused instances are hidden by setting their scale to `(0,0,0)`.
25,000 covers the realistic upper bound of the public TLE catalog
for the foreseeable future.
```typescript
// scene/OrbitalObjects.ts
const MAX_INSTANCES = 25000  // fixed ceiling — never resize

activeMesh = new THREE.InstancedMesh(geometry, material, MAX_INSTANCES)
debrisMesh = new THREE.InstancedMesh(geometry, material, MAX_INSTANCES)
rocketMesh = new THREE.InstancedMesh(geometry, material, MAX_INSTANCES)

// Hide all instances initially
const hiddenMatrix = new THREE.Matrix4().makeScale(0, 0, 0)
for (let i = 0; i < MAX_INSTANCES; i++) {
  activeMesh.setMatrixAt(i, hiddenMatrix)
}
activeMesh.instanceMatrix.needsUpdate = true
```

---

### RR-02 — WebGL Context Loss During Long Sessions
**Severity:** HIGH
**Likelihood:** LOW

Browsers reclaim WebGL contexts when the system is under GPU memory
pressure, when the page is backgrounded for extended periods, or on
GPU driver resets. An unhandled context loss event produces a black
canvas with no error message.

**Mitigation:**
Register a `webglcontextlost` handler on the canvas element. On loss:
pause the render loop and display an overlay. On `webglcontextrestored`:
reinitialize the renderer, recreate all geometry and textures, and
resume the render loop.
```typescript
// scene/SceneManager.ts
renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault()  // Required to allow context restoration
  isRenderLoopActive = false
  showContextLostOverlay()
}, false)

renderer.domElement.addEventListener('webglcontextrestored', () => {
  reinitializeScene()
  isRenderLoopActive = true
  requestAnimationFrame(animate)
}, false)
```

---

### RR-03 — Z-Fighting Between Earth Surface and Atmosphere Mesh
**Severity:** MEDIUM
**Likelihood:** HIGH
**[IMPLEMENTED]**

The atmosphere mesh (radius 1.012) and Earth surface mesh (radius 1.0)
are very close. At certain camera angles with a standard depth buffer,
z-fighting produces flickering artifacts on the Earth's limb.

**Mitigation:**
`logarithmicDepthBuffer: true` is set on the renderer (specified in
Architecture document). This allocates depth buffer precision
logarithmically rather than linearly, resolving z-fighting across
the extreme scale range of LEO (1.06 units) to GEO (6.6 units) and
the near-surface atmosphere (1.012 units).

---

### RR-04 — Raycasting Miss Rate on Dense Object Clusters
**Severity:** MEDIUM
**Likelihood:** HIGH

In the 550–600km Starlink band, thousands of objects are clustered
within a small screen-space region when zoomed out. A click in this
region may return an unexpected object — the nearest to the camera ray,
which may not be the visually "topmost" rendered point.

**Mitigation:**
This is a fundamental limitation of 3D raycasting with point primitives.
The behavior is documented and accepted. When multiple objects are within
the raycaster threshold of the click ray, the closest to the camera is
selected — this is the most geometrically defensible choice. No special
disambiguation UI is planned for v1.0.

---

### RR-05 — Earth Texture Memory on Low-VRAM Devices
**Severity:** MEDIUM
**Likelihood:** MEDIUM

The four 2K Earth textures (diffuse, specular, normal, cloud) load
approximately 32MB of GPU texture memory uncompressed. On integrated
graphics with shared system memory (e.g. 128MB VRAM allocation), this
consumes a significant fraction of available GPU memory alongside the
InstancedMesh buffers.

**Mitigation:**
All textures use `THREE.LinearMipMapLinearFilter` for minification
(mipmapping), which reduces memory access patterns. Textures are loaded
with `texture.generateMipmaps = true` (Three.js default).
If GPU memory pressure is detected (monitored via WebGL debug info),
consider offering a low-quality mode that substitutes 1K textures.
This is not implemented in v1.0 — it is a future optimization if
user reports indicate widespread performance issues on low-end devices.

---

### RR-06 — Conjunction Lines Rendering Order With InstancedMesh
**Severity:** LOW
**Likelihood:** MEDIUM

`LineSegments` objects for conjunction lines may render behind
`InstancedMesh` point objects at certain camera angles due to depth
buffer interactions, causing conjunction lines to appear to disappear
behind the object cloud.

**Mitigation:**
Set `renderOrder: 1` on the conjunction `LineSegments` object and
`renderOrder: 0` on all `InstancedMesh` objects. Also set
`depthTest: false` on the conjunction line material — conjunction
lines should always be visible regardless of depth, as they represent
predicted future positions rather than current geometry.

---

## 4. Infrastructure Risks

---

### IR-01 — Vercel Serverless Cold Start Latency
**Severity:** MEDIUM
**Likelihood:** MEDIUM

Vercel serverless functions experience cold starts after periods of
inactivity. A cold start on `/api/tle/catalog` can add 1–3 seconds
to the initial load time, significantly impacting the first-render
target of < 4,500ms.

**Mitigation:**
- The TLE catalog endpoint serves primarily from Redis cache — even
  a cold start still executes a fast Redis read rather than a Celestrak
  fetch
- Vercel's Edge Runtime can be used for the catalog route if cold starts
  prove problematic — Edge functions have no cold start but have a 25MB
  response size limit (acceptable for the catalog response)
- The frontend shows a loading animation during this period — the user
  is not staring at a blank screen

---

### IR-02 — Upstash Redis Free Tier Limits
**Severity:** MEDIUM
**Likelihood:** MEDIUM

The Upstash free tier has limits: 10,000 commands/day and 256MB storage.
A TLE catalog response is ~500KB–2MB serialized. With 4–5 Redis reads
per day (cron writes + client reads), the command limit is well within
bounds. However, if traffic scales and the cache miss rate increases,
Redis reads could consume the daily command budget.

**Mitigation:**
The HTTP `Cache-Control: max-age=3600, stale-while-revalidate=3600`
header on the catalog response means browsers and CDN edge nodes cache
the response for up to 1 hour. Most returning users within a session
never hit the API again. The Vercel CDN also caches the API response
at the edge, further reducing Redis reads.

Monitor daily command usage in the Upstash dashboard. Upgrade to the
paid tier ($0.20 per 100k commands) if usage approaches the free limit
— the cost is negligible.

---

### IR-03 — Vercel Build Minute Exhaustion
**Severity:** LOW
**Likelihood:** LOW
**[MONITOR]**

Vercel's free tier provides 6,000 build minutes per month. With active
development generating multiple PRs daily (each creating a preview
deployment), this limit could be reached. Each build takes approximately
90 seconds with the full Next.js production build.

**Mitigation:**
The `concurrency.cancel-in-progress: true` CI setting cancels
superseded runs on rapid pushes. Dependabot patch-update grouping
reduces automated PR frequency. Monitor build minute consumption
in the Vercel dashboard. If limits are approached, disable preview
deployments for `docs/` and `chore/` branches.

---

### IR-04 — Celestrak as Single Point of Failure for Live Data
**Severity:** HIGH
**Likelihood:** LOW

Celestrak is operated by Dr. T.S. Kelso as a personal project with
community funding. It has experienced extended outages historically.
It is the sole upstream data source for the live TLE catalog.

**Mitigation (v1.0):**
Aggressive caching (2-hour TTL, serve-stale policy) means a Celestrak
outage of up to several days is handled transparently for users. The
demo dataset serves as the final fallback.

**Future mitigation (v1.1):**
Add Space-Track.org as a secondary data source. Space-Track requires
a free account and has a more complex authentication flow, but is
operated by the US Space Force and has significantly higher uptime
guarantees. The `fetch-celestrak.ts` module is designed to be swapped
with a `fetch-spacetrack.ts` implementation without changing any
other code.

---

## 5. Known Limitations (Accepted, Not Mitigated)

These are documented limitations of the v1.0 system. They are known,
understood, and intentionally not mitigated in this release. They must
be disclosed in the README.

| Limitation                                    | Reason Accepted                              |
|-----------------------------------------------|----------------------------------------------|
| Sub-10cm debris not tracked                   | Not in public TLE catalog — no data source   |
| SGP4 accuracy degrades past 7 days            | Fundamental algorithm limit — not a bug      |
| No maneuver prediction (satellites can dodge) | Out of scope — requires proprietary data     |
| Phone form factor not supported               | WebGL + 15k objects unusable on phone GPU    |
| No offline mode                               | App requires TLE fetch on first load         |
| GEO position 32-bit float jitter (~1km)       | Imperceptible at normal GEO zoom distances   |
| Formation-flying pairs may still appear in results | Co-orbital filter uses COSPAR prefix only |

---

## 6. Future Refactor Flags

Items in the current implementation that are correct for v1.0 but will
need revisiting as the product scales. These are not bugs — they are
deliberate simplifications with known future cost.

| Flag                                  | Current Approach               | Future Approach When Triggered               |
|---------------------------------------|--------------------------------|----------------------------------------------|
| `REFACTOR-01`: Linear epoch interpolation in conjunction scan | Interpolate between 6 epochs | Replace with Runge-Kutta numerical integration if miss-distance false negative rate proves too high |
| `REFACTOR-02`: Full catalog re-propagation on TLE refresh | Discard and rebuild all SatRecords | Diff old vs new TLE data and update only changed records |
| `REFACTOR-03`: Single Redis key per catalog group | One key per group | Shard by object type + altitude band for faster partial reads |
| `REFACTOR-04`: Heatmap geometry rebuilt from scratch every 10s | Dispose + recreate TorusGeometry | Morph/update existing geometry buffer in-place |
| `REFACTOR-05`: All 25k InstancedMesh instances initialized at startup | Scale(0,0,0) for unused instances | Lazy initialization — create instances as catalog loads |

---

*End of Risk & Edge Case Register*
