# Kessler — README Blueprint
# (This document IS the README.md for the repository root)
**Version:** 1.0.0
**Last Updated:** 2026-03-02

---

<!-- The README renders on GitHub and should be visually clean.
     ASCII art and sparse formatting reinforce the space-console aesthetic.
     No emoji. No badges that aren't functional. No marketing fluff. -->
```
██╗  ██╗███████╗███████╗███████╗██╗     ███████╗██████╗
██║ ██╔╝██╔════╝██╔════╝██╔════╝██║     ██╔════╝██╔══██╗
█████╔╝ █████╗  ███████╗███████╗██║     █████╗  ██████╔╝
██╔═██╗ ██╔══╝  ╚════██║╚════██║██║     ██╔══╝  ██╔══██╗
██║  ██╗███████╗███████║███████║███████╗███████╗██║  ██║
╚═╝  ╚═╝╚══════╝╚══════╝╚══════╝╚══════╝╚══════╝╚═╝  ╚═╝
```

**Real-time 3D orbital mechanics simulation and collision prediction.**

Kessler ingests live Two-Line Element (TLE) data from Celestrak, propagates
the orbits of 15,000+ tracked objects using the SGP4/SDP4 standard, and
renders them in a fully interactive WebGL environment. A built-in conjunction
detection engine projects every tracked object's trajectory forward 72 hours
and flags predicted close-approach events by severity.

Named after Donald Kessler, whose 1978 paper theorized the cascade collision
scenario now known as Kessler Syndrome.

---

## What It Does

- **Live orbital rendering** — 15,000+ active satellites, rocket bodies,
  and debris fragments rendered in accurate 3D positions derived from
  real-world TLE telemetry, updated every 2 hours
- **SGP4 propagation** — the same orbital mechanics standard used by NORAD,
  running client-side in a Web Worker
- **Conjunction engine** — forward-projects all tracked objects 72 hours and
  identifies close-approach events, scored by proximity, relative velocity,
  and object mass class
- **Time warp** — scrub ±7 days from now at speeds from 0.1× to 10,000×
  to watch orbital traffic patterns evolve and witness predicted events
  before they occur
- **Density heatmap** — altitude-band density visualization showing which
  orbital shells are most congested
- **Filtering** — filter the catalog by object type, country, orbital regime,
  operational status, altitude range, and launch year

---

## Stack
```
Frontend    Next.js 14 (App Router) · React 18 · TypeScript 5
3D          Three.js r160+ · WebGL2
Physics     satellite.js v4 (SGP4/SDP4)
State       Zustand 4
Styling     Tailwind CSS 3 · CSS custom properties
Backend     Next.js API Routes · Node.js 20
Cache       Upstash Redis
Deploy      Vercel
Testing     Vitest · Playwright
```

---

## Prerequisites
```
Node.js     >= 20.0.0
pnpm        >= 9.0.0
```

A modern browser with WebGL2 support is required to run the application.
Supported: Chrome 110+, Firefox 115+, Safari 16+, Edge 110+.

---

## Local Development Setup

### 1. Clone the repository
```bash
git clone https://github.com/your-org/kessler.git
cd kessler
```

### 2. Install dependencies
```bash
pnpm install
```

This also installs git hooks via Husky automatically.

### 3. Configure environment variables
```bash
cp .env.local.example .env.local
```

Open `.env.local` and fill in the required values:
```bash
# Required — any string works locally
CRON_SECRET=local-dev-secret

# Optional — leave blank to use in-memory cache (Redis not required locally)
UPSTASH_REDIS_REST_URL=
UPSTASH_REDIS_REST_TOKEN=

# Optional — leave blank to disable error tracking locally
NEXT_PUBLIC_SENTRY_DSN=
```

Redis is not required for local development. If the Upstash variables are
left blank, the application uses an in-memory Map as a cache equivalent
with identical behavior.

### 4. Start the development server
```bash
pnpm dev
```

The application is available at `http://localhost:3000`.

On first load, the server fetches the live TLE catalog from Celestrak
(~500KB–2MB). If Celestrak is unreachable, the bundled demo catalog
(1,000 objects) is served automatically with a visible notice.

---

## Project Structure
```
kessler/
├── app/                    Next.js App Router — pages and API routes
│   ├── api/tle/            TLE catalog endpoints
│   ├── api/health/         Health check endpoint
│   ├── globals.css         Design tokens and global styles
│   ├── layout.tsx          Root layout
│   └── page.tsx            Application entry point
│
├── components/             React UI components (HUD, panels, controls)
├── scene/                  Three.js scene management (non-React)
├── workers/                Web Workers — propagation and conjunction
├── store/                  Zustand state stores
├── lib/                    Server-side utilities (fetch, parse, cache)
├── utils/                  Shared pure utilities (math, format, coords)
├── types/                  TypeScript type definitions
├── public/
│   ├── textures/           Earth surface textures (NASA Visible Earth)
│   └── data/               Bundled demo catalog fallback
└── tests/
    ├── unit/               Vitest unit tests
    ├── integration/        Vitest integration tests
    └── e2e/                Playwright end-to-end tests
```

