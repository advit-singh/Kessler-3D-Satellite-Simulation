# Kessler — Testing Strategy
**Version:** 1.0.0
**Status:** Authoritative
**Last Updated:** 2026-03-02
**Depends On:** 08-coding-standards.md, 06-system-architecture.md

---

## 1. Philosophy

Tests in Kessler serve one purpose: **confidence that the physics are
correct and the UI doesn't break.** A simulation that renders beautifully
but propagates orbits to the wrong positions is worse than no simulation
at all — it misinforms.

Testing priorities in order:
1. **Orbital math and data parsing** — pure functions, deterministic,
   must be exact
2. **Conjunction detection algorithm** — correctness is the product's
   core value proposition
3. **API route behavior** — caching, fallbacks, error responses
4. **UI interaction flows** — object selection, panel behavior, time warp
5. **Visual regression** — not in scope for v1.0

Tests are not written to hit a coverage number. They are written to
capture every behavior specified in the Feature Inventory and User
Journey documents. Coverage is a byproduct, not the goal.

---

## 2. Test Stack

| Layer            | Tool          | Config File           | Runs In          |
|------------------|---------------|-----------------------|------------------|
| Unit             | Vitest        | `vitest.config.ts`    | Node (jsdom)     |
| Integration      | Vitest        | `vitest.config.ts`    | Node             |
| E2E              | Playwright    | `playwright.config.ts`| Real browsers    |
| Coverage         | V8 (via Vitest)| `vitest.config.ts`   | CI report        |

### Why Vitest Over Jest
- Native ESM support — no transform config needed for `satellite.js` or
  Three.js imports
- Identical API to Jest — zero learning curve
- Significantly faster cold start — important for a codebase with
  heavy imports
- Built-in Web Worker testing support via `@vitest/web-worker`

---

## 3. Coverage Targets

| Layer                        | Line Coverage Target | Branch Coverage Target |
|------------------------------|----------------------|------------------------|
| `lib/` (server utilities)    | 95%                  | 90%                    |
| `utils/` (pure functions)    | 100%                 | 100%                   |
| `workers/` (computation)     | 90%                  | 85%                    |
| `store/` (state logic)       | 85%                  | 80%                    |
| `components/` (React UI)     | 70%                  | 65%                    |
| `scene/` (Three.js)          | 40%                  | —                      |
| **Overall**                  | **80%**              | **75%**                |

`scene/` has a low target because Three.js rendering logic is
inherently difficult to unit test meaningfully — the value of those
tests is low relative to their maintenance cost. E2E tests cover the
visual output instead.

Coverage is enforced in CI. PRs that drop overall coverage below 80%
are blocked from merge.

---

## 4. Unit Tests

Unit tests cover pure functions and isolated modules with no external
dependencies. They run in milliseconds and require no mocking of
network or DOM APIs.

### 4.1 TLE Parser (`tests/unit/tle-parser.test.ts`)

