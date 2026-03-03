# Kessler — System Architecture & Stack
**Version:** 1.0.0
**Status:** Authoritative
**Last Updated:** 2026-03-02
**Depends On:** 01-product-vision.md, 05-data-model.md

---

## 1. Architecture Philosophy

Kessler follows three architectural principles that every technical
decision must be justified against:

1. **Compute at the edge of the data.** Heavy computation (SGP4
   propagation, conjunction detection) runs in the browser, not on a
   server. The server's only job is caching and proxying. This keeps
   infrastructure costs near zero and eliminates round-trip latency
   for the interactive simulation loop.

2. **The render loop is sacred.** Nothing blocks `requestAnimationFrame`.
   All non-trivial computation is either pre-computed, batched, or
   offloaded to Web Workers. The main thread owns the GPU and nothing
   else during active rendering.

3. **Degrade gracefully, never fail opaquely.** Every external dependency
   (Celestrak, Redis) has a defined fallback. The user always sees a
   functional application, even if running on demo data.

---

## 2. System Component Diagram
```
┌─────────────────────────────────────────────────────────────────┐
│                        BROWSER (Client)                         │
│                                                                  │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │                    Main Thread                            │   │
│  │                                                           │   │
│  │  ┌─────────────┐    ┌──────────────────────────────┐    │   │
│  │  │  Next.js /  │    │       Three.js Scene          │    │   │
│  │  │  React UI   │◀──▶│  Earth · Objects · Overlays  │    │   │
│  │  │  Components │    │  rAF render loop              │    │   │
│  │  └──────┬──────┘    └──────────────────────────────┘    │   │
│  │         │                        ▲                        │   │
│  │         │                        │ Float32Array           │   │
│  │  ┌──────▼──────────────────────────────────────────┐    │   │
│  │  │              Zustand Stores                       │   │   │
│  │  │  catalog · conjunction · filter · simulation     │    │   │
│  │  └──────────────────┬──────────────────────────────┘    │   │
│  │                     │ postMessage                        │   │
│  └─────────────────────┼──────────────────────────────────┘   │
│                         │                                        │
│         ┌───────────────┼───────────────────┐                   │
│         │               │                   │                   │
│  ┌──────▼──────┐ ┌──────▼──────┐            │                   │
│  │ Propagation │ │ Conjunction │            │                   │
│  │   Worker    │ │   Worker    │            │                   │
│  │  (SGP4 via  │ │ (scan algo) │            │                   │
│  │ satellite.js│ │             │            │                   │
│  └─────────────┘ └─────────────┘            │                   │
│                                              │                   │
│  ┌───────────────────────────────────────────▼──────────────┐   │
│  │                     api-client.ts                         │   │
│  │              fetchWithRetry · ETag · backoff              │   │
│  └───────────────────────────────────────────────────────────┘   │
└──────────────────────────────────┬──────────────────────────────┘
                                   │ HTTPS
┌──────────────────────────────────▼──────────────────────────────┐
│                    Next.js Server (Vercel Edge)                   │
│                                                                   │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │                    API Route Handlers                     │    │
│  │   /api/tle/catalog   /api/tle/refresh   /api/health      │    │
│  │   /api/tle/object/[noradId]                              │    │
│  └───────────────────────┬─────────────────────────────────┘    │
│                           │                                       │
│  ┌────────────────────────▼────────────────────────────────┐    │
│  │                    Server Lib Layer                       │    │
│  │   fetch-celestrak.ts · tle-parser.ts · redis-cache.ts    │    │
│  └────────────────────────┬────────────────────────────────┘    │
└───────────────────────────┼───────────────────────────────────┘
                            │
            ┌───────────────┴────────────────┐
            │                                 │
┌───────────▼──────────┐         ┌────────────▼──────────┐
│   Upstash Redis       │         │   Celestrak.org        │
│   (TLE cache)         │         │   (TLE data source)    │
│   TTL: 7200s          │         │   Public HTTP API      │
└───────────────────────┘         └────────────────────────┘
```

---

## 3. Technology Stack

### 3.1 Frontend

