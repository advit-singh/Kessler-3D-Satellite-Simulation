# Kessler — API Contract Specification
**Version:** 1.0.0
**Status:** Authoritative
**Last Updated:** 2026-03-02
**Depends On:** 01-product-vision.md, 03-feature-inventory.md

---

## Overview

Kessler's backend is a minimal Next.js API layer. Its sole responsibilities
are proxying and caching TLE data from upstream sources, and serving the
frontend application. There is no database of user data, no authentication,
and no mutation endpoints. All heavy computation (propagation, conjunction
detection) happens client-side in Web Workers.

All API routes live under `/api/` and are implemented as Next.js Route
Handlers in `app/api/`.

Base URL (production):  `https://kessler.app/api`
Base URL (development): `http://localhost:3000/api`

---

## Global Response Conventions

### Success Envelope
All successful responses return JSON with HTTP 200 unless otherwise noted.
There is no wrapper envelope — responses return the data directly.

### Error Envelope
All error responses use a consistent shape:
```json
{
  "error": {
    "code": "TLE_FETCH_FAILED",
    "message": "Unable to fetch TLE data from upstream source.",
    "retryable": true,
    "timestamp": "2026-03-02T14:32:00Z"
  }
}
```

| Field       | Type    | Description                                          |
|-------------|---------|------------------------------------------------------|
| code        | string  | Machine-readable error code (SCREAMING_SNAKE_CASE)   |
| message     | string  | Human-readable description                          |
| retryable   | boolean | Whether the client should retry the request          |
| timestamp   | string  | ISO-8601 UTC timestamp of when the error occurred   |

### Standard HTTP Status Codes Used
| Code | Meaning                                                    |
|------|------------------------------------------------------------|
| 200  | Success                                                    |
| 304  | Not Modified (ETag match — client cache still valid)       |
| 400  | Bad Request — invalid query parameters                     |
| 429  | Too Many Requests — upstream rate limit passed through     |
| 500  | Internal Server Error — unexpected failure                 |
| 503  | Service Unavailable — upstream unreachable, no cache       |

### Headers on All Responses
```
Content-Type:   application/json
X-Request-Id:   <uuid-v4>          — unique per request, for tracing
X-Data-Source:  CELESTRAK | CACHE | DEMO
X-Cache-Age:    <seconds>          — age of the cached data being served
```

---

## Endpoints

---

### GET /api/tle/catalog

**Purpose:** Returns the full TLE catalog for all tracked objects.
This is the primary endpoint consumed by the frontend on initial load.

**Authentication:** None.

**Rate Limiting:** 60 requests per IP per hour. Enforced via Upstash
Redis rate limiter middleware. Limit is generous — the frontend calls
this once on load and once every 2 hours for refresh.

**Query Parameters:**

| Parameter | Type   | Required | Default | Description                              |
|-----------|--------|----------|---------|------------------------------------------|
| group     | string | No       | `all`   | Filter by object group. See values below.|
| format    | string | No       | `json`  | Response format. Only `json` in v1.0.    |

**`group` values:**
| Value      | Description                                          |
|------------|------------------------------------------------------|
| `all`      | All tracked objects (~15,000+)                       |
| `active`   | Operational satellites only (~9,000)                 |
| `debris`   | Debris objects only (~14,000)                        |
| `stations` | Space stations only (ISS, CSS, etc.)                 |

**Request Example:**
```
GET /api/tle/catalog?group=all
```

**Response Schema (200):**
```typescript
type CatalogResponse = {
  metadata: {
    fetchedAt: string          // ISO-8601 UTC — when upstream was fetched
    servedAt: string           // ISO-8601 UTC — when this response was sent
    objectCount: number        // total objects in this response
    source: 'CELESTRAK' | 'CACHE' | 'DEMO'
    ageSeconds: number         // seconds since last upstream fetch
    stale: boolean             // true if cache is older than 2h
    demo: boolean              // true if serving bundled demo dataset
  }
  objects: TLEObject[]
}

type TLEObject = {
  noradId: number              // NORAD Catalog Number (unique identifier)
  name: string                 // Object name as published by Celestrak
  tle1: string                 // TLE Line 1 (69 characters)
  tle2: string                 // TLE Line 2 (69 characters)
  type: 'PAYLOAD' | 'ROCKET_BODY' | 'DEBRIS' | 'UNKNOWN'
  country: string              // ISO 3166-1 alpha-3 or org code (e.g. "USA")
  launchYear: number           // 4-digit year
  cosparId: string             // COSPAR International Designator
  operationalStatus:
    | 'OPERATIONAL'
    | 'NON-OPERATIONAL'
    | 'PARTIALLY_OPERATIONAL'
    | 'STANDBY'
    | 'UNKNOWN'
}
```

