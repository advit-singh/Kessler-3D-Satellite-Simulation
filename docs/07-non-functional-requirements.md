# Kessler — Non-Functional Requirements
**Version:** 1.0.0
**Status:** Authoritative
**Last Updated:** 2026-03-02
**Depends On:** 06-system-architecture.md

---

## 1. Performance

Performance is a first-class feature of Kessler. A slow simulation is a
broken simulation. Every requirement below is a hard target, not a
guideline. Each has a defined measurement method.

### 1.1 Rendering Performance

| Metric                                  | Target        | Measurement Method                          |
|-----------------------------------------|---------------|---------------------------------------------|
| Framerate — 10,000 objects, mid-tier GPU| ≥ 45 FPS      | Stats.js in dev; Playwright perf trace in CI|
| Framerate — 10,000 objects, high-tier GPU| ≥ 60 FPS     | Same                                        |
| Framerate — filters reduce to 500 objects| ≥ 60 FPS     | Same                                        |
| Frame time budget (45 FPS target)       | ≤ 22ms        | Chrome DevTools Performance panel           |
| Three.js draw calls per frame           | ≤ 10          | renderer.info.render.calls in dev overlay   |
| GPU memory (textures + geometry)        | ≤ 180MB       | Chrome Task Manager / about:gpu             |

**Mid-tier GPU definition:** Intel Iris Xe integrated graphics
(representative of a 2022–2024 mid-range laptop).

### 1.2 Load Performance

| Metric                                  | Target        | Measurement Method                  |
|-----------------------------------------|---------------|-------------------------------------|
| Time to first byte (TTFB)               | < 200ms       | Vercel Analytics / WebPageTest       |
| Time to loading screen visible          | < 300ms       | Lighthouse / WebPageTest            |
| Time to first 3D frame rendered         | < 4,500ms     | Custom `performance.mark` in code   |
| TLE catalog fetch + parse               | < 2,000ms     | `performance.measure` in api-client |
| SGP4 propagation (15k objects, 1 epoch) | < 200ms       | Worker timing logs                  |
| Conjunction scan (10k objects, 72h)     | < 3,000ms     | Worker timing logs + UI stopwatch   |
| Lighthouse Performance Score            | ≥ 85          | `pnpm lighthouse` in CI             |
| Largest Contentful Paint (LCP)          | < 2,500ms     | Lighthouse / CrUX                   |
| Total Blocking Time (TBT)               | < 200ms       | Lighthouse (main thread is kept free)|

### 1.3 Bundle Size

| Asset                                   | Budget        | Measurement                         |
|-----------------------------------------|---------------|-------------------------------------|
| First load JS (gzipped)                 | ≤ 400KB       | `@next/bundle-analyzer`             |
| Three.js chunk (gzipped)                | ≤ 180KB       | Bundle analyzer tree-map            |
| satellite.js chunk (gzipped)            | ≤ 30KB        | Bundle analyzer                     |
| Earth texture assets (total)            | ≤ 6MB         | `public/textures/` directory size   |
| Demo catalog JSON (gzipped)             | ≤ 200KB       | `public/data/` file size            |

Three.js must be code-split into its own chunk and loaded in parallel
with the TLE catalog fetch — not blocking initial HTML parse.

### 1.4 Runtime Memory

| Metric                                  | Target        | Measurement                         |
|-----------------------------------------|---------------|-------------------------------------|
| JS heap (steady state, 15k objects)     | ≤ 250MB       | Chrome Memory panel snapshot        |
| JS heap growth per hour (no leaks)      | ≤ 5MB/hr      | Memory timeline recording           |
| Web Worker heap (propagation)           | ≤ 80MB        | Worker memory in Chrome Task Manager|

Memory leak prevention rules (enforced in code review):
- All Three.js geometries and materials created dynamically (orbit rings,
  conjunction lines, heatmap torus) must be disposed when removed from
  scene: `geometry.dispose()`, `material.dispose()`
- All `setInterval` and `setTimeout` callbacks must be cleared on
  component unmount
- Worker message handlers must not accumulate unprocessed results in memory

