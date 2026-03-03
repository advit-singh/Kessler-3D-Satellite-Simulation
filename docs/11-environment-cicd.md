# Kessler — Environment & CI/CD Specification
**Version:** 1.0.0
**Status:** Authoritative
**Last Updated:** 2026-03-02
**Depends On:** 10-git-workflow.md, 06-system-architecture.md

---

## 1. Environment Overview

Kessler operates across three environments. Each maps directly to a
Vercel deployment target and a distinct configuration profile.

| Environment | Branch    | URL                          | Purpose                              |
|-------------|-----------|------------------------------|--------------------------------------|
| Development | local     | `http://localhost:3000`      | Local engineering work               |
| Staging     | `staging` | `https://staging.kessler.app`| Pre-production integration testing   |
| Production  | `main`    | `https://kessler.app`        | Live public application              |

### Environment Promotion Flow
```
Engineer's machine (development)
        │
        │  PR opened → CI runs
        ▼
   Vercel Preview (per-PR ephemeral URL)
        │
        │  PR merged to staging
        ▼
   Staging environment
        │
        │  Staging validated → PR merged to main
        ▼
   Production environment
```

Every PR automatically generates a Vercel Preview deployment — a fully
functional, isolated instance of the application at a unique URL. This
is used for PR review and manual QA before staging promotion.

---

## 2. Environment Differences

| Concern                  | Development              | Staging                      | Production                    |
|--------------------------|--------------------------|------------------------------|-------------------------------|
| Redis                    | Optional (in-memory fallback) | Upstash free tier       | Upstash paid tier             |
| TLE data source          | Celestrak (real) or demo | Celestrak (real)             | Celestrak (real)              |
| Cron job frequency       | Manual trigger only      | Every 2 hours                | Every 2 hours                 |
| Sentry error tracking    | Disabled                 | Enabled (separate project)   | Enabled                       |
| Source maps              | Full inline              | Hidden (uploaded to Sentry)  | Hidden (uploaded to Sentry)   |
| Next.js build mode       | `dev` (HMR, no minify)   | `production`                 | `production`                  |
| Stats.js FPS overlay     | Enabled (dev only)       | Disabled                     | Disabled                      |
| Console logging          | Verbose                  | Errors only                  | Errors only                   |
| Vercel Analytics         | Disabled                 | Disabled                     | Enabled                       |
| Rate limiting            | Disabled                 | Enabled (relaxed thresholds) | Enabled (full thresholds)     |
| `NEXT_PUBLIC_APP_ENV`    | `development`            | `staging`                    | `production`                  |

### Development-Only Features

The following are gated behind `process.env.NODE_ENV === 'development'`
and are stripped from production builds at build time:

- Stats.js FPS/memory/draw-call overlay on the 3D canvas
- Verbose worker timing logs in the browser console
- Red wireframe overlay on selected InstancedMesh bounding volume
- `window.__kessler` debug object exposing catalog store and scene
  manager for browser console inspection
- Performance mark labels visible in Chrome DevTools
```typescript
// utils/dev-tools.ts
export function initDevTools(sceneManager: SceneManager) {
  if (process.env.NODE_ENV !== 'development') return

  // Expose internals for console debugging
  ;(window as Window & { __kessler?: object }).__kessler = {
    catalog: useCatalogStore.getState(),
    scene: sceneManager,
    getObjectByNoradId: (id: number) =>
      useCatalogStore.getState().catalogIndex.get(id)
  }

  // FPS overlay
  const stats = new Stats()
  stats.showPanel(0)
  document.body.appendChild(stats.dom)
  sceneManager.onBeforeRender(() => stats.begin())
  sceneManager.onAfterRender(() => stats.end())
}
```

---

## 3. Environment Variables

### 3.1 Complete Variable Reference

| Variable                       | Envs            | Required | Description                                      |
|--------------------------------|-----------------|----------|--------------------------------------------------|
| `UPSTASH_REDIS_REST_URL`       | staging, prod   | Yes      | Upstash Redis REST endpoint                      |
| `UPSTASH_REDIS_REST_TOKEN`     | staging, prod   | Yes      | Upstash Redis auth token                         |
| `CRON_SECRET`                  | all             | Yes      | Bearer token for `/api/tle/refresh` auth         |
| `NEXT_PUBLIC_SENTRY_DSN`       | staging, prod   | No       | Sentry project DSN for error capture             |
| `SENTRY_AUTH_TOKEN`            | CI only         | No       | Sentry token for source map upload in CI         |
| `NEXT_PUBLIC_APP_VERSION`      | all             | No       | Injected at build — displayed in status bar      |
| `NEXT_PUBLIC_APP_ENV`          | all             | No       | `development` / `staging` / `production`         |
| `NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA` | all        | Auto     | Injected by Vercel — used in health endpoint     |