| Concern              | Technology          | Version   | Rationale                                                    |
|----------------------|---------------------|-----------|--------------------------------------------------------------|
| Framework            | Next.js             | 14.x (App Router) | File-based routing, API routes, ISR, Vercel-native  |
| UI Library           | React               | 18.x      | Component model, concurrent features for non-blocking UI     |
| Language             | TypeScript          | 5.x       | Type safety across workers, stores, Three.js interop         |
| 3D Rendering         | Three.js            | r160+     | Industry standard WebGL abstraction; InstancedMesh support   |
| State Management     | Zustand             | 4.x       | Minimal boilerplate; works cleanly outside React components  |
| Orbital Propagation  | satellite.js        | 4.x       | Battle-tested SGP4/SDP4 implementation; runs in Web Workers  |
| Styling              | Tailwind CSS        | 3.x       | Utility-first; easy to enforce design token constraints      |
| CSS Variables        | Native CSS custom properties | — | Design tokens (colors, spacing) defined in globals.css      |
| Animation            | CSS transitions + rAF | —      | No animation library — keeps bundle lean; rAF for 3D sync    |
| Icons                | Lucide React        | latest    | Clean geometric icon set; fits space-console aesthetic       |

### 3.2 Backend

| Concern              | Technology          | Version   | Rationale                                                    |
|----------------------|---------------------|-----------|--------------------------------------------------------------|
| Server Framework     | Next.js API Routes  | 14.x      | Co-located with frontend; zero separate server to maintain   |
| Runtime              | Node.js             | 20.x LTS  | Vercel default; stable fetch API built-in                    |
| Cache                | Upstash Redis       | latest    | Serverless Redis; HTTP REST API; no persistent connection mgmt|
| Cron Jobs            | Vercel Cron         | —         | Native to Vercel; zero infrastructure overhead               |

### 3.3 Infrastructure & Deployment

| Concern              | Technology          | Rationale                                             |
|----------------------|---------------------|-------------------------------------------------------|
| Hosting              | Vercel              | Zero-config Next.js deployment; global CDN; free tier |
| CDN / Static Assets  | Vercel Edge Network | Earth textures, demo dataset served from edge         |
| DNS                  | Vercel Domains      | Integrated with deployment pipeline                   |
| Error Tracking       | Sentry              | Browser + server error capture; session replay        |
| Analytics            | Vercel Analytics    | Privacy-respecting; zero cookie banner required       |

### 3.4 Development Tooling

| Concern              | Technology          | Rationale                                             |
|----------------------|---------------------|-------------------------------------------------------|
| Package Manager      | pnpm                | Faster installs; strict dependency resolution         |
| Linting              | ESLint              | Next.js recommended config + custom rules             |
| Formatting           | Prettier            | Enforced via pre-commit hook                          |
| Git Hooks            | Husky + lint-staged | Lint + format on staged files before every commit     |
| Testing              | Vitest              | Fast; native ESM; compatible with Web Worker testing  |
| E2E Testing          | Playwright          | Cross-browser; good WebGL viewport support            |
| Bundle Analysis      | @next/bundle-analyzer | Monitor Three.js + satellite.js bundle impact       |
| Performance          | Stats.js            | Dev-only FPS/memory overlay on the 3D canvas          |

---

