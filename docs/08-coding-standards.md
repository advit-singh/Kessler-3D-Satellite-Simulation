# Kessler — Coding Standards
**Version:** 1.0.0
**Status:** Authoritative
**Last Updated:** 2026-03-02
**Depends On:** 06-system-architecture.md

---

## Overview

These standards are the law of the codebase. Every file Copilot generates,
every function it writes, and every pattern it reaches for must conform to
these rules. When a rule conflicts with a library's default pattern or a
common internet example, the rule wins.

The goal is a codebase that reads as if one disciplined engineer wrote
every line of it.

---

## 1. Language & TypeScript Rules

### 1.1 Strictness

The `tsconfig.json` enforces maximum strictness. No exceptions.
```json
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true,
    "exactOptionalPropertyTypes": true,
    "forceConsistentCasingInFileNames": true
  }
}
```

`noUncheckedIndexedAccess` means every array index access returns
`T | undefined`. Handle it. Do not use the non-null assertion operator
(`!`) to suppress this — write the actual guard.

### 1.2 Type Declarations
```typescript
// ✅ Prefer type over interface for data shapes
type SatelliteRecord = {
  noradId: number
  name: string
}

// ✅ Use interface only for shapes that will be extended/implemented
interface WorkerMessageHandler {
  onMessage(event: MessageEvent): void
  onError(event: ErrorEvent): void
}

// ❌ Never use `any`
function process(data: any) { ... }

// ✅ Use `unknown` and narrow it
function process(data: unknown) {
  if (!isSatelliteRecord(data)) throw new Error('Invalid data shape')
  // data is now SatelliteRecord
}

// ❌ Never use non-null assertion unless Three.js API makes it unavoidable
const el = document.getElementById('canvas')!

// ✅ Assert with a guard
const el = document.getElementById('canvas')
if (!el) throw new Error('Canvas element not found')
```

### 1.3 Enums

Do not use TypeScript `enum`. Use `as const` objects instead.
Enums produce surprising runtime behavior and complicate tree-shaking.
```typescript
// ❌ Never
enum ObjectType {
  Payload = 'PAYLOAD',
  Debris = 'DEBRIS'
}

// ✅ Always
const OBJECT_TYPES = {
  PAYLOAD: 'PAYLOAD',
  ROCKET_BODY: 'ROCKET_BODY',
  DEBRIS: 'DEBRIS',
  UNKNOWN: 'UNKNOWN'
} as const

type ObjectType = typeof OBJECT_TYPES[keyof typeof OBJECT_TYPES]
```

### 1.4 Imports
```typescript
// Order (enforced by ESLint import/order rule):
// 1. Node built-ins
// 2. External packages
// 3. Internal absolute imports (e.g. @/store/catalog)
// 4. Relative imports
// 5. Type-only imports (last)

import { useState } from 'react'
import * as THREE from 'three'
import { useCatalogStore } from '@/store/catalog'
import { formatAltitude } from '../utils/format'
import type { SatelliteRecord } from '@/types'

// ✅ Always use type imports for type-only usage
import type { ConjunctionEvent } from '@/types'

// ❌ Never import entire Three.js namespace when only one class is needed
// (exception: THREE namespace is so pervasive in scene files it is acceptable)
import { Vector3 } from 'three'  // ✅ in non-scene utility files
import * as THREE from 'three'    // ✅ in scene/ files only
```

### 1.5 Exports
```typescript
// ✅ Named exports everywhere — no default exports
// Exception: Next.js page components and API route handlers MUST
// use default exports (framework requirement)

// store/catalog.ts
export const useCatalogStore = create(...)
export type { CatalogStore }

// app/page.tsx (Next.js requirement)
export default function Page() { ... }

// ❌ Never
export default function buildIndex() { ... }  // in a utility file
```

---

## 2. Naming Conventions

### 2.1 General Rules