### 3.2 Secret Handling Rules

- All secrets are stored in **Vercel Environment Variables** dashboard,
  scoped to the appropriate environments (never apply production secrets
  to preview deployments)
- `CRON_SECRET` must be a cryptographically random 32-byte hex string:
```bash
  openssl rand -hex 32
```
- `UPSTASH_REDIS_REST_TOKEN` is scoped to staging and production only —
  development uses the in-memory cache fallback
- `SENTRY_AUTH_TOKEN` is set only in GitHub Actions secrets, not in
  Vercel — it is used exclusively during the CI build step for source
  map upload and never reaches the runtime environment
- Secrets are **never logged**, never included in error messages sent
  to the client, and never referenced in client-side code
  (`NEXT_PUBLIC_` prefix is prohibited for secret values)

### 3.3 Local Development Setup
```bash
# 1. Copy the example env file
cp .env.local.example .env.local

# 2. Fill in the minimum required values:
#    CRON_SECRET — any string works locally, e.g. "dev-secret"
#    UPSTASH_* — leave blank to use in-memory cache fallback
#    Everything else — optional for local development

# 3. Install dependencies
pnpm install

# 4. Start development server
pnpm dev

# Application is available at http://localhost:3000
# TLE data will be fetched from Celestrak on first load
# If Celestrak is unreachable, demo-catalog.json is served automatically
```

---

## 4. CI Pipeline

Defined in `.github/workflows/ci.yml`. Runs on every push to any
branch and on every PR targeting `main` or `staging`.

### 4.1 Full Pipeline Definition
```yaml
# .github/workflows/ci.yml
name: CI

on:
  push:
    branches: ['**']
  pull_request:
    branches: [main, staging]

concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: true  # Cancel in-progress runs when new commit pushed

jobs:
  # ── Job 1: Static Analysis ─────────────────────────────────────────
  static-analysis:
    name: Type Check & Lint
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: pnpm/action-setup@v3
        with:
          version: 9

      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'pnpm'

      - name: Install dependencies
        run: pnpm install --frozen-lockfile

      - name: TypeScript type check
        run: pnpm type-check

      - name: ESLint
        run: pnpm lint

  # ── Job 2: Unit & Integration Tests ────────────────────────────────
  test:
    name: Unit & Integration Tests
    runs-on: ubuntu-latest
    needs: static-analysis
    steps:
      - uses: actions/checkout@v4

      - uses: pnpm/action-setup@v3
        with:
          version: 9

      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'pnpm'

      - name: Install dependencies
        run: pnpm install --frozen-lockfile

      - name: Run unit tests
        run: pnpm test:unit

      - name: Run integration tests
        run: pnpm test:integration
        env:
          CRON_SECRET: ci-test-secret

      - name: Check coverage thresholds
        run: pnpm test:coverage
        # Fails if overall coverage drops below 80%

      - name: Upload coverage report
        uses: actions/upload-artifact@v4
        if: always()
        with:
          name: coverage-report
          path: coverage/
          retention-days: 7

  # ── Job 3: Build Verification ───────────────────────────────────────
  build:
    name: Production Build
    runs-on: ubuntu-latest
    needs: static-analysis
    steps:
      - uses: actions/checkout@v4

      - uses: pnpm/action-setup@v3
        with:
          version: 9

      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'pnpm'

      - name: Install dependencies
        run: pnpm install --frozen-lockfile

      - name: Build
        run: pnpm build
        env:
          CRON_SECRET: ci-build-secret
          NEXT_PUBLIC_APP_VERSION: ${{ github.sha }}
          NEXT_PUBLIC_APP_ENV: production

      - name: Check bundle size
        run: pnpm bundle-size
        # Fails if first-load JS exceeds 400KB gzipped
        # Uses bundlewatch or next/bundle-analyzer in CI mode

      - name: Upload build artifact
        uses: actions/upload-artifact@v4
        with:
          name: next-build
          path: .next/
          retention-days: 1

  # ── Job 4: Security Audit ───────────────────────────────────────────
  security:
    name: Security Audit
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: pnpm/action-setup@v3
        with:
          version: 9

      - name: Install dependencies
        run: pnpm install --frozen-lockfile

      - name: Audit dependencies
        run: pnpm audit --audit-level high
        # Fails on HIGH or CRITICAL severity vulnerabilities

  # ── Job 5: E2E Tests (PR to main only) ─────────────────────────────
  e2e:
    name: E2E Tests
    runs-on: ubuntu-latest
    needs: build
    if: github.event_name == 'pull_request' &&
        github.base_ref == 'main'
    steps:
      - uses: actions/checkout@v4

      - uses: pnpm/action-setup@v3
        with:
          version: 9

      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'pnpm'

      - name: Install dependencies
        run: pnpm install --frozen-lockfile

      - name: Install Playwright browsers
        run: pnpm exec playwright install --with-deps chromium firefox webkit

      - name: Download build artifact
        uses: actions/download-artifact@v4
        with:
          name: next-build
          path: .next/

      - name: Run E2E tests
        run: pnpm test:e2e
        env:
          CRON_SECRET: ci-test-secret
          # No Redis in E2E — app uses demo catalog
          CI: true

      - name: Upload Playwright report
        uses: actions/upload-artifact@v4
        if: failure()
        with:
          name: playwright-report
          path: playwright-report/
          retention-days: 7
```