---

## 2. Scalability

Kessler's scalability model is deliberately simple: all computation is
client-side, so server load does not scale with concurrent users.

### 2.1 Server-Side Scalability

| Concern                        | Approach                                            |
|--------------------------------|-----------------------------------------------------|
| Concurrent users               | Stateless API routes — Vercel auto-scales           |
| TLE catalog requests           | Redis cache absorbs all reads; upstream hit only on cache miss or cron refresh |
| Cache stampede prevention      | Only the cron job refreshes the cache; client requests never trigger upstream fetches on cache miss — they serve stale data instead |
| Peak load (viral traffic event)| Vercel Edge Network CDN serves static assets; API routes scale horizontally |

### 2.2 Data Scalability

| Concern                        | Approach                                            |
|--------------------------------|-----------------------------------------------------|
| Catalog growth (>20k objects)  | InstancedMesh scales linearly; budget rechecked at 20k objects |
| TLE response size growth       | gzip compression on API responses keeps payload manageable; stream parsing on client handles arbitrarily large catalogs |
| Conjunction pairs growth       | Spatial grid partitioning keeps scan time sub-linear in practice; hard cap of 500 returned events regardless of detected count |

---

## 3. Reliability

### 3.1 Uptime Targets

| Environment  | Target Uptime  | Measurement Window |
|--------------|----------------|--------------------|
| Production   | 99.5%          | Monthly            |
| Staging      | 95%            | No formal target   |

99.5% monthly uptime permits ≤ 3.6 hours of downtime per month.

### 3.2 Dependency Failure Posture

Every external dependency has a defined failure behavior. The application
must never present a blank screen or unhandled error to the user.

| Dependency         | Failure Mode                | Application Behavior                    |
|--------------------|-----------------------------|-----------------------------------------|
| Celestrak API      | Unreachable / 5xx           | Serve Redis cache (any age); if no cache, serve demo dataset |
| Upstash Redis      | Connection timeout / error  | Fall back to in-memory Map cache; log error to Sentry; app continues normally |
| Both Celestrak + Redis | Total outage            | Serve demo dataset; show persistent banner "LIVE DATA UNAVAILABLE" |
| Vercel deployment  | Build failure               | Previous deployment remains live (Vercel default rollback) |
| Sentry             | Unreachable                 | Log to console only; no user impact     |

### 3.3 TLE Data Freshness Guarantee

The cron job runs every 2 hours. In the worst case (one cron failure):
- Data is at most 4 hours old before the next successful refresh
- The status bar always shows exact data age so users are never misled
- At > 6 hours staleness, a warning indicator appears in the status bar

---

## 4. Security

### 4.1 API Security

| Concern                    | Implementation                                        |
|----------------------------|-------------------------------------------------------|
| CRON endpoint auth         | `Authorization: Bearer {CRON_SECRET}` required; 401 on mismatch |
| Rate limiting              | 60 req/IP/hour on `/api/tle/catalog` via Upstash rate limiter |
| Input validation           | All query params validated and sanitized before use; invalid params return 400 immediately |
| NORAD ID path param        | Parsed as integer with `parseInt`; non-integer returns 400 before any cache lookup |
| Dependency injection of secrets | All secrets via environment variables only; no secrets in code or version control |

### 4.2 Browser Security

| Concern                    | Implementation                                        |
|----------------------------|-------------------------------------------------------|
| Content Security Policy    | Defined in `next.config.ts` (see Architecture doc); restricts script sources, worker sources, connect targets |
| X-Frame-Options            | `DENY` — prevents iframe embedding / clickjacking     |
| X-Content-Type-Options     | `nosniff` — prevents MIME-type sniffing               |
| HTTPS only                 | Vercel enforces HTTPS; HTTP requests redirected       |
| Subresource integrity      | All external resources (fonts from Google Fonts if used) served self-hosted from `/public` — no external CDN dependencies at runtime |

### 4.3 Data Privacy