## 4. Folder Structure
```
kessler/
├── .github/
│   ├── copilot-instructions.md       ← Copilot agent instructions
│   └── workflows/
│       ├── ci.yml                    ← Lint, type-check, test on PR
│       └── deploy.yml                ← Deploy to Vercel on main merge
│
├── app/                              ← Next.js App Router root
│   ├── layout.tsx                    ← Root layout: fonts, metadata, providers
│   ├── page.tsx                      ← Single page — renders <KesslerApp />
│   ├── globals.css                   ← Design tokens, resets, global styles
│   └── api/
│       ├── tle/
│       │   ├── catalog/
│       │   │   └── route.ts          ← GET /api/tle/catalog
│       │   ├── refresh/
│       │   │   └── route.ts          ← GET /api/tle/refresh (cron)
│       │   └── object/
│       │       └── [noradId]/
│       │           └── route.ts      ← GET /api/tle/object/:noradId
│       └── health/
│           └── route.ts              ← GET /api/health
│
├── components/                       ← React UI components (pure UI, no 3D)
│   ├── hud/
│   │   ├── StatusBar.tsx             ← Top-left identity + data status
│   │   ├── ObjectCountBadge.tsx      ← Bottom-right object counter
│   │   └── KeyboardHints.tsx         ← Dismissible shortcut overlay
│   ├── panels/
│   │   ├── InfoPanel.tsx             ← Selected object metadata panel
│   │   ├── ConjunctionPanel.tsx      ← Scan results right panel
│   │   └── ConjunctionEventCard.tsx  ← Individual event card component
│   ├── controls/
│   │   ├── TimelineBar.tsx           ← Bottom timeline scrubber
│   │   ├── FilterPanel.tsx           ← Object filter controls
│   │   └── LayerPanel.tsx            ← Visual layer toggles
│   ├── loading/
│   │   ├── LoadingScreen.tsx         ← Initial load overlay
│   │   └── LoadingRing.tsx           ← CSS orbital ring animation
│   └── shared/
│       ├── GhostButton.tsx           ← Reusable ghost-style button
│       ├── MonoValue.tsx             ← Monospace data value + label pair
│       └── SeverityBadge.tsx         ← CRITICAL/HIGH/MODERATE/LOW badge
│
├── scene/                            ← Three.js scene management (non-React)
│   ├── SceneManager.ts               ← Scene init, renderer, rAF loop
│   ├── EarthMesh.ts                  ← Earth + atmosphere + clouds geometry
│   ├── Starfield.ts                  ← Static background star points
│   ├── OrbitalObjects.ts             ← InstancedMesh management for all objects
│   ├── OrbitRing.ts                  ← Selected object orbit ellipse rendering
│   ├── ConjunctionLines.ts           ← Line segments between conjunction pairs
│   ├── HeatmapRings.ts               ← Altitude density torus geometries
│   ├── SunLight.ts                   ← DirectionalLight + solar position model
│   └── SceneCanvas.tsx               ← React wrapper: mounts canvas, owns ref
│
├── workers/
│   ├── propagation.worker.ts         ← SGP4 batch propagation Web Worker
│   └── conjunction.worker.ts         ← Conjunction detection Web Worker
│
├── store/                            ← Zustand stores
│   ├── catalog.ts                    ← SatelliteRecord[], SceneObjectIndex
│   ├── conjunction.ts                ← ConjunctionStore
│   ├── filter.ts                     ← FilterState
│   └── simulation.ts                 ← SimulationState, SimulationClock
│
├── lib/                              ← Server-side utilities
│   ├── fetch-celestrak.ts            ← Upstream TLE fetcher with retry
│   ├── tle-parser.ts                 ← Raw TLE text → TLEObject[]
│   └── redis-cache.ts                ← Upstash Redis read/write wrapper
│
├── hooks/                            ← React custom hooks
│   ├── useSimulationClock.ts         ← Subscribes to simulation epoch
│   ├── useSelectedObject.ts          ← Selected SatelliteRecord + live state
│   └── useConjunctionScan.ts         ← Scan trigger, progress, results
│
├── utils/                            ← Shared pure utilities (client + server)
│   ├── orbital-math.ts               ← deriveOrbitalElements, regime classify
│   ├── format.ts                     ← formatEpoch, formatDuration, formatKm
│   ├── fetch-retry.ts                ← fetchWithRetry client utility
│   └── coordinates.ts                ← ECI ↔ scene unit conversion helpers
│
├── types/
│   └── index.ts                      ← All shared TypeScript types (re-export)
│
├── public/
│   ├── textures/
│   │   ├── earth_daymap_2k.jpg
│   │   ├── earth_specular_2k.jpg
│   │   ├── earth_normal_2k.jpg
│   │   └── earth_clouds_2k.jpg
│   └── data/
│       └── demo-catalog.json         ← 1,000 object fallback dataset
│
├── tests/
│   ├── unit/
│   │   ├── tle-parser.test.ts
│   │   ├── orbital-math.test.ts
│   │   ├── filter-predicate.test.ts
│   │   └── conjunction-scoring.test.ts
│   ├── integration/
│   │   ├── api-catalog.test.ts
│   │   └── api-health.test.ts
│   └── e2e/
│       ├── initial-load.spec.ts
│       ├── object-selection.spec.ts
│       └── conjunction-scan.spec.ts
│
├── .env.local.example                ← Template for required env vars
├── .eslintrc.json
├── .prettierrc
├── next.config.ts
├── tailwind.config.ts
├── tsconfig.json
├── vitest.config.ts
├── playwright.config.ts
├── vercel.json                       ← Cron job + headers config
└── package.json
```