**Response Example (truncated):**
```json
{
  "metadata": {
    "fetchedAt": "2026-03-02T12:00:00Z",
    "servedAt": "2026-03-02T14:32:00Z",
    "objectCount": 15247,
    "source": "CACHE",
    "ageSeconds": 8520,
    "stale": false,
    "demo": false
  },
  "objects": [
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
    }
  ]
}
```

**Error Responses:**

| Scenario                             | Status | Code                  |
|--------------------------------------|--------|-----------------------|
| Invalid `group` parameter value      | 400    | `INVALID_PARAMETER`   |
| Upstream down, no cache, no demo     | 503    | `DATA_UNAVAILABLE`    |
| Rate limit exceeded                  | 429    | `RATE_LIMIT_EXCEEDED` |
```json
// 400 example
{
  "error": {
    "code": "INVALID_PARAMETER",
    "message": "Invalid value for 'group'. Must be one of: all, active, debris, stations.",
    "retryable": false,
    "timestamp": "2026-03-02T14:32:00Z"
  }
}
```

**Caching Behavior:**
1. Check Redis for key `tle:catalog:{group}`.
2. If hit and age < 7200s: return cached data, set `source: CACHE`.
3. If miss or expired: fetch from Celestrak, parse, store in Redis
   with TTL 7200s, return fresh data, set `source: CELESTRAK`.
4. If Celestrak unreachable and stale cache exists (any age): return
   stale cache with `stale: true`.
5. If no cache at all: return `public/data/demo-catalog.json` with
   `demo: true`.

**ETag Support:**
Response includes `ETag: "{ageSeconds}"` header.
Client sends `If-None-Match` on subsequent requests.
If data has not changed (same cache hit): return `304 Not Modified`
with no body — saves bandwidth on the 2-hour background refresh.

---

### GET /api/tle/refresh

**Purpose:** Internal endpoint that forces a fresh TLE fetch from
Celestrak and repopulates the Redis cache. Called by a Vercel Cron Job
every 2 hours. Not intended for public consumption.

**Authentication:** Bearer token via `Authorization` header.
Token value: `process.env.CRON_SECRET`. Requests without a valid token
return 401.

**Request Example:**
```
GET /api/tle/refresh
Authorization: Bearer <CRON_SECRET>
```

**Response Schema (200):**
```typescript
type RefreshResponse = {
  refreshed: boolean
  objectCount: number
  durationMs: number       // how long the fetch + parse + cache took
  fetchedAt: string        // ISO-8601
  groups: {
    [group: string]: {
      objectCount: number
      ageSeconds: 0        // always 0 for a fresh fetch
    }
  }
}
```

**Response Example:**
```json
{
  "refreshed": true,
  "objectCount": 15312,
  "durationMs": 4821,
  "fetchedAt": "2026-03-02T14:00:00Z",
  "groups": {
    "all": { "objectCount": 15312, "ageSeconds": 0 },
    "active": { "objectCount": 9104, "ageSeconds": 0 },
    "debris": { "objectCount": 6208, "ageSeconds": 0 }
  }
}
```

**Error Responses:**

| Scenario                      | Status | Code                     |
|-------------------------------|--------|--------------------------|
| Missing/invalid auth token    | 401    | `UNAUTHORIZED`           |
| Celestrak unreachable         | 503    | `UPSTREAM_UNREACHABLE`   |
| Parse error on TLE data       | 500    | `PARSE_ERROR`            |