| Concern                    | Implementation                                        |
|----------------------------|-------------------------------------------------------|
| User data collection       | None. No accounts, no sessions, no cookies, no PII collected |
| Analytics                  | Vercel Analytics — privacy-respecting, no cookie consent banner required |
| Error tracking             | Sentry configured to scrub IP addresses from events  |
| GDPR / CCPA compliance     | No user data stored = no compliance burden            |
| Local storage              | Not used. All state is session-memory only.           |

### 4.4 Dependency Security

- `pnpm audit` runs in CI on every PR; HIGH and CRITICAL vulnerabilities
  block merge
- Dependabot configured for automated security update PRs
- No dependencies with known active CVEs are permitted in production

---

## 5. Accessibility

Kessler is a heavily visual, interaction-intensive application. Full
WCAG 2.1 AA compliance is not achievable for the 3D canvas itself, but
all UI overlays and panels must meet AA standards.

| Requirement                        | Target                                        |
|------------------------------------|-----------------------------------------------|
| Lighthouse Accessibility Score     | ≥ 90                                          |
| Keyboard navigation                | All interactive UI elements reachable via Tab |
| Focus indicators                   | Visible on all focusable elements (not removed by CSS) |
| Text contrast (UI panels)          | ≥ 4.5:1 for normal text; ≥ 3:1 for large text |
| Screen reader labels               | All icon buttons have `aria-label`; all panels have `role` and `aria-label` |
| Reduced motion                     | `@media (prefers-reduced-motion: reduce)` disables all CSS transitions and rAF-driven animations; 3D scene still renders but camera animations are instant |
| Font size minimum                  | No text below 10px (`--text-xs`); user browser font scaling respected |

Note: The 3D canvas is excluded from keyboard navigation requirements.
It is labeled with `role="application" aria-label="3D orbital simulation
canvas"` and `aria-describedby` pointing to a brief text description of
what is rendered. This satisfies screen reader disclosure without
attempting to narrate 15,000 moving points.

---

## 6. Browser Compatibility

| Browser        | Minimum Version | Notes                                         |
|----------------|-----------------|-----------------------------------------------|
| Chrome         | 110+            | Primary development target                    |
| Firefox        | 115+            | Full support; test in CI via Playwright        |
| Safari         | 16+             | WebGL2 support confirmed from Safari 15+; test on macOS |
| Edge           | 110+            | Chromium-based; inherits Chrome support       |
| Mobile Safari  | iOS 16+         | Tablet-optimized layout only; phone not supported |
| Chrome Android | 110+            | Tablet-optimized only                         |

**WebGL2 is a hard requirement.** Browsers without WebGL2 support receive
the full-screen fallback screen (F-008, Error Type 1 in User Journey doc).
WebGL1 fallback is not implemented — the performance characteristics of
WebGL1 with 15,000 instanced objects are unacceptable.

---

## 7. Observability

### 7.1 Logging