---

## 5. Key Architectural Decisions & Rationale

### 5.1 Client-Side Computation

All SGP4 propagation and conjunction detection runs in the browser in
dedicated Web Workers. This is a deliberate choice against a server-side
computation model. Rationale:

- **Latency:** A server round-trip at every simulation tick (up to 60/sec
  at 1× speed) is architecturally impossible. Client-side propagation
  is the only viable model for a real-time simulation.
- **Cost:** Serverless functions are billed per invocation and duration.
  Running SGP4 propagation for 15,000 objects 60 times per second on a
  server would be prohibitively expensive.
- **Scalability:** Every user runs their own computation. Server load does
  not scale with concurrent users — only TLE cache reads do.

### 5.2 InstancedMesh Over Individual Meshes

All orbital objects are rendered via Three.js `InstancedMesh` — one mesh
per object type, with up to 15,000 instances per mesh. This is non-
negotiable for performance. Individual `Mesh` objects for each tracked
item would produce 15,000+ draw calls per frame, which is catastrophic
for any GPU. `InstancedMesh` reduces this to 3 draw calls total (one per
type: active, rocketBody, debris).

### 5.3 Zustand Over React Context for Stores

The simulation clock, catalog, and filter state are managed by Zustand
rather than React Context. Rationale:
- The render loop (`requestAnimationFrame`) is not a React component and
  cannot consume Context. Zustand's `getState()` is callable anywhere.
- Zustand's selective subscription model prevents unnecessary re-renders
  when unrelated state slices change.
- Workers communicate directly with stores via `getState()` / `setState()`
  without going through React's reconciler.

### 5.4 No ORM, No Database

There is no persistent database in v1.0. This is an explicit design
choice:
- The application has no user state to persist.
- All data is derived from a third-party source (Celestrak) and has a
  defined cache TTL.
- Introducing a database would add infrastructure cost, operational
  complexity, and a potential point of failure — none of which is
  justified by the feature requirements.

### 5.5 Next.js App Router

The App Router (introduced in Next.js 13) is used over the Pages Router
for:
- Route Handlers (replacing API Routes) with cleaner async patterns
- Server Components where appropriate (layout, metadata)
- Built-in support for streaming responses (used for progressive TLE
  catalog loading)

---

## 6. Data Flow — Render Loop Detail

This is the most performance-critical path in the application. Every
decision here has framerate implications.
```
Wall Clock (rAF callback fires, ~16.6ms at 60fps)
    │
    ▼
SimulationClock.tick(now)
    → epochMs += wallDelta × speedMultiplier
    │
    ▼
Should propagate this frame?
    → YES if: (epochMs - lastPropagatedEpochMs) > propagationThreshold
      propagationThreshold:
        speed ≤ 1×:       500ms sim-time  (re-prop at most every 500ms sim)
        speed 10×–100×:   1,000ms sim-time
        speed 1,000×+:    every frame (positions change significantly)
    │
    ├── YES → PropagationWorker.postMessage({ tles, epochMs })
    │             (non-blocking — response arrives in future frame)
    │
    └── NO  → Use last known positions (objects barely moved)
    │
    ▼
Apply last worker response (if available this frame)
    → Unpack Float32Array → InstancedMesh matrix updates
    → mesh.instanceMatrix.needsUpdate = true
    │
    ▼
Update scene state
    → Earth rotation angle
    → Cloud layer rotation angle (0.7× Earth)
    → Sun DirectionalLight position
    → Selected object orbit ring position (every 10 sim-sec)
    → Heatmap rings (every 10 sim-sec if layer is active)
    → Conjunction pulse animations (Math.sin on CRITICAL instances)
    │
    ▼
renderer.render(scene, camera)
    │
    ▼
Update React UI (via Zustand setState — triggers re-render only in
subscribed components)
    → TimelineBar epoch display
    → StatusBar simulation time
    → InfoPanel altitude/velocity (if object selected)
```