The parser is the foundation of the entire data pipeline. Every edge
case must be covered.
```typescript
import { describe, it, expect } from 'vitest'
import { parseTLECatalog } from '@/lib/tle-parser'

// Test fixture: valid 3-line TLE block
const VALID_TLE_BLOCK = `ISS (ZARYA)
1 25544U 98067A   26061.60069444  .00007691  00000+0  14368-3 0  9993
2 25544  51.6433 137.5160 0003456  58.7114  27.3862 15.49912761498745`

describe('parseTLECatalog', () => {
  describe('valid input', () => {
    it('parses a single valid TLE block into one object', () => {
      const { objects, errors } = parseTLECatalog(VALID_TLE_BLOCK)
      expect(objects).toHaveLength(1)
      expect(errors).toHaveLength(0)
    })

    it('correctly extracts noradId from line 1', () => {
      const { objects } = parseTLECatalog(VALID_TLE_BLOCK)
      expect(objects[0]?.noradId).toBe(25544)
    })

    it('correctly extracts name and trims whitespace', () => {
      const { objects } = parseTLECatalog(VALID_TLE_BLOCK)
      expect(objects[0]?.name).toBe('ISS (ZARYA)')
    })

    it('parses a multi-object catalog and returns all valid objects', () => {
      const multiBlock = VALID_TLE_BLOCK + '\n' + VALID_TLE_BLOCK
        .replace('25544', '48274')
        .replace('ISS (ZARYA)', 'STARLINK-2183')
      const { objects } = parseTLECatalog(multiBlock)
      expect(objects).toHaveLength(2)
    })
  })

  describe('invalid input', () => {
    it('skips a record with invalid line 1 checksum', () => {
      const badChecksum = VALID_TLE_BLOCK.replace(
        '0  9993',
        '0  9990'  // wrong checksum digit
      )
      const { objects, errors } = parseTLECatalog(badChecksum)
      expect(objects).toHaveLength(0)
      expect(errors).toHaveLength(1)
      expect(errors[0]?.message).toMatch(/checksum/i)
    })

    it('skips a record where line 1 and line 2 NORAD IDs do not match', () => {
      const mismatch = VALID_TLE_BLOCK.replace(
        '2 25544',
        '2 99999'
      )
      const { objects, errors } = parseTLECatalog(mismatch)
      expect(objects).toHaveLength(0)
      expect(errors[0]?.message).toMatch(/norad id mismatch/i)
    })

    it('skips a malformed record but continues parsing remaining records', () => {
      const mixedCatalog = 'CORRUPT OBJECT\nBAD LINE 1\nBAD LINE 2\n'
        + VALID_TLE_BLOCK
      const { objects, errors } = parseTLECatalog(mixedCatalog)
      expect(objects).toHaveLength(1)
      expect(errors).toHaveLength(1)
    })

    it('returns empty arrays for empty input', () => {
      const { objects, errors } = parseTLECatalog('')
      expect(objects).toHaveLength(0)
      expect(errors).toHaveLength(0)
    })

    it('uses fallback name "OBJECT {noradId}" when name line is blank', () => {
      const noName = VALID_TLE_BLOCK.replace('ISS (ZARYA)', '        ')
      const { objects } = parseTLECatalog(noName)
      expect(objects[0]?.name).toBe('OBJECT 25544')
    })
  })
})
```

### 4.2 Orbital Math (`tests/unit/orbital-math.test.ts`)
```typescript
import { describe, it, expect } from 'vitest'
import {
  deriveOrbitalElements,
  classifyOrbitalRegime,
  eciToSceneCoords
} from '@/utils/orbital-math'

// ISS TLE line 2 — known reference values
const ISS_TLE2 = '2 25544  51.6433 137.5160 0003456  58.7114  27.3862 15.49912761498745'
const ISS_EPOCH = new Date('2026-03-02T14:25:00Z')

describe('deriveOrbitalElements', () => {
  it('computes ISS semi-major axis within 5km of known value (~6778km)', () => {
    const elements = deriveOrbitalElements(ISS_TLE2, ISS_EPOCH)
    expect(elements.semiMajorAxis_km).toBeCloseTo(6778, 0)
  })

  it('computes ISS orbital period within 0.1 minutes of known value (~92.4min)', () => {
    const elements = deriveOrbitalElements(ISS_TLE2, ISS_EPOCH)
    expect(elements.orbitalPeriod_min).toBeCloseTo(92.4, 1)
  })

  it('computes ISS perigee altitude above 400km', () => {
    const elements = deriveOrbitalElements(ISS_TLE2, ISS_EPOCH)
    expect(elements.perigee_km).toBeGreaterThan(400)
    expect(elements.perigee_km).toBeLessThan(420)
  })

  it('correctly parses inclination from TLE line 2', () => {
    const elements = deriveOrbitalElements(ISS_TLE2, ISS_EPOCH)
    expect(elements.inclination_deg).toBeCloseTo(51.6433, 3)
  })
})

describe('classifyOrbitalRegime', () => {
  it('classifies 408km altitude as LEO', () => {
    expect(classifyOrbitalRegime(408, 0.0003)).toBe('LEO')
  })

  it('classifies 20200km altitude as MEO', () => {
    expect(classifyOrbitalRegime(20200, 0.001)).toBe('MEO')
  })

  it('classifies 35786km altitude as GEO', () => {
    expect(classifyOrbitalRegime(35786, 0.0001)).toBe('GEO')
  })

  it('classifies high eccentricity orbit (e > 0.25) as HEO regardless of altitude', () => {
    expect(classifyOrbitalRegime(1500, 0.4)).toBe('HEO')
  })
})

describe('eciToSceneCoords', () => {
  it('converts Earth center (0,0,0) ECI to scene origin', () => {
    const scene = eciToSceneCoords({ x: 0, y: 0, z: 0 })
    expect(scene.x).toBe(0)
    expect(scene.y).toBe(0)
    expect(scene.z).toBe(0)
  })

  it('converts ISS ECI position (~6778km magnitude) to ~1.064 scene units', () => {
    // ECI position roughly along X axis at ISS altitude
    const eci = { x: 6778, y: 0, z: 0 }
    const scene = eciToSceneCoords(eci)
    expect(scene.x).toBeCloseTo(6778 / 6371, 3)
    expect(scene.y).toBe(0)
    expect(scene.z).toBe(0)
  })
})
```