All server-side logs are structured JSON emitted to `stdout` (captured by
Vercel's log infrastructure). No logging library required — `console.log`
with a structured object is sufficient.

**Log format:**
```typescript
type LogEntry = {
  level: 'info' | 'warn' | 'error'
  event: string           // SCREAMING_SNAKE_CASE event name
  timestamp: string       // ISO-8601 UTC
  durationMs?: number     // For timed operations
  metadata?: object       // Event-specific context
}

// Example:
console.log(JSON.stringify({
  level: 'info',
  event: 'TLE_CATALOG_REFRESHED',
  timestamp: new Date().toISOString(),
  durationMs: 4821,
  metadata: { objectCount: 15312, source: 'CELESTRAK' }
}))
```

**Events that must be logged:**
| Event                        | Level | Required Metadata                            |
|------------------------------|-------|----------------------------------------------|
| `TLE_CATALOG_REFRESHED`      | info  | objectCount, durationMs, source              |
| `TLE_CACHE_HIT`              | info  | group, ageSeconds                            |
| `TLE_CACHE_MISS`             | warn  | group, reason                                |
| `TLE_FETCH_FAILED`           | error | group, statusCode, attempt, errorMessage     |
| `DEMO_CATALOG_SERVED`        | warn  | reason                                       |
| `REDIS_ERROR`                | error | operation, errorMessage                      |
| `RATE_LIMIT_EXCEEDED`        | warn  | ip (hashed), endpoint                        |
| `CRON_UNAUTHORIZED`          | warn  | — (no IP logging)                            |

Client-side events are not logged to a server. Developer-mode only:
console groups for worker timing, propagation batch size, and frame
budget warnings when frame time exceeds 22ms.

### 7.2 Metrics

Vercel Analytics captures:
- Page views and unique visitors
- Web Vitals (LCP, FID, CLS, TTFB) from real users automatically
- These require no instrumentation code

Custom client-side performance marks (using `Performance API`):
```typescript
// Defined in utils/perf-marks.ts
export const PerfMarks = {
  TLE_FETCH_START:     'kessler:tle-fetch-start',
  TLE_FETCH_END:       'kessler:tle-fetch-end',
  SCENE_INIT_START:    'kessler:scene-init-start',
  FIRST_FRAME:         'kessler:first-frame',
  PROP_WORKER_START:   'kessler:prop-worker-start',
  PROP_WORKER_END:     'kessler:prop-worker-end',
  SCAN_START:          'kessler:scan-start',
  SCAN_END:            'kessler:scan-end',
} as const

// Usage:
performance.mark(PerfMarks.TLE_FETCH_START)
// ... fetch ...
performance.mark(PerfMarks.TLE_FETCH_END)
performance.measure('TLE Fetch', PerfMarks.TLE_FETCH_START, PerfMarks.TLE_FETCH_END)
```

These marks appear in Chrome DevTools Performance panel recordings and
are included in Sentry performance traces automatically.

### 7.3 Error Tracking

Sentry is configured for both browser and server error capture.

**Browser configuration (`sentry.client.config.ts`):**
```typescript
Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment: process.env.NODE_ENV,
  tracesSampleRate: 0.1,          // 10% of sessions traced for performance
  replaysSessionSampleRate: 0.05, // 5% of sessions get session replay
  replaysOnErrorSampleRate: 1.0,  // 100% of error sessions get replay
  beforeSend(event) {
    // Scrub any accidental PII
    delete event.user
    delete event.request?.headers?.['x-forwarded-for']
    return event
  }
})
```

**Errors that must NOT be sent to Sentry (filter in `beforeSend`):**
- `ResizeObserver loop limit exceeded` — benign browser warning
- Three.js `WebGLRenderer: Context Lost` — handled gracefully in app;
  no need for error report
- `AbortError` from fetch (user navigated away mid-request) — expected

**Alert thresholds (configured in Sentry dashboard):**
| Condition                              | Action                    |
|----------------------------------------|---------------------------|
| Error rate > 1% of sessions in 1 hour | Email alert to team       |
| New unhandled error type               | Slack notification        |
| Performance degradation (LCP > 4s)    | Email alert               |

---

## 8. Internationalisation

v1.0 is English-only. All UI strings are in English. No i18n framework
is implemented. This is a conscious decision — adding i18n infrastructure
before the product has proven its audience adds complexity with no
current benefit.

**Future-proofing rule:** All user-visible strings in React components
must be string literals in the component itself — not in a constants
file, not in a JSON file. This makes them easy to extract into an i18n
system in a future pass without a refactor.

---

## 9. Disaster Recovery

| Scenario                              | Recovery Time Objective | Recovery Procedure                    |
|---------------------------------------|-------------------------|---------------------------------------|
| Bad deployment (regression)           | < 5 minutes             | Vercel instant rollback to previous deployment via dashboard or CLI |
| Redis cache corruption / flush        | < 10 minutes            | Next cron run repopulates cache; demo data serves in the interim |
| Celestrak data source permanently down| < 24 hours              | Update `fetch-celestrak.ts` to point to Space-Track.org API (documented as backup source); requires Space-Track account setup |
| Vercel platform outage                | Dependent on Vercel SLA | No self-hosted fallback in v1.0; acceptable risk given 99.99% Vercel historical uptime |

---

*End of Non-Functional Requirements*