**Behavior on Partial Failure:**
If some TLE groups fetch successfully but others fail, the endpoint:
1. Caches all successful groups.
2. Returns 200 with `refreshed: true` for successful groups.
3. Includes a `warnings` array listing which groups failed.
```json
{
  "refreshed": true,
  "warnings": ["debris group fetch failed — previous cache retained"]
}
```

---

### GET /api/tle/object/:noradId

**Purpose:** Returns the full TLE record and metadata for a single
object by NORAD ID. Used if the info panel needs to refresh stale
data for a selected object.

**Authentication:** None.

**Path Parameter:**

| Parameter | Type   | Required | Description                    |
|-----------|--------|----------|--------------------------------|
| noradId   | number | Yes      | NORAD Catalog Number (integer) |

**Request Example:**
```
GET /api/tle/object/25544
```

**Response Schema (200):**
```typescript
type SingleObjectResponse = {
  object: TLEObject           // same shape as catalog array entry
  metadata: {
    fetchedAt: string
    source: 'CELESTRAK' | 'CACHE' | 'DEMO'
    ageSeconds: number
  }
}
```

**Error Responses:**

| Scenario                           | Status | Code            |
|------------------------------------|--------|-----------------|
| noradId is not a valid integer     | 400    | `INVALID_PARAMETER` |
| Object not found in catalog        | 404    | `OBJECT_NOT_FOUND`  |
```json
// 404 example
{
  "error": {
    "code": "OBJECT_NOT_FOUND",
    "message": "No object found with NORAD ID 99999.",
    "retryable": false,
    "timestamp": "2026-03-02T14:32:00Z"
  }
}
```

**Note:** This endpoint does NOT call Celestrak independently. It serves
data from the already-cached catalog in Redis. If the catalog cache is
empty, it falls back to the demo dataset. It never triggers a fresh upstream
fetch — that is the sole responsibility of `/api/tle/refresh`.

---

### GET /api/health

**Purpose:** Health check endpoint for uptime monitoring and deployment
verification. Returns the operational status of all critical dependencies.

**Authentication:** None.

**Request Example:**
```
GET /api/health
```

**Response Schema (200 — healthy):**
```typescript
type HealthResponse = {
  status: 'healthy' | 'degraded' | 'unhealthy'
  version: string              // from package.json version field
  timestamp: string            // ISO-8601 UTC
  checks: {
    redis: {
      status: 'ok' | 'error'
      latencyMs: number | null
      message?: string
    }
    tleCatalog: {
      status: 'ok' | 'stale' | 'demo' | 'missing'
      objectCount: number | null
      ageSeconds: number | null
    }
    upstreamCelestrak: {
      status: 'reachable' | 'unreachable' | 'unchecked'
      // Note: upstream reachability is only checked on explicit
      // health probes, not on every request — too slow otherwise
    }
  }
}
```

**Overall `status` logic:**
- `healthy`:   All checks OK
- `degraded`:  Redis error OR TLE data stale/demo, but app is functional
- `unhealthy`: TLE data completely missing — app cannot function

**Response Example:**
```json
{
  "status": "degraded",
  "version": "1.0.0",
  "timestamp": "2026-03-02T14:32:00Z",
  "checks": {
    "redis": {
      "status": "ok",
      "latencyMs": 12
    },
    "tleCatalog": {
      "status": "stale",
      "objectCount": 15247,
      "ageSeconds": 9200
    },
    "upstreamCelestrak": {
      "status": "reachable"
    }
  }
}
```

**Note:** This endpoint always returns 200. The `status` field in the
body communicates health state. This prevents monitoring tools from
triggering false alerts on degraded-but-functional states. Use the
`status` field value in monitoring assertions, not the HTTP status code.

---

## Internal Utilities (Not HTTP Endpoints)

These are server-side TypeScript modules used by the route handlers above,
documented here for Copilot's implementation reference.

### `lib/tle-parser.ts`

Parses raw Celestrak TLE text format into structured `TLEObject` arrays.