| Construct                  | Convention         | Example                              |
|----------------------------|--------------------|--------------------------------------|
| Variables                  | camelCase          | `satelliteRecord`, `epochMs`         |
| Constants (module-level)   | SCREAMING_SNAKE    | `SPEED_STEPS`, `EARTH_RADIUS_KM`     |
| Functions                  | camelCase          | `propagateBatch`, `buildSceneIndex`  |
| React components           | PascalCase         | `InfoPanel`, `ConjunctionEventCard`  |
| Types and interfaces       | PascalCase         | `SatelliteRecord`, `FilterState`     |
| Zustand stores             | camelCase + Store  | `useCatalogStore`, `useFilterStore`  |
| Custom hooks               | use + PascalCase   | `useSelectedObject`, `useSimClock`   |
| Three.js scene classes     | PascalCase         | `EarthMesh`, `OrbitalObjects`        |
| Worker files               | kebab-case.worker  | `propagation.worker.ts`              |
| CSS custom properties      | kebab-case         | `--color-text-star`, `--panel-blur`  |
| Event names (workers)      | SCREAMING_SNAKE    | `PROPAGATE_BATCH`, `SCAN_COMPLETE`   |
| Test files                 | same name + .test  | `tle-parser.test.ts`                 |

### 2.2 Units in Variable Names

Any variable holding a physical quantity must include its unit as a
suffix. This prevents the classic km/m/scene-unit confusion that would
corrupt orbital positions.
```typescript
// ✅ Required
const altitude_km = 408.3
const speed_km_s = 7.66
const period_min = 92.4
const distance_m = 350000
const epochMs = Date.now()        // milliseconds since Unix epoch
const durationMs = 4821           // milliseconds

// ❌ Never
const altitude = 408.3            // km? m? scene units?
const speed = 7.66                // km/s? m/s?
```

Exception: `scenePosition` / `scenePos` are understood to be in scene
units (1 unit = 6371km) without a suffix, as "scene" is the unit context.

### 2.3 Boolean Variable Names

Boolean variables and props must start with `is`, `has`, `should`, or
`can`. No exceptions.
```typescript
// ✅
const isVisible = true
const hasConjunctionRisk = false
const shouldRerender = true
const canSelectObject = true

// ❌
const visible = true
const conjunctionRisk = false
```

### 2.4 Three.js Scratch Objects

Reusable Three.js math objects (created once, reused per frame to
avoid garbage collection) are prefixed with `_`:
```typescript
// scene/OrbitalObjects.ts
const _matrix = new THREE.Matrix4()    // scratch — reused every frame
const _position = new THREE.Vector3()  // scratch — reused every frame
const _color = new THREE.Color()       // scratch — reused every frame

// Used inside the update loop:
_position.set(x, y, z)
_matrix.setPosition(_position)
mesh.setMatrixAt(i, _matrix)
```

This convention signals to every reader: this object is mutated in place
and should never be held by reference outside the function scope it is
used in.

---

## 3. File & Module Structure

### 3.1 File Length

- **Hard limit: 300 lines per file.** If a file exceeds 300 lines, it
  must be split into focused sub-modules.
- Exception: generated files (e.g. a large static dataset) are exempt.
- Three.js scene manager files (`SceneManager.ts`) may extend to 400
  lines if splitting would require passing too many cross-cutting
  references between modules.

### 3.2 Function Length

- **Soft limit: 40 lines per function.** Functions exceeding this are a
  signal to extract sub-functions with descriptive names.
- **Hard limit: 80 lines per function.** No function may exceed 80 lines
  regardless of context.
- Arrow functions assigned to variables follow the same limits.

### 3.3 Module Responsibility

Each file has exactly one responsibility. The file name describes that
responsibility completely.
```
// ✅ Clear single responsibility
tle-parser.ts          → parse raw TLE text into TLEObject[]
orbital-math.ts        → pure math functions for orbital mechanics
redis-cache.ts         → read/write TLE data from Redis

// ❌ Mixed responsibilities
tle-utils.ts           → vague; could contain anything
helpers.ts             → banned filename — too generic
```

---

## 4. Error Handling

### 4.1 The Golden Rule

**Never swallow errors silently.** Every `catch` block must either:
1. Re-throw the error (possibly wrapped with additional context), OR
2. Handle the error with a defined fallback AND log it
```typescript
// ✅ Re-throw with context
try {
  const data = await fetchTLEGroup('all')
} catch (err) {
  throw new Error(`Failed to fetch TLE group 'all': ${String(err)}`)
}

// ✅ Handle with fallback + log
try {
  await redis.set(key, value)
} catch (err) {
  console.error(JSON.stringify({
    level: 'error',
    event: 'REDIS_WRITE_FAILED',
    timestamp: new Date().toISOString(),
    metadata: { key, error: String(err) }
  }))
  // Continue — falling back to in-memory cache
  inMemoryCache.set(key, value)
}

// ❌ Never
try {
  await doSomething()
} catch {
  // silent
}

// ❌ Never (no logging)
try {
  await doSomething()
} catch {
  return null
}
```