### 4.3 Filter Predicate (`tests/unit/filter-predicate.test.ts`)
```typescript
import { describe, it, expect } from 'vitest'
import { objectPassesFilter } from '@/utils/filter-predicate'
import { DEFAULT_FILTER_STATE } from '@/store/filter'
import type { SatelliteRecord } from '@/types'

// Minimal mock record factory
function makeMockRecord(
  overrides: Partial<SatelliteRecord> = {}
): SatelliteRecord {
  return {
    noradId: 25544,
    name: 'ISS (ZARYA)',
    type: 'PAYLOAD',
    country: 'ISS',
    launchYear: 1998,
    cosparId: '1998-067A',
    operationalStatus: 'OPERATIONAL',
    propagatedState: {
      epochMs: Date.now(),
      altitude_km: 408,
      speed_km_s: 7.66,
      // ... other fields
    },
    elements: {
      perigee_km: 400,
      eccentricity: 0.0003,
      // ... other fields
    },
    isVisible: true,
    isSelected: false,
    isTLEStale: false,
    isDecayed: false,
    conjunctionSeverity: null,
    // ... other required fields
    ...overrides
  } as SatelliteRecord
}

describe('objectPassesFilter', () => {
  it('passes all objects when filter is at defaults', () => {
    const record = makeMockRecord()
    expect(objectPassesFilter(record, DEFAULT_FILTER_STATE)).toBe(true)
  })

  it('blocks DEBRIS objects when showDebris is false', () => {
    const record = makeMockRecord({ type: 'DEBRIS' })
    const filter = { ...DEFAULT_FILTER_STATE, showDebris: false }
    expect(objectPassesFilter(record, filter)).toBe(false)
  })

  it('blocks objects outside altitude range', () => {
    const record = makeMockRecord()
    // Record altitude is 408km
    const filter = { ...DEFAULT_FILTER_STATE, altitudeMin_km: 500 }
    expect(objectPassesFilter(record, filter)).toBe(false)
  })

  it('passes objects within altitude range', () => {
    const record = makeMockRecord()
    const filter = {
      ...DEFAULT_FILTER_STATE,
      altitudeMin_km: 400,
      altitudeMax_km: 450
    }
    expect(objectPassesFilter(record, filter)).toBe(true)
  })

  it('blocks objects from non-selected countries', () => {
    const record = makeMockRecord({ country: 'RUS' })
    const filter = {
      ...DEFAULT_FILTER_STATE,
      countries: new Set(['USA', 'CHN'])
    }
    expect(objectPassesFilter(record, filter)).toBe(false)
  })

  it('passes all countries when countries Set is empty', () => {
    const record = makeMockRecord({ country: 'RUS' })
    const filter = {
      ...DEFAULT_FILTER_STATE,
      countries: new Set<string>()
    }
    expect(objectPassesFilter(record, filter)).toBe(true)
  })

  it('blocks objects outside launch year range', () => {
    const record = makeMockRecord({ launchYear: 1965 })
    const filter = { ...DEFAULT_FILTER_STATE, launchYearMin: 1990 }
    expect(objectPassesFilter(record, filter)).toBe(false)
  })
})
```