Full architecture documentation is in `docs/06-system-architecture.md`.

---

## Available Scripts
```bash
# Development
pnpm dev                    Start development server with HMR
pnpm build                  Build for production
pnpm start                  Start production server locally

# Quality
pnpm type-check             TypeScript type checking (no emit)
pnpm lint                   ESLint with zero-warning policy
pnpm format                 Prettier formatting (writes files)
pnpm format:check           Prettier check (CI mode — no writes)

# Testing
pnpm test:unit              Unit tests via Vitest
pnpm test:integration       Integration tests via Vitest
pnpm test:coverage          Full test suite with V8 coverage report
pnpm test:e2e               Playwright end-to-end tests (all browsers)
pnpm test:e2e:ui            Playwright with interactive UI mode
pnpm test:all               Unit + integration + E2E in sequence

# Analysis
pnpm bundle-size            Production build with bundle analyzer
pnpm lighthouse             Lighthouse CI audit against production build
```

---

## Running Tests

### Unit and Integration Tests
```bash
# Run all unit tests once
pnpm test:unit

# Run with coverage report
pnpm test:coverage
# Coverage report written to ./coverage/index.html
# Build fails if overall coverage drops below 80%

# Watch mode during development
pnpm exec vitest
```

### End-to-End Tests

E2E tests require a running Next.js server. Playwright starts the server
automatically using the `webServer` config in `playwright.config.ts`.
```bash
# Run all E2E tests (headless, all browsers)
pnpm test:e2e

# Run with Playwright UI (interactive, great for debugging)
pnpm test:e2e:ui

# Run a specific test file
pnpm exec playwright test tests/e2e/conjunction-scan.spec.ts

# Run only Chromium (faster for local iteration)
pnpm exec playwright test --project=chromium
```

On test failure, Playwright writes a report to `./playwright-report/`.
Open it with:
```bash
pnpm exec playwright show-report
```

---

## Deployment

### Deploying to Vercel

The application is designed to deploy to Vercel with zero configuration.

#### First-Time Setup

1. Install the Vercel CLI:
```bash
   pnpm add -g vercel
```

2. Link the project:
```bash
   vercel link
```

3. Set environment variables in the Vercel dashboard under
   **Settings → Environment Variables**:

   | Variable                     | Environments          |
   |------------------------------|-----------------------|
   | `UPSTASH_REDIS_REST_URL`     | Production, Preview   |
   | `UPSTASH_REDIS_REST_TOKEN`   | Production, Preview   |
   | `CRON_SECRET`                | All                   |
   | `NEXT_PUBLIC_SENTRY_DSN`     | Production, Preview   |

4. Deploy:
```bash
   vercel --prod
```

#### Continuous Deployment

Merging to `main` triggers an automatic production deployment via the
GitHub Actions workflow in `.github/workflows/deploy.yml`. The cron job
for TLE refresh runs automatically via Vercel Cron (configured in
`vercel.json`) at the top of every even hour UTC.

#### Upstash Redis Setup