### 4.2 Custom Error Classes

Define typed error classes for domain-specific failures. Do not throw
raw `Error` objects from library code.
```typescript
// lib/errors.ts

export class CelestrakFetchError extends Error {
  constructor(
    public readonly group: string,
    public readonly statusCode: number | null,
    public readonly attempt: number,
    message: string
  ) {
    super(message)
    this.name = 'CelestrakFetchError'
  }
}

export class TLEParseError extends Error {
  constructor(
    public readonly lineNumber: number,
    public readonly rawLine: string,
    message: string
  ) {
    super(message)
    this.name = 'TLEParseError'
  }
}

export class PropagationError extends Error {
  constructor(
    public readonly noradId: number,
    message: string
  ) {
    super(message)
    this.name = 'PropagationError'
  }
}
```

### 4.3 API Route Error Handling

Every Next.js API route handler wraps its body in a top-level try/catch.
Error responses always use the standard error envelope (defined in
Document 4).
```typescript
// app/api/tle/catalog/route.ts
export async function GET(request: Request) {
  try {
    // ... handler logic
    return Response.json(data, { status: 200 })
  } catch (err) {
    const isCelestrakError = err instanceof CelestrakFetchError
    
    console.error(JSON.stringify({
      level: 'error',
      event: 'API_HANDLER_ERROR',
      timestamp: new Date().toISOString(),
      metadata: { route: '/api/tle/catalog', error: String(err) }
    }))

    return Response.json({
      error: {
        code: isCelestrakError ? 'TLE_FETCH_FAILED' : 'INTERNAL_ERROR',
        message: isCelestrakError
          ? 'Unable to fetch TLE data from upstream source.'
          : 'An unexpected error occurred.',
        retryable: true,
        timestamp: new Date().toISOString()
      }
    }, { status: isCelestrakError ? 503 : 500 })
  }
}
```

### 4.4 React Error Boundaries

The root layout wraps the application in an `ErrorBoundary` component.
Component-level errors do not crash the full page — they render the
"SYSTEM FAULT" fallback defined in the User Journey document.
```typescript
// components/ErrorBoundary.tsx
'use client'

import { Component, type ReactNode } from 'react'

type Props = { children: ReactNode }
type State = { hasError: boolean; errorId: string | null }

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, errorId: null }

  static getDerivedStateFromError(): Partial<State> {
    return { hasError: true }
  }

  componentDidCatch(error: Error) {
    // Sentry captures this automatically via @sentry/nextjs integration
    console.error('Unhandled component error:', error)
  }

  render() {
    if (this.state.hasError) {
      return <SystemFaultScreen />
    }
    return this.props.children
  }
}
```

---

## 5. Async Patterns

### 5.1 Async/Await Exclusively

All asynchronous code uses `async/await`. Promise chains (`.then().catch()`)
are prohibited except where a third-party library API forces them.
```typescript
// ✅
const data = await fetchCatalog()

// ❌
fetchCatalog().then(data => { ... }).catch(err => { ... })
```

### 5.2 Parallel Fetches

When multiple independent async operations are needed, run them in
parallel with `Promise.all`. Never chain independent awaits serially.
```typescript
// ✅ Parallel — both fetches run simultaneously
const [activeData, debrisData] = await Promise.all([
  fetchTLEGroup('active'),
  fetchTLEGroup('debris')
])

// ❌ Serial — debrisData fetch waits unnecessarily for activeData
const activeData = await fetchTLEGroup('active')
const debrisData = await fetchTLEGroup('debris')
```

### 5.3 Fetch Timeouts

All `fetch` calls must have an explicit timeout via `AbortSignal.timeout`.
Never make an unbounded network request.
```typescript
// ✅
const response = await fetch(url, {
  signal: AbortSignal.timeout(8000),  // 8 second hard timeout
  headers: { 'User-Agent': 'Kessler/1.0' }
})

// ❌ No timeout — request could hang indefinitely
const response = await fetch(url)
```

### 5.4 Web Worker Communication