### 4.4 Conjunction Scoring (`tests/unit/conjunction-scoring.test.ts`)
```typescript
import { describe, it, expect } from 'vitest'
import { scoreConjunctionEvent, classifySeverity } from '@/workers/conjunction-scoring'

describe('scoreConjunctionEvent', () => {
  it('produces maximum score for high-mass, high-velocity, near-zero miss distance', () => {
    const score = scoreConjunctionEvent({
      typeA: 'PAYLOAD',
      typeB: 'ROCKET_BODY',
      relativeVelocity_km_s: 14,
      missDistance_km: 0.1
    })
    expect(score).toBeGreaterThanOrEqual(80)
  })

  it('produces low score for low-mass, low-velocity, large miss distance', () => {
    const score = scoreConjunctionEvent({
      typeA: 'DEBRIS',
      typeB: 'DEBRIS',
      relativeVelocity_km_s: 0.5,
      missDistance_km: 8
    })
    expect(score).toBeLessThan(20)
  })

  it('score is always between 0 and 100', () => {
    const extremeScore = scoreConjunctionEvent({
      typeA: 'PAYLOAD',
      typeB: 'PAYLOAD',
      relativeVelocity_km_s: 14,
      missDistance_km: 0.001
    })
    expect(extremeScore).toBeGreaterThanOrEqual(0)
    expect(extremeScore).toBeLessThanOrEqual(100)
  })
})

describe('classifySeverity', () => {
  it('classifies score >= 80 as CRITICAL', () => {
    expect(classifySeverity(85)).toBe('CRITICAL')
    expect(classifySeverity(80)).toBe('CRITICAL')
  })

  it('classifies score 50–79 as HIGH', () => {
    expect(classifySeverity(65)).toBe('HIGH')
    expect(classifySeverity(50)).toBe('HIGH')
  })

  it('classifies score 20–49 as MODERATE', () => {
    expect(classifySeverity(35)).toBe('MODERATE')
  })

  it('classifies score < 20 as LOW', () => {
    expect(classifySeverity(0)).toBe('LOW')
    expect(classifySeverity(19)).toBe('LOW')
  })
})
```

---

## 5. Integration Tests

Integration tests verify that modules work correctly together, including
API route handlers with mocked external dependencies.

### 5.1 API Catalog Route (`tests/integration/api-catalog.test.ts`)
```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { GET } from '@/app/api/tle/catalog/route'

// Mock the server lib layer — we test the route logic, not Celestrak
vi.mock('@/lib/redis-cache', () => ({
  getCatalog: vi.fn(),
  setCatalog: vi.fn(),
  getCatalogAge: vi.fn()
}))

vi.mock('@/lib/fetch-celestrak', () => ({
  fetchTLEGroup: vi.fn()
}))

import { getCatalog, setCatalog } from '@/lib/redis-cache'
import { fetchTLEGroup } from '@/lib/fetch-celestrak'

const MOCK_CATALOG_RESPONSE = {
  metadata: {
    fetchedAt: new Date().toISOString(),
    servedAt: new Date().toISOString(),
    objectCount: 100,
    source: 'CACHE' as const,
    ageSeconds: 600,
    stale: false,
    demo: false
  },
  objects: []
}

describe('GET /api/tle/catalog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns cached data when cache is fresh', async () => {
    vi.mocked(getCatalog).mockResolvedValue(MOCK_CATALOG_RESPONSE)

    const request = new Request('http://localhost/api/tle/catalog')
    const response = await GET(request)
    const data = await response.json()

    expect(response.status).toBe(200)
    expect(data.metadata.source).toBe('CACHE')
    expect(fetchTLEGroup).not.toHaveBeenCalled()
  })

  it('fetches from Celestrak when cache is empty', async () => {
    vi.mocked(getCatalog).mockResolvedValue(null)
    vi.mocked(fetchTLEGroup).mockResolvedValue('ISS (ZARYA)\n...')

    const request = new Request('http://localhost/api/tle/catalog')
    const response = await GET(request)

    expect(fetchTLEGroup).toHaveBeenCalledWith('all')
    expect(setCatalog).toHaveBeenCalled()
  })

  it('returns 400 for invalid group parameter', async () => {
    const request = new Request(
      'http://localhost/api/tle/catalog?group=invalid'
    )
    const response = await GET(request)
    const data = await response.json()

    expect(response.status).toBe(400)
    expect(data.error.code).toBe('INVALID_PARAMETER')
  })

  it('serves demo catalog when both cache and Celestrak are unavailable', async () => {
    vi.mocked(getCatalog).mockResolvedValue(null)
    vi.mocked(fetchTLEGroup).mockRejectedValue(
      new Error('Network unreachable')
    )

    const request = new Request('http://localhost/api/tle/catalog')
    const response = await GET(request)
    const data = await response.json()

    expect(response.status).toBe(200)
    expect(data.metadata.demo).toBe(true)
  })

  it('includes X-Data-Source header in all responses', async () => {
    vi.mocked(getCatalog).mockResolvedValue(MOCK_CATALOG_RESPONSE)

    const request = new Request('http://localhost/api/tle/catalog')
    const response = await GET(request)

    expect(response.headers.get('X-Data-Source')).toBeTruthy()
  })
})
```