### 4.2 Pipeline Execution Matrix

| Event                          | Static | Test | Build | Security | E2E |
|--------------------------------|--------|------|-------|----------|-----|
| Push to feature branch         | ✅     | ✅   | ✅    | ✅       | ❌  |
| PR to `staging`                | ✅     | ✅   | ✅    | ✅       | ❌  |
| PR to `main`                   | ✅     | ✅   | ✅    | ✅       | ✅  |
| Push to `main` (post-merge)    | ✅     | ✅   | ✅    | ✅       | ✅  |

E2E tests are the most expensive step (~5–8 minutes). Running them only
on PRs targeting `main` keeps iteration speed high on feature branches
while ensuring full coverage before production deployment.

### 4.3 CI Environment Variables

Set as GitHub Actions secrets in the repository settings:

| Secret                    | Used In Job   | Description                            |
|---------------------------|---------------|----------------------------------------|
| `CRON_SECRET`             | test, build   | Dummy value for CI — not a real secret |
| `SENTRY_AUTH_TOKEN`       | build         | Upload source maps to Sentry           |
| `VERCEL_TOKEN`            | deploy        | Vercel API token for deploy workflow   |
| `VERCEL_ORG_ID`           | deploy        | Vercel organization ID                 |
| `VERCEL_PROJECT_ID`       | deploy        | Vercel project ID                      |

---

## 5. Deployment Pipeline

Defined in `.github/workflows/deploy.yml`. Triggers only on pushes to
`main` after CI passes.
```yaml
# .github/workflows/deploy.yml
name: Deploy

on:
  push:
    branches: [main]

jobs:
  deploy-production:
    name: Deploy to Production
    runs-on: ubuntu-latest
    environment: production
    needs: []  # CI workflow must pass first (enforced by branch protection)
    steps:
      - uses: actions/checkout@v4

      - name: Deploy to Vercel (production)
        uses: amondnet/vercel-action@v25
        with:
          vercel-token: ${{ secrets.VERCEL_TOKEN }}
          vercel-org-id: ${{ secrets.VERCEL_ORG_ID }}
          vercel-project-id: ${{ secrets.VERCEL_PROJECT_ID }}
          vercel-args: '--prod'
          working-directory: ./

      - name: Verify deployment health
        run: |
          sleep 15  # Allow deployment to propagate
          STATUS=$(curl -s https://kessler.app/api/health | jq -r '.status')
          if [ "$STATUS" = "unhealthy" ]; then
            echo "Health check failed: $STATUS"
            exit 1
          fi
          echo "Deployment healthy: $STATUS"

      - name: Create Sentry release
        uses: getsentry/action-release@v1
        env:
          SENTRY_AUTH_TOKEN: ${{ secrets.SENTRY_AUTH_TOKEN }}
          SENTRY_ORG: kessler
          SENTRY_PROJECT: kessler-web
        with:
          environment: production
          version: ${{ github.sha }}
```

### 5.1 Vercel Deployment Configuration

Vercel is configured to handle deployments for all three environments
through its native Git integration plus the CI deploy workflow above.
```
Vercel Project Settings:
  Framework Preset:      Next.js
  Root Directory:        ./
  Build Command:         pnpm build
  Output Directory:      .next
  Install Command:       pnpm install --frozen-lockfile
  Node.js Version:       20.x

Production Branch:       main      → kessler.app
Staging Branch:          staging   → staging.kessler.app
Preview Branches:        all other branches → {branch}.kessler.app (ephemeral)
```

### 5.2 Build-Time Optimizations

The following are applied in `next.config.ts` for production builds:
```typescript
const nextConfig = {
  // Compress responses
  compress: true,

  // Strict mode for catching React issues early
  reactStrictMode: true,

  // Bundle analyzer (enable by setting ANALYZE=true)
  ...(process.env.ANALYZE === 'true' && {
    // @next/bundle-analyzer config injected here
  }),

  // Headers for static assets (earth textures, demo data)
  async headers() {
    return [
      {
        source: '/textures/(.*)',
        headers: [{
          key: 'Cache-Control',
          value: 'public, max-age=31536000, immutable'
        }]
      },
      {
        source: '/data/(.*)',
        headers: [{
          key: 'Cache-Control',
          value: 'public, max-age=3600, stale-while-revalidate=3600'
        }]
      }
    ]
  },

  // Transpile Three.js for optimal tree-shaking
  transpilePackages: ['three'],
}
```