---

## 7. Worker Communication Architecture

Both Web Workers use a consistent message-passing protocol.
Workers are created once at app initialization and kept alive for the
full session. They are never terminated except on explicit cleanup
(page unload) or error recovery.

### Worker Initialization
```typescript
// workers/index.ts — created once, exported as singletons
export const propagationWorker = new Worker(
  new URL('./propagation.worker.ts', import.meta.url),
  { type: 'module' }
)

export const conjunctionWorker = new Worker(
  new URL('./conjunction.worker.ts', import.meta.url),
  { type: 'module' }
)
```

### Message Type Safety
All worker messages are typed via discriminated unions:
```typescript
// Inbound to PropagationWorker
type PropWorkerInbound =
  | { type: 'PROPAGATE_BATCH'; tles: TLEObject[]; epochMs: number }
  | { type: 'PING' }

// Outbound from PropagationWorker
type PropWorkerOutbound =
  | { type: 'POSITIONS'; positions: Float32Array; epochMs: number }
  | { type: 'PONG' }
  | { type: 'ERROR'; message: string }
```

The `Float32Array` is transferred (not cloned) using the Transferable
interface: `worker.postMessage(msg, [msg.positions.buffer])`. This
zero-copy transfer is essential for performance with 15k × 3 floats.

---

## 8. Environment Configuration

### next.config.ts
```typescript
const nextConfig = {
  // Enable Web Worker support via webpack worker loader
  webpack: (config) => {
    config.module.rules.push({
      test: /\.worker\.ts$/,
      use: { loader: 'worker-loader' }
    })
    return config
  },

  // Security headers
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-eval'",  // unsafe-eval needed for Three.js
              "worker-src 'self' blob:",
              "connect-src 'self' https://*.upstash.io",
              "img-src 'self' data:",
              "style-src 'self' 'unsafe-inline'"
            ].join('; ')
          }
        ]
      }
    ]
  }
}
```

### vercel.json
```json
{
  "crons": [
    {
      "path": "/api/tle/refresh",
      "schedule": "0 */2 * * *"
    }
  ],
  "headers": [
    {
      "source": "/textures/(.*)",
      "headers": [
        { "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }
      ]
    },
    {
      "source": "/data/(.*)",
      "headers": [
        { "key": "Cache-Control", "value": "public, max-age=3600" }
      ]
    }
  ]
}
```

---

## 9. Dependency Policy

### Permitted Dependencies (pre-approved)
| Package          | Purpose                              |
|------------------|--------------------------------------|
| three            | 3D rendering                         |
| satellite.js     | SGP4 orbital propagation             |
| zustand          | State management                     |
| @upstash/redis   | Redis client                         |
| @sentry/nextjs   | Error tracking                       |
| tailwindcss      | Utility CSS                          |
| lucide-react     | Icons                                |

### Prohibited Dependencies
- **No jQuery or lodash** — native JS is sufficient and keeps bundle lean
- **No animation libraries** (GSAP, Framer Motion, etc.) — all animation
  is CSS transitions or rAF; adding an animation library for a space sim
  is architectural bloat
- **No charting libraries** — all visual output is Three.js or CSS
- **No heavy UI component libraries** (MUI, Chakra, Ant Design) — the
  entire UI is bespoke to the design language; no component library
  fits the space-console aesthetic without fighting it constantly
- **No ORM** (Prisma, Drizzle) — there is no database
- **No state management beyond Zustand** — no Redux, no MobX, no Recoil

### Adding New Dependencies
Any dependency not in the pre-approved list requires justification in the
PR description covering:
1. Why no existing dependency or native API covers the need
2. Bundle size impact (checked with `@next/bundle-analyzer`)
3. Maintenance status (last publish date, open issues, license)

---

*End of System Architecture & Stack*