1. Create a free database at [upstash.com](https://upstash.com)
2. Select the region closest to your Vercel deployment region
3. Copy the REST URL and REST token into Vercel environment variables
4. The application handles the rest — no schema or migration required

#### Verifying a Deployment

After deployment, verify the application is healthy:
```bash
curl https://kessler.app/api/health | jq '.status'
# Expected: "healthy" or "degraded" (degraded is operational)
# "unhealthy" indicates a critical failure requiring immediate investigation
```

---

## Architecture Overview

Kessler follows a compute-at-the-client model. The server does nothing
except cache and proxy TLE data. All orbital mechanics run in the browser.
```
Celestrak (external) → Redis cache → /api/tle/catalog → Browser

Browser:
  Main Thread          — React UI + Three.js render loop
  PropagationWorker    — SGP4 batch position updates (satellite.js)
  ConjunctionWorker    — Forward propagation + close-approach detection
```

The render loop runs at up to 60fps. Position updates are computed in a
dedicated Web Worker and transferred to the main thread as zero-copy
`Float32Array` buffers applied directly to `InstancedMesh` matrix
attributes. All 15,000+ objects are rendered in 3 GPU draw calls.

Full technical documentation is in `docs/`.

---

## Data Source

TLE data is sourced from [Celestrak](https://celestrak.org), operated by
Dr. T.S. Kelso. The catalog is refreshed every 2 hours server-side and
cached in Redis. All data is publicly available with no authentication
requirement.

The catalog includes:
- Active satellites (~9,000 objects)
- Rocket bodies (~2,000 objects)
- Tracked debris fragments (~14,000 objects)

**Limitations:**
- Sub-10cm debris fragments are not tracked in any public catalog and
  are therefore not represented in Kessler
- SGP4 propagation accuracy degrades beyond 7 days from a TLE's epoch
- Satellite maneuvers are not modeled — conjunction predictions assume
  all objects continue on their current unperturbed trajectories
- Formation-flying satellite pairs (e.g. Starlink) are filtered from
  conjunction results using COSPAR launch designator matching

---

## Keyboard Shortcuts
```
R           Reset camera to default position
F           Fit all visible objects in view
Space       Play / Pause simulation
[           Decrease simulation speed one step
]           Increase simulation speed one step
Escape      Deselect object / Close active panel
H           Toggle UI visibility (screenshot mode)
```

---

## Browser Requirements

WebGL2 is required. The application does not fall back to WebGL1 —
the performance characteristics of WebGL1 with 15,000 instanced objects
are unacceptable.

| Browser        | Minimum Version |
|----------------|-----------------|
| Chrome         | 110+            |
| Firefox        | 115+            |
| Safari         | 16+             |
| Edge           | 110+            |

Phone form factor is not supported. The application is optimized for
desktop and tablet viewports.

---

## Contributing

### Getting Started

1. Fork the repository and clone your fork
2. Follow the local development setup steps above
3. Create a feature branch: `git checkout -b feat/your-feature-name`
4. Make your changes following the coding standards in `docs/08-coding-standards.md`
5. Ensure all tests pass: `pnpm test:all`
6. Submit a pull request following the template in `docs/10-git-workflow.md`

### Before Submitting a PR
```bash
pnpm type-check     # Must pass with zero errors
pnpm lint           # Must pass with zero warnings
pnpm test:coverage  # Must maintain >= 80% overall coverage
pnpm build          # Must produce a successful production build
```

### Code of Conduct

This project follows the
[Contributor Covenant](https://www.contributor-covenant.org/) v2.1.

### Areas Welcoming Contribution

- Additional TLE data source integrations (Space-Track.org)
- Improved conjunction detection accuracy (numerical integration)
- Ground track projection overlay
- Object search and autocomplete
- Accessibility improvements to the 3D canvas

---

## Documentation Index

All technical documentation lives in `docs/`. Read these before
making significant changes.

| Document | Contents |
|----------|----------|
| `docs/01-product-vision.md`         | Goals, personas, success metrics    |
| `docs/02-user-journey-flows.md`     | UI/UX flows, design tokens, states  |
| `docs/03-feature-inventory.md`      | Feature specs, algorithms, AC       |
| `docs/04-api-contract.md`           | Endpoint definitions, schemas       |
| `docs/05-data-model.md`             | Entity types, in-memory structures  |
| `docs/06-system-architecture.md`    | Component diagram, stack, structure |
| `docs/07-non-functional-requirements.md` | Performance, security, observability |
| `docs/08-coding-standards.md`       | TypeScript rules, conventions       |
| `docs/09-testing-strategy.md`       | Test patterns, coverage targets     |
| `docs/10-git-workflow.md`           | Branch strategy, commit format      |
| `docs/11-environment-cicd.md`       | Environments, CI pipeline           |
| `docs/12-risk-edge-cases.md`        | Known risks and mitigations         |

---

## Known Limitations

- **Sub-10cm debris:** Not tracked in any public catalog
- **Maneuver modeling:** Conjunction predictions assume fixed trajectories
- **Long-range accuracy:** SGP4 degrades past 7 days from TLE epoch
- **Phone support:** Not available — GPU performance insufficient
- **Offline mode:** Not available — requires TLE fetch on first load
- **GEO position precision:** 32-bit float quantization causes ~1km
  jitter at GEO altitudes; imperceptible at typical viewing distances

---

## License

MIT License. See `LICENSE` for full text.

TLE data courtesy of [Celestrak](https://celestrak.org) —
Dr. T.S. Kelso. Earth textures courtesy of
[NASA Visible Earth](https://visibleearth.nasa.gov) — public domain.

---

## Acknowledgments

- **Donald Kessler** — NASA scientist who first described the orbital
  debris cascade scenario in 1978
- **Dr. T.S. Kelso** — Celestrak operator and lifelong advocate for
  open access to orbital data
- **satellite.js** — the open-source SGP4/SDP4 implementation that
  powers all orbital propagation in this application

---

*KESSLER · ORBITAL SURVEILLANCE SYSTEM · v1.0.0*