---

## 6. Rollback Strategy

### 6.1 Instant Rollback (< 2 minutes)

Vercel maintains a full deployment history. Any previous deployment can
be promoted back to production instantly via the Vercel dashboard or CLI
without a code change or CI run.
```bash
# Via CLI — list recent deployments
vercel ls kessler

# Promote a specific deployment to production
vercel promote {deployment-url} --scope kessler
```

This is the primary rollback mechanism. It is used when:
- A deployment causes a spike in Sentry error rate
- The health check endpoint returns `unhealthy` after deploy
- A critical visual regression is reported

### 6.2 Code Revert (< 10 minutes)

If the issue cannot be resolved by rollback alone (e.g. the bad code
also poisoned the Redis cache), a revert commit is created:
```bash
# Identify the bad merge commit SHA
git log --oneline main

# Create a revert commit
git revert {commit-sha} --no-edit

# Push directly to main (only allowed for revert commits on critical incidents)
# This triggers the CI pipeline and Vercel redeploy
git push origin main
```

Revert commits follow the standard commit message format:
```
revert: feat(worker): add spatial grid partitioning to conjunction scan

Reverts commit a1b2c3d.

Reason: Conjunction scan returns zero events for all inputs in
production. Investigation in progress on fix/conjunction-grid-debug.
```

### 6.3 Cache Recovery

If a bad TLE parse poisons the Redis cache:
```bash
# Flush only the affected cache key (not the entire Redis instance)
# Via Upstash Redis console or CLI:
DEL tle:catalog:all
DEL tle:catalog:active
DEL tle:catalog:debris

# Next request to /api/tle/catalog will trigger a fresh Celestrak fetch
# and repopulate the cache. Demo data serves in the interim.
```

### 6.4 Rollback Decision Matrix

| Symptom                                   | Action                               | Time to Recover |
|-------------------------------------------|--------------------------------------|-----------------|
| Sentry error rate > 5% of sessions        | Vercel instant rollback              | < 2 min         |
| Health endpoint returns `unhealthy`       | Vercel instant rollback              | < 2 min         |
| 3D scene fails to render (WebGL error)    | Vercel instant rollback              | < 2 min         |
| Conjunction scan returns wrong results    | Code revert + new fix branch         | < 10 min        |
| TLE data corrupted in cache               | Flush Redis keys                     | < 5 min         |
| Celestrak API changes format              | Patch `tle-parser.ts` + emergency PR | < 30 min        |

---

## 7. Package.json Scripts Reference

All CI commands reference these scripts. Every script must exist and
must not silently pass on failure.
```json
{
  "scripts": {
    "dev":              "next dev",
    "build":            "next build",
    "start":            "next start",
    "type-check":       "tsc --noEmit",
    "lint":             "eslint . --max-warnings 0",
    "format":           "prettier --write .",
    "format:check":     "prettier --check .",
    "test:unit":        "vitest run tests/unit",
    "test:integration": "vitest run tests/integration",
    "test:coverage":    "vitest run --coverage",
    "test:e2e":         "playwright test",
    "test:e2e:ui":      "playwright test --ui",
    "test:all":         "pnpm test:unit && pnpm test:integration && pnpm test:e2e",
    "bundle-size":      "ANALYZE=true next build",
    "lighthouse":       "lhci autorun",
    "prepare":          "husky"
  }
}
```

---

## 8. Monitoring & Alerting

### 8.1 Uptime Monitoring

Vercel's built-in checks ping the production URL every 60 seconds.
Additionally, a lightweight external monitor is configured via
UptimeRobot (free tier) targeting `/api/health`:
```
Monitor URL:       https://kessler.app/api/health
Check interval:    5 minutes
Alert condition:   HTTP status != 200 OR response.status == "unhealthy"
Alert channels:    Email + Slack webhook
```

### 8.2 Performance Monitoring

Vercel Analytics captures Web Vitals from real user sessions
automatically. Thresholds that trigger review:

| Metric | Alert Threshold  | Action                                  |
|--------|------------------|-----------------------------------------|
| LCP    | > 4,000ms p75    | Investigate asset loading or TTFB       |
| TTFB   | > 800ms p75      | Investigate Redis latency or cold starts|
| CLS    | > 0.1 p75        | Investigate layout shift in UI panels   |

### 8.3 Error Rate Monitoring

Sentry is configured to alert when:
- Any new unhandled error type appears in production
- Error rate exceeds 1% of sessions over a 1-hour window
- Worker crash events exceed 5 per hour

Alerts route to Slack `#kessler-alerts` channel.

---

*End of Environment & CI/CD Specification*