Worker message passing is inherently callback-based. Wrap it in a Promise
for clean async/await usage at the call site:
```typescript
// utils/worker-bridge.ts
export function propagateBatch(
  worker: Worker,
  tles: TLEObject[],
  epochMs: number
): Promise<Float32Array> {
  return new Promise((resolve, reject) => {
    const handler = (event: MessageEvent<PropWorkerOutbound>) => {
      if (event.data.type === 'POSITIONS') {
        worker.removeEventListener('message', handler)
        resolve(event.data.positions)
      } else if (event.data.type === 'ERROR') {
        worker.removeEventListener('message', handler)
        reject(new PropagationError(0, event.data.message))
      }
    }
    worker.addEventListener('message', handler)
    worker.postMessage(
      { type: 'PROPAGATE_BATCH', tles, epochMs },
      // Transfer the underlying buffer if tles contains Float32Arrays
    )
  })
}
```

---

## 6. React Component Standards

### 6.1 Component Structure

Every React component file follows this exact section order:
```typescript
// 1. Imports
import { useState } from 'react'
import type { SatelliteRecord } from '@/types'

// 2. Types (props and any local types)
type InfoPanelProps = {
  record: SatelliteRecord
  onClose: () => void
}

// 3. Constants (local to this component)
const PANEL_WIDTH = 320

// 4. Component function
export function InfoPanel({ record, onClose }: InfoPanelProps) {
  // 4a. Hooks (always at top, never conditional)
  const [isExpanded, setIsExpanded] = useState(false)
  
  // 4b. Derived values (useMemo if expensive, plain const if cheap)
  const dataAgeLabel = formatDataAge(record.elements.tleEpoch)
  
  // 4c. Handlers (useCallback if passed as props to child components)
  const handleClose = () => {
    onClose()
  }
  
  // 4d. Render
  return (
    <aside aria-label="Object information panel">
      ...
    </aside>
  )
}

// 5. Sub-components (small, only used by this file)
function DataRow({ label, value }: { label: string; value: string }) {
  return (...)
}
```

### 6.2 Props
```typescript
// ✅ Explicit, narrow prop types
type TimelinBarProps = {
  epochMs: number
  speedIndex: number
  minEpochMs: number
  maxEpochMs: number
  onEpochChange: (epochMs: number) => void
  onSpeedChange: (speedIndex: number) => void
}

// ❌ Never spread unknown props
function Component({ ...props }: Record<string, unknown>) { ... }

// ❌ Never use prop drilling beyond 2 levels — use Zustand store instead
```

### 6.3 Conditional Rendering
```typescript
// ✅ Ternary for simple show/hide
{isSelected && <InfoPanel record={selectedRecord} />}

// ✅ Early return for complex conditional render
if (!isVisible) return null

// ❌ Avoid deeply nested ternaries
{a ? (b ? <X /> : <Y />) : <Z />}  // extract to a variable or function
```

### 6.4 Styling

All styling via Tailwind utility classes. No inline `style` objects
except for dynamic values that cannot be expressed as Tailwind classes
(e.g. `transform: translateX(${offset}px)`).
```typescript
// ✅ Tailwind for static styles
<div className="fixed top-0 left-0 z-50 p-4">

// ✅ Inline style only for dynamic computed values
<div
  className="fixed left-0 z-50"
  style={{ transform: `translateX(${slideOffset}px)` }}
>

// ❌ Never inline styles for values that could be a Tailwind class
<div style={{ position: 'fixed', padding: '16px' }}>
```

CSS custom properties (design tokens) are used in Tailwind config and
referenced via `var(--token-name)` in inline styles when Tailwind cannot
express the exact token value.

---

## 7. Three.js Specific Standards

### 7.1 Geometry and Material Lifecycle

Every piece of geometry or material created dynamically must have a
corresponding dispose call when it is removed from the scene. Failure to
dispose causes GPU memory leaks.
```typescript
// ✅ Always dispose on removal
function removeOrbitRing(scene: THREE.Scene, ring: THREE.Line) {
  scene.remove(ring)
  ring.geometry.dispose()
  ;(ring.material as THREE.Material).dispose()
}

// Pattern for components that create and destroy geometry:
class OrbitRing {
  private line: THREE.Line | null = null

  show(scene: THREE.Scene, points: THREE.Vector3[]) {
    this.hide(scene)  // always clean up before creating new
    const geometry = new THREE.BufferGeometry().setFromPoints(points)
    const material = new THREE.LineBasicMaterial({ ... })
    this.line = new THREE.Line(geometry, material)
    scene.add(this.line)
  }

  hide(scene: THREE.Scene) {
    if (!this.line) return
    scene.remove(this.line)
    this.line.geometry.dispose()
    ;(this.line.material as THREE.Material).dispose()
    this.line = null
  }
}
```