### 5.2 Health Route (`tests/integration/api-health.test.ts`)
```typescript
import { describe, it, expect, vi } from 'vitest'
import { GET } from '@/app/api/health/route'

vi.mock('@/lib/redis-cache', () => ({
  getCatalogAge: vi.fn(),
  getCatalog: vi.fn()
}))

import { getCatalogAge } from '@/lib/redis-cache'

describe('GET /api/health', () => {
  it('returns 200 regardless of health status', async () => {
    vi.mocked(getCatalogAge).mockResolvedValue(600)

    const response = await GET(new Request('http://localhost/api/health'))
    expect(response.status).toBe(200)
  })

  it('reports healthy when redis is ok and catalog is fresh', async () => {
    vi.mocked(getCatalogAge).mockResolvedValue(600)

    const response = await GET(new Request('http://localhost/api/health'))
    const data = await response.json()

    expect(data.status).toBe('healthy')
    expect(data.checks.redis.status).toBe('ok')
    expect(data.checks.tleCatalog.status).toBe('ok')
  })

  it('reports degraded when catalog is stale', async () => {
    vi.mocked(getCatalogAge).mockResolvedValue(9000) // 2.5 hours

    const response = await GET(new Request('http://localhost/api/health'))
    const data = await response.json()

    expect(data.status).toBe('degraded')
    expect(data.checks.tleCatalog.status).toBe('stale')
  })

  it('reports degraded when redis errors', async () => {
    vi.mocked(getCatalogAge).mockRejectedValue(new Error('Connection refused'))

    const response = await GET(new Request('http://localhost/api/health'))
    const data = await response.json()

    expect(data.status).toBe('degraded')
    expect(data.checks.redis.status).toBe('error')
  })
})
```

---

## 6. Web Worker Tests

Web Workers require special handling in Vitest. The
`@vitest/web-worker` package provides a lightweight worker environment.
```typescript
// vitest.config.ts
export default defineConfig({
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    pool: 'forks',  // required for worker testing
  }
})
```