**Input:** Raw string of TLE data in the standard 3-line format:
```
ISS (ZARYA)
1 25544U 98067A   26061.60069444  .00007691  00000+0  14368-3 0  9993
2 25544  51.6433 137.5160 0003456  58.7114  27.3862 15.49912761498745
```

**Function signature:**
```typescript
function parseTLECatalog(raw: string): {
  objects: TLEObject[]
  errors: { line: number; reason: string }[]
}
```

**Validation rules per TLE line:**
- Line 1: must be exactly 69 characters, start with '1'
- Line 2: must be exactly 69 characters, start with '2'
- Checksum: last digit of each line must match computed checksum
- NORAD IDs on Line 1 and Line 2 must match
- Name line: stripped of leading/trailing whitespace, max 24 chars

Objects failing ANY validation rule are skipped and added to `errors`.
Parsing continues — a single bad record does not halt the entire parse.

### `lib/redis-cache.ts`

Thin wrapper around the Upstash Redis client.
```typescript
async function getCatalog(group: string): Promise<CatalogResponse | null>
async function setCatalog(group: string, data: CatalogResponse): Promise<void>
async function getCatalogAge(group: string): Promise<number | null>
// Returns age in seconds, or null if key does not exist
```

TTL is set on write: `await redis.setex(key, 7200, JSON.stringify(data))`

If the Redis client throws (connection error, timeout): all cache functions
catch the error, log it, and return `null`. The caller must handle null
gracefully — the cache layer never propagates Redis errors upstream.

### `lib/fetch-celestrak.ts`

Fetches raw TLE text from Celestrak with timeout and retry logic.
```typescript
async function fetchTLEGroup(
  group: 'all' | 'active' | 'debris' | 'stations'
): Promise<string>
// Returns raw TLE text string
// Throws CelestrakFetchError if all retries exhausted
```

**Retry policy:** 3 attempts, exponential backoff: 2s, 4s, 8s.
**Timeout per attempt:** 8 seconds (`AbortSignal.timeout(8000)`).
**User-Agent header:** `Kessler/1.0 (orbital-visualization; contact@kessler.app)`
(Celestrak requests apps to identify themselves).

---

## Vercel Cron Job Configuration

Defined in `vercel.json`:
```json
{
  "crons": [
    {
      "path": "/api/tle/refresh",
      "schedule": "0 */2 * * *"
    }
  ]
}
```
Runs at the top of every even hour (00:00, 02:00, 04:00, ... UTC).
The `CRON_SECRET` environment variable must be set in Vercel project
settings and matched against the `Authorization: Bearer` header in the
route handler.

---

## Environment Variables Reference

| Variable          | Required | Description                                    |
|-------------------|----------|------------------------------------------------|
| `UPSTASH_REDIS_REST_URL`   | Yes (prod) | Upstash Redis REST endpoint URL    |
| `UPSTASH_REDIS_REST_TOKEN` | Yes (prod) | Upstash Redis auth token           |
| `CRON_SECRET`     | Yes      | Secret token for /api/tle/refresh auth         |
| `NEXT_PUBLIC_APP_VERSION` | No  | Injected at build time, shown in status bar    |
| `NODE_ENV`        | Auto     | `development` | `production` | `test`          |

In development, Redis is optional. If `UPSTASH_REDIS_REST_URL` is not
set, the cache layer falls back to an in-memory `Map` with the same
interface — no code changes required between environments.

---

## Client-Side API Consumption Notes

The frontend uses a single `api-client.ts` module for all requests.
All calls go through a `fetchWithRetry` wrapper:
```typescript
async function fetchWithRetry<T>(
  url: string,
  options?: RequestInit,
  retries = 3
): Promise<T>
```

Retry logic: exponential backoff (2s, 4s, 8s), retries only on
network errors or 5xx responses. 4xx responses are NOT retried —
they indicate a client-side problem and are thrown immediately.

The TLE catalog is fetched once on app init and stored in a module-level
variable. A background refresh runs every 2 hours via `setInterval`.
The refresh is silent — it updates the in-memory catalog without any
visible UI disruption unless the object count changes significantly
(>100 object difference), in which case the status bar count animates
to the new value.

---

*End of API Contract Specification*