### 7.2 InstancedMesh Updates
```typescript
// ✅ Always set needsUpdate after modifying instance matrices or colors
mesh.setMatrixAt(i, matrix)
mesh.instanceMatrix.needsUpdate = true

mesh.setColorAt(i, color)
if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true

// ❌ Never modify instanced attributes without needsUpdate
// (changes will silently not appear on GPU)
```

### 7.3 Scene Object References

Scene objects managed by class instances (EarthMesh, OrbitalObjects etc.)
are created in a dedicated `init()` method and torn down in a `dispose()`
method. They are never created in constructors — init order matters and
must be explicit.

---

## 8. Formatting Rules

Enforced automatically by Prettier. These rules are documented here for
reference — do not override Prettier output manually.
```json
// .prettierrc
{
  "semi": false,
  "singleQuote": true,
  "trailingComma": "es5",
  "printWidth": 80,
  "tabWidth": 2,
  "arrowParens": "avoid"
}
```

Additional rules not covered by Prettier (enforced by ESLint):

- **No console.log in components.** `console.log` is only permitted in
  server-side lib files and utility scripts. Use structured logging
  (the log format in Document 7) wherever logging is needed.
- **No TODO comments in committed code.** Open a GitHub issue instead.
  `// TODO:` in committed code is a sign the feature is incomplete.
- **No commented-out code.** Delete it. Git history preserves it.
- **Magic numbers must be named constants.** Any numeric literal that
  is not `0`, `1`, `-1`, `2`, or `100` must be assigned to a named
  constant with a descriptive name and unit suffix where applicable.
```typescript
// ❌ Magic number
if (altitude < 2000) { ... }

// ✅ Named constant
const LEO_MAX_ALTITUDE_KM = 2000
if (altitude_km < LEO_MAX_ALTITUDE_KM) { ... }
```

---

## 9. Comment Standards

### When to Comment

Comments explain **why**, not **what**. The code explains what.
A comment that restates the code in English is noise.
```typescript
// ❌ Restates the code — noise
// Increment the index by 1
index++

// ✅ Explains a non-obvious decision
// Skip GEO objects on short time steps — they move < 0.1km/frame at 1×
// speed, making re-propagation wasteful. They are re-propagated on
// every 10th frame regardless to catch long-duration time warp.
if (isGEO && !isTimeWarpFrame) continue
```

### JSDoc for Public APIs

All exported functions in `lib/`, `utils/`, `store/`, and `workers/`
have JSDoc comments. React components do not need JSDoc — their props
type is self-documenting.
```typescript
/**
 * Parses a raw Celestrak TLE catalog text string into an array of
 * validated TLEObject records.
 *
 * Objects that fail checksum validation or have malformed lines are
 * silently skipped and recorded in the `errors` array.
 *
 * @param raw - Raw multi-line TLE text from Celestrak
 * @returns Parsed objects and any per-record parse errors
 */
export function parseTLECatalog(raw: string): {
  objects: TLEObject[]
  errors: TLEParseError[]
} { ... }
```

---

## 10. Environment Variable Access

All environment variable access is centralized in a single
`lib/env.ts` file on the server side. Direct `process.env` access
elsewhere is prohibited.
```typescript
// lib/env.ts
function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`Required environment variable "${name}" is not set`)
  return value
}

export const env = {
  UPSTASH_REDIS_REST_URL:   process.env.UPSTASH_REDIS_REST_URL ?? null,
  UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN ?? null,
  CRON_SECRET:              requireEnv('CRON_SECRET'),
  NODE_ENV:                 process.env.NODE_ENV ?? 'development',
  APP_VERSION:              process.env.NEXT_PUBLIC_APP_VERSION ?? '0.0.0',
} as const
```

Client-side environment variables (prefixed `NEXT_PUBLIC_`) are accessed
directly — they are baked into the bundle at build time and have no
security concern.

---

*End of Coding Standards*