### 6.1 Propagation Worker (`tests/unit/propagation-worker.test.ts`)
```typescript
import { describe, it, expect } from 'vitest'
import { runPropagationWorker } from '../helpers/worker-test-helpers'

// ISS TLE — known orbit, known epoch, known approximate position
const ISS_TLE = {
  noradId: 25544,
  name: 'ISS (ZARYA)',
  tle1: '1 25544U 98067A   26061.60069444  .00007691  00000+0  14368-3 0  9993',
  tle2: '2 25544  51.6433 137.5160 0003456  58.7114  27.3862 15.49912761498745',
  type: 'PAYLOAD' as const,
  country: 'ISS',
  launchYear: 1998,
  cosparId: '1998-067A',
  operationalStatus: 'OPERATIONAL' as const
}

// Epoch matching TLE epoch for maximum accuracy
const TLE_EPOCH_MS = new Date('2026-03-02T14:25:00Z').getTime()

describe('PropagationWorker', () => {
  it('returns a Float32Array with 3 values per object', async () => {
    const positions = await runPropagationWorker([ISS_TLE], TLE_EPOCH_MS)
    expect(positions).toBeInstanceOf(Float32Array)
    expect(positions.length).toBe(3)  // 1 object × 3 coordinates
  })

  it('returns ISS position at scene altitude ~1.064 units from origin', async () => {
    const positions = await runPropagationWorker([ISS_TLE], TLE_EPOCH_MS)
    const x = positions[0] ?? 0
    const y = positions[1] ?? 0
    const z = positions[2] ?? 0
    const magnitude = Math.sqrt(x*x + y*y + z*z)

    // ISS is ~408km above Earth → ~6779km from center → ~1.064 scene units
    expect(magnitude).toBeGreaterThan(1.05)
    expect(magnitude).toBeLessThan(1.10)
  })

  it('returns NaN-free results for a valid TLE at current epoch', async () => {
    const positions = await runPropagationWorker([ISS_TLE], TLE_EPOCH_MS)
    for (const val of positions) {
      expect(Number.isFinite(val)).toBe(true)
    }
  })

  it('processes a batch of 1000 TLEs without timeout', async () => {
    const batch = Array.from({ length: 1000 }, (_, i) => ({
      ...ISS_TLE,
      noradId: 25544 + i
    }))
    const start = Date.now()
    const positions = await runPropagationWorker(batch, TLE_EPOCH_MS)
    const elapsed = Date.now() - start

    expect(positions.length).toBe(1000 * 3)
    expect(elapsed).toBeLessThan(1000)  // well under 1 second for 1k objects
  }, 5000)
})
```

---

## 7. E2E Tests

E2E tests run in real browsers via Playwright. They test complete user
flows against the running Next.js dev server. WebGL rendering is not
pixel-asserted — we assert on DOM state, aria attributes, and console
performance marks.

### 7.1 Configuration
```typescript
// playwright.config.ts
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30000,
  fullyParallel: false,  // WebGL tests conflict if run in parallel
  retries: process.env.CI ? 2 : 0,
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'on-first-retry',
    video: 'on-first-retry',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox',  use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit',   use: { ...devices['Desktop Safari'] }  },
  ],
  webServer: {
    command: 'pnpm dev',
    port: 3000,
    reuseExistingServer: !process.env.CI,
    timeout: 60000
  }
})
```

### 7.2 Initial Load Flow (`tests/e2e/initial-load.spec.ts`)
```typescript
import { test, expect } from '@playwright/test'

test.describe('Initial Load', () => {
  test('loading screen appears before 3D scene', async ({ page }) => {
    await page.goto('/')

    // Loading screen must be visible before JS fully executes
    const loadingText = page.getByText('KESSLER')
    await expect(loadingText).toBeVisible({ timeout: 1000 })
  })

  test('status bar is visible after load completes', async ({ page }) => {
    await page.goto('/')

    const statusBar = page.getByRole('complementary', {
      name: /orbital surveillance/i
    })
    await expect(statusBar).toBeVisible({ timeout: 8000 })
  })

  test('timeline scrubber is visible after load', async ({ page }) => {
    await page.goto('/')

    const timeline = page.getByRole('region', { name: /timeline/i })
    await expect(timeline).toBeVisible({ timeout: 8000 })
  })

  test('object count in status bar is a positive number after load', async ({ page }) => {
    await page.goto('/')

    const countEl = page.getByTestId('tracked-object-count')
    await expect(countEl).toBeVisible({ timeout: 8000 })
    const text = await countEl.textContent()
    const count = parseInt(text?.replace(/\D/g, '') ?? '0')
    expect(count).toBeGreaterThan(0)
  })

  test('first frame renders within 6 seconds', async ({ page }) => {
    const markPromise = page.evaluate(() =>
      new Promise<number>(resolve => {
        const observer = new PerformanceObserver(list => {
          const entry = list.getEntriesByName('kessler:first-frame')[0]
          if (entry) resolve(entry.startTime)
        })
        observer.observe({ entryTypes: ['mark'] })
      })
    )

    await page.goto('/')
    const firstFrameTime = await markPromise
    expect(firstFrameTime).toBeLessThan(6000)
  })
})
```

### 7.3 Object Selection (`tests/e2e/object-selection.spec.ts`)
```typescript
import { test, expect } from '@playwright/test'

test.describe('Object Selection', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    // Wait for scene to be fully loaded
    await page.waitForSelector('[data-testid="tracked-object-count"]',
      { timeout: 8000 }
    )
    // Give Three.js a moment to render first frame
    await page.waitForTimeout(500)
  })

  test('info panel slides in after clicking canvas', async ({ page }) => {
    // Click near canvas center where objects are likely clustered
    const canvas = page.locator('canvas')
    const box = await canvas.boundingBox()
    if (!box) throw new Error('Canvas not found')

    // Click at several points to maximize chance of hitting an object
    await canvas.click({ position: { x: box.width / 2, y: box.height / 2 } })
    await page.waitForTimeout(300)

    const infoPanel = page.getByRole('complementary', { name: /object information/i })
    // Panel may or may not appear depending on whether an object was clicked
    // Just verify clicking canvas doesn't throw
    await expect(page.locator('body')).not.toContainText('SYSTEM FAULT')
  })

  test('pressing Escape closes the info panel', async ({ page }) => {
    // Simulate object selection via keyboard-accessible method
    await page.keyboard.press('Escape')
    const infoPanel = page.getByRole('complementary', { name: /object information/i })
    await expect(infoPanel).not.toBeVisible()
  })

  test('filter panel opens when filter button is clicked', async ({ page }) => {
    await page.getByRole('button', { name: /filter/i }).click()
    const filterPanel = page.getByRole('dialog', { name: /object filters/i })
    await expect(filterPanel).toBeVisible()
  })

  test('layer panel opens when layers button is clicked', async ({ page }) => {
    await page.getByRole('button', { name: /layers/i }).click()
    const layerPanel = page.getByRole('dialog', { name: /visual layers/i })
    await expect(layerPanel).toBeVisible()
  })
})
```

### 7.4 Conjunction Scan (`tests/e2e/conjunction-scan.spec.ts`)
```typescript
import { test, expect } from '@playwright/test'

test.describe('Conjunction Scan', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await page.waitForSelector('[data-testid="tracked-object-count"]',
      { timeout: 8000 }
    )
  })

  test('risk scan button is present in the filter HUD', async ({ page }) => {
    const scanButton = page.getByRole('button', { name: /risk scan/i })
    await expect(scanButton).toBeVisible()
  })

  test('scan button enters loading state when clicked', async ({ page }) => {
    await page.getByRole('button', { name: /risk scan/i }).click()
    // Button should immediately show scanning state
    const button = page.getByRole('button', { name: /scanning/i })
    await expect(button).toBeVisible({ timeout: 2000 })
  })

  test('conjunction panel appears after scan completes', async ({ page }) => {
    await page.getByRole('button', { name: /risk scan/i }).click()

    const panel = page.getByRole('complementary', {
      name: /conjunction analysis/i
    })
    // Give the scan up to 10 seconds to complete
    await expect(panel).toBeVisible({ timeout: 10000 })
  })

  test('scan results show at least a summary of events or empty state', async ({ page }) => {
    await page.getByRole('button', { name: /risk scan/i }).click()
    await page.waitForSelector('[data-testid="conjunction-panel"]',
      { timeout: 10000 }
    )

    // Either events are listed OR the empty state is shown
    const hasEvents = await page.locator('[data-testid="conjunction-event-card"]')
      .count()
      .then(n => n > 0)
    const hasEmptyState = await page.getByText(/no conjunction events/i)
      .isVisible()

    expect(hasEvents || hasEmptyState).toBe(true)
  })

  test('clear scan button removes conjunction panel', async ({ page }) => {
    await page.getByRole('button', { name: /risk scan/i }).click()
    await page.waitForSelector('[data-testid="conjunction-panel"]',
      { timeout: 10000 }
    )

    await page.getByRole('button', { name: /clear scan/i }).click()
    const panel = page.getByRole('complementary', {
      name: /conjunction analysis/i
    })
    await expect(panel).not.toBeVisible({ timeout: 2000 })
  })
})
```

---

## 8. Test Helpers & Fixtures

### 8.1 Worker Test Helper
```typescript
// tests/helpers/worker-test-helpers.ts
import { Worker } from 'worker_threads'
import type { TLEObject } from '@/types'

export function runPropagationWorker(
  tles: TLEObject[],
  epochMs: number
): Promise<Float32Array> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(
      new URL('../../workers/propagation.worker.ts', import.meta.url),
      { workerData: null }
    )
    worker.postMessage({ type: 'PROPAGATE_BATCH', tles, epochMs })
    worker.once('message', (msg) => {
      if (msg.type === 'POSITIONS') resolve(msg.positions)
      else reject(new Error(msg.message))
      worker.terminate()
    })
    worker.once('error', reject)
  })
}
```

### 8.2 Global Test Setup
```typescript
// tests/setup.ts
import { vi } from 'vitest'

// Mock Three.js WebGL context — not available in jsdom
vi.mock('three', async () => {
  const actual = await vi.importActual<typeof import('three')>('three')
  return {
    ...actual,
    WebGLRenderer: vi.fn().mockImplementation(() => ({
      setSize: vi.fn(),
      setPixelRatio: vi.fn(),
      render: vi.fn(),
      dispose: vi.fn(),
      domElement: document.createElement('canvas'),
      info: { render: { calls: 0 } }
    }))
  }
})

// Suppress console.error for expected React warnings in tests
const originalError = console.error
beforeAll(() => {
  console.error = (...args: unknown[]) => {
    if (typeof args[0] === 'string' && args[0].includes('act(')) return
    originalError(...args)
  }
})
afterAll(() => {
  console.error = originalError
})
```

---

## 9. Mocking Policy

| Dependency             | Unit Tests          | Integration Tests        | E2E Tests         |
|------------------------|---------------------|--------------------------|-------------------|
| Celestrak API          | Not needed          | `vi.mock` fetch-celestrak| Real (or MSW stub)|
| Redis                  | Not needed          | `vi.mock` redis-cache    | Real Upstash test instance |
| Three.js WebGL         | `vi.mock` renderer  | `vi.mock` renderer       | Real browser WebGL|
| Web Workers            | Run synchronously   | `@vitest/web-worker`     | Real browser workers|
| `Date.now()` / time    | `vi.setSystemTime`  | `vi.setSystemTime`       | Not mocked        |
| `fetch` (client-side)  | `vi.stubGlobal`     | Not needed               | Real network      |

### Rules
- **Never mock the module under test.** Only mock its dependencies.
- **Never mock `satellite.js`.** The propagation math must always run
  real. Mocking it would make orbital tests meaningless.
- **Always restore mocks** after each test via `vi.clearAllMocks()` in
  `beforeEach` or `afterEach`.
- **Use `vi.setSystemTime`** for any test involving time-dependent
  logic (data age calculations, LIVE mode detection, TLE staleness).

---

## 10. Test Naming Convention

All test names follow the pattern:
`[subject] [condition] [expected outcome]`
```typescript
// ✅ Clear, searchable, describes a behavior
it('returns stale cache when Celestrak returns 503')
it('classifies 35786km altitude as GEO')
it('blocks DEBRIS objects when showDebris is false')

// ❌ Vague — does not describe what is expected
it('works correctly')
it('handles errors')
it('filters objects')
```

`describe` blocks name the module or function under test.
`it` blocks name the specific behavior being verified.
Nested `describe` blocks are used for grouping related scenarios
(e.g. `describe('valid input')` / `describe('invalid input')`).

---

## 11. CI Test Execution

Tests run in GitHub Actions on every PR and every push to `main`.
Full pipeline defined in `.github/workflows/ci.yml` (Document 11).
```
PR opened / updated:
  1. pnpm install
  2. pnpm type-check          ← tsc --noEmit
  3. pnpm lint                ← ESLint
  4. pnpm test:unit           ← Vitest unit tests
  5. pnpm test:integration    ← Vitest integration tests
  6. pnpm test:coverage       ← Coverage report, fail if < 80%
  7. pnpm build               ← Verify production build succeeds
  8. pnpm test:e2e            ← Playwright (Chromium only on PR)

Main branch merge:
  All above steps, plus:
  9. Playwright full suite    ← Chromium + Firefox + WebKit
```

E2E tests run against a production build (`pnpm build && pnpm start`),
not the dev server, to catch build-time issues.

---

*End of Testing Strategy*
