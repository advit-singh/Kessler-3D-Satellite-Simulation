# Kessler — Git & Workflow Standards
**Version:** 1.0.0
**Status:** Authoritative
**Last Updated:** 2026-03-02
**Depends On:** 08-coding-standards.md

---

## 1. Philosophy

The git history is a first-class engineering artifact. It must be readable
as a chronological narrative of the project's construction. A well-maintained
history means any engineer can bisect a bug to a specific commit, understand
exactly what changed and why, and roll back a deployment with confidence.

Three rules govern everything in this document:
1. **Every commit is deployable.** `main` is always in a state that can
   be shipped to production. No broken builds, no half-finished features.
2. **Every commit explains itself.** The commit message answers "what
   changed" and "why it changed" without requiring the reader to diff
   the code.
3. **History is never rewritten after merge.** Force-pushing to `main`
   or `staging` is prohibited. Rebase and amend freely on feature
   branches before merge — never after.

---

## 2. Branch Strategy

Kessler uses a simplified trunk-based development model with short-lived
feature branches. There are no long-running `develop` or `release` branches.

### 2.1 Permanent Branches

| Branch    | Purpose                                      | Direct Push | Force Push |
|-----------|----------------------------------------------|-------------|------------|
| `main`    | Production-ready code. Deploys to Vercel.    | ❌ Never    | ❌ Never   |
| `staging` | Pre-production integration. Vercel preview.  | ❌ Never    | ❌ Never   |

All changes to `main` and `staging` go through pull requests.
Branch protection rules enforce this at the GitHub repository level.

### 2.2 Feature Branches

All development happens on short-lived branches cut from `main`.
Branches must be merged or abandoned within **7 days** of creation.
A branch open longer than 7 days is a signal the work is too large
and needs to be decomposed.

### 2.3 Branch Naming Convention

Format: `{type}/{short-description}`

| Type       | When to Use                                            | Example                          |
|------------|--------------------------------------------------------|----------------------------------|
| `feat/`    | New feature or capability                              | `feat/conjunction-scan-engine`   |
| `fix/`     | Bug fix                                                | `fix/orbit-ring-dispose-leak`    |
| `perf/`    | Performance improvement (no behavior change)           | `perf/instancedmesh-batch-update`|
| `refactor/`| Code restructuring (no behavior or feature change)     | `refactor/worker-message-types`  |
| `test/`    | Adding or fixing tests only                            | `test/tle-parser-edge-cases`     |
| `docs/`    | Documentation changes only                            | `docs/architecture-diagram`      |
| `chore/`   | Tooling, config, dependency updates                    | `chore/update-threejs-r161`      |
| `ci/`      | CI/CD pipeline changes                                 | `ci/add-playwright-webkit`       |

Rules:
- All lowercase
- Words separated by hyphens — no underscores, no slashes within
  the description segment
- Maximum 40 characters total (including the type prefix)
- No ticket/issue numbers in branch names — those belong in commit
  messages
```bash
# ✅ Valid branch names
feat/timeline-scrubber
fix/tle-parser-checksum
perf/conjunction-spatial-grid
chore/update-satellite-js-v4

# ❌ Invalid
feature/TimelineScrubber       # wrong type prefix, PascalCase
fix/ISSUE-142-tle-parser       # ticket number in branch name
feat/add-the-new-timeline-scrubber-component-with-speed-controls  # too long
```

---

## 3. Commit Message Format

Kessler follows the **Conventional Commits** specification with project-
specific scope rules. Every commit message is machine-parseable and
human-readable.

### 3.1 Format
```
{type}({scope}): {description}

{body — optional}

{footer — optional}
```

### 3.2 Type

| Type       | When to Use                                             |
|------------|---------------------------------------------------------|
| `feat`     | Introduces a new user-facing feature                    |
| `fix`      | Fixes a bug that affects behavior                       |
| `perf`     | Improves performance without changing behavior          |
| `refactor` | Restructures code without changing behavior or features |
| `test`     | Adds or modifies tests only                             |
| `docs`     | Documentation changes only                             |
| `chore`    | Build system, tooling, dependency updates               |
| `ci`       | CI/CD pipeline configuration                           |
| `style`    | Formatting changes only (Prettier output, whitespace)   |
| `revert`   | Reverts a previous commit                               |

### 3.3 Scope

The scope identifies which part of the codebase the commit touches.
Scope is mandatory for `feat`, `fix`, and `perf` commits.

| Scope          | Covers                                           |
|----------------|--------------------------------------------------|
| `scene`        | Three.js scene files (`scene/`)                  |
| `worker`       | Web Worker files (`workers/`)                    |
| `api`          | API route handlers (`app/api/`)                  |
| `store`        | Zustand stores (`store/`)                        |
| `ui`           | React components (`components/`)                 |
| `lib`          | Server-side utilities (`lib/`)                   |
| `utils`        | Shared pure utilities (`utils/`)                 |
| `types`        | TypeScript type definitions                      |
| `config`       | Configuration files (next.config, tailwind, etc.)|
| `deps`         | Dependency updates                               |

### 3.4 Description

- Imperative mood: "add", "fix", "remove" — not "added", "fixes", "removed"
- Lowercase first letter
- No period at the end
- Maximum 72 characters including type, scope, and colon
```
# ✅ Correct imperative mood
feat(worker): add spatial grid partitioning to conjunction scan
fix(scene): dispose orbit ring geometry on object deselect
perf(worker): transfer Float32Array as Transferable to avoid copy

# ❌ Wrong mood / capitalization / punctuation
feat(worker): Added spatial grid partitioning.
fix(scene): Fixes orbit ring geometry disposal.
```

### 3.5 Body

The body is optional but required when the commit:
- Changes an algorithm or approach in a non-obvious way
- Fixes a subtle bug that needs context to understand
- Makes a trade-off that future engineers should know about
```
fix(worker): handle NaN propagation result for decayed objects

satellite.js returns NaN for position components when an object's
orbit has decayed (re-entered atmosphere). Previously this was passed
directly to the InstancedMesh matrix update, producing invisible but
technically present corrupted instances.

Now any object returning NaN from propagation is flagged as isDecayed
and its instance scale is set to (0,0,0). The NaN is never written to
the matrix buffer.
```

Body rules:
- Wrapped at 80 characters per line
- Blank line between description and body
- Explains the "why" — the code already shows the "what"

### 3.6 Footer

The footer is used for two purposes only:
```
# Referencing a GitHub issue
Closes #142
Fixes #89
Refs #201

# Breaking change notation (should be extremely rare in v1.0)
BREAKING CHANGE: PropagationWorker message format updated.
All callers of postMessage must send { type, tles, epochMs } — the
previous { tles, epoch } shape is no longer accepted.
```

### 3.7 Complete Commit Examples
```
feat(scene): add altitude zone ring labels for LEO MEO GEO bands

Renders three translucent TorusGeometry rings at LEO/MEO/GEO boundary
altitudes when the "Altitude Zone Labels" layer is toggled. Rings
include Three.js Sprite labels positioned at the ring's equatorial
point facing the camera.

Rings use renderOrder: -2 to stay behind all object points and
heatmap rings.
```
```
fix(api): serve stale cache when Celestrak returns 429

Previously the route handler was propagating the 429 status code
directly to the client, causing the frontend to show an error state
even though valid (if slightly old) cached data was available.

Now any non-2xx Celestrak response falls through to the cache layer.
Only when no cache exists at all does the route serve the demo dataset.

Closes #34
```
```
perf(worker): skip GEO object re-propagation on sub-second time steps

GEO objects at 35,786km move ~3km/s. At 1× real-time speed (16ms
frame interval), they move ~48m per frame — well under any visible
threshold. Re-propagating all 500+ GEO objects every frame was
consuming ~15ms of the worker's time budget.

Now GEO objects re-propagate every 10 frames at 1× speed, falling
back to the previous position for intermediate frames. At 10× speed
and above, all objects propagate every frame as before.
```

---

## 4. Pull Request Standards

### 4.1 PR Title

The PR title follows the same format as a commit message description:
`{type}({scope}): {description}`

The PR title becomes the squash-merge commit message on merge to `main`.
It must be accurate and complete — it is the permanent record.

### 4.2 PR Size

| PR Size       | Lines Changed | Guidance                                   |
|---------------|---------------|--------------------------------------------|
| Small         | < 200         | Ideal. Fast to review, easy to understand. |
| Medium        | 200–500       | Acceptable for feature additions.          |
| Large         | 500–1000      | Requires justification in PR description.  |
| Too Large     | > 1000        | Must be decomposed before review begins.   |

A PR that touches more than 1000 lines should be split into smaller,
independently-mergeable PRs. This is not bureaucracy — it is the
difference between a reviewer who actually understands the change and
one who approves it to make it go away.

### 4.3 PR Description Template

Every PR must include a description following this template:
```markdown
## What
<!-- One paragraph. What does this PR do? What user-facing or
     system behavior changes? -->

## Why
<!-- Why is this change needed? What problem does it solve?
     Link to the relevant spec document section if applicable. -->

## How
<!-- Brief technical summary of the approach taken. 
     Any non-obvious decisions? Trade-offs made? -->

## Testing
<!-- How was this tested? Which test files were added or updated?
     For UI changes: describe manual testing steps performed. -->

## Screenshots / recordings (if UI change)
<!-- Attach before/after screenshots or a screen recording. 
     The space-console aesthetic must be maintained. -->

## Checklist
- [ ] Tests added or updated for all new behavior
- [ ] `pnpm type-check` passes with zero errors
- [ ] `pnpm lint` passes with zero warnings
- [ ] `pnpm test` passes with no regressions
- [ ] Coverage does not drop below 80%
- [ ] No `console.log` left in component files
- [ ] No commented-out code
- [ ] No magic numbers without named constants
- [ ] Three.js geometry/material disposal verified (if scene changes)
- [ ] Design token usage verified (no hardcoded hex values in components)
- [ ] Performance: no new draw calls added unnecessarily
- [ ] `NEXT_PUBLIC_` env vars documented in `.env.local.example`
```

### 4.4 Review Requirements

| Change Type                         | Required Approvals |
|-------------------------------------|--------------------|
| Any change to `workers/`            | 1 — must verify physics correctness |
| Any change to `lib/` or `app/api/`  | 1 — must verify error handling      |
| Any change to `scene/`              | 1 — must verify dispose patterns    |
| Documentation only (`docs/`)        | 0 — auto-merge permitted            |
| Dependency updates (patch version)  | 0 — auto-merge if CI passes         |
| Dependency updates (major/minor)    | 1 — must review changelog           |

### 4.5 Merge Strategy

**Squash and merge** is the only permitted merge strategy for PRs into
`main`. This keeps the `main` history clean — one commit per feature,
one commit per fix. The full commit history of the feature branch is
preserved in the PR itself.
```
# Resulting main history after squash merge:
main:
  feat(worker): add spatial grid partitioning to conjunction scan
  fix(api): serve stale cache when Celestrak returns 429
  feat(ui): add conjunction results panel with severity badges
  perf(scene): cap device pixel ratio at 2 to reduce GPU overdraw
```

**Merge commits are prohibited.** `git merge --no-ff` is never used.
**Rebase merges are prohibited.** They replay individual feature branch
commits onto main, polluting the history with intermediate states.

---

## 5. Git Hooks

Managed via Husky. Installed automatically on `pnpm install` via the
`prepare` script in `package.json`.

### 5.1 pre-commit

Runs on every `git commit`. Executes `lint-staged` which applies the
following to all staged files:
```javascript
// .lintstagedrc.js
module.exports = {
  '*.{ts,tsx}': [
    'eslint --fix --max-warnings 0',
    'prettier --write'
  ],
  '*.{json,md,css}': [
    'prettier --write'
  ]
}
```

If ESLint reports any warnings or errors: commit is aborted.
The engineer must fix the issues before the commit proceeds.

### 5.2 commit-msg

Validates the commit message against the Conventional Commits format
using `commitlint`.
```javascript
// commitlint.config.js
module.exports = {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'scope-enum': [2, 'always', [
      'scene', 'worker', 'api', 'store', 'ui',
      'lib', 'utils', 'types', 'config', 'deps'
    ]],
    'subject-max-length': [2, 'always', 72],
    'body-max-line-length': [2, 'always', 80],
  }
}
```

If the commit message does not match the format: commit is aborted
with a clear error message showing the expected format.

### 5.3 pre-push

Runs `pnpm type-check` before any push to a remote branch. Catches
TypeScript errors that might have been missed during development.
Does not run the full test suite (too slow for a pre-push hook) —
that is CI's job.
```bash
#!/bin/sh
# .husky/pre-push
pnpm type-check
```

---

## 6. Release & Versioning

Kessler follows **Semantic Versioning** (semver): `MAJOR.MINOR.PATCH`

| Increment | When                                                    |
|-----------|---------------------------------------------------------|
| `PATCH`   | Bug fixes, performance improvements, documentation      |
| `MINOR`   | New features that are backward compatible               |
| `MAJOR`   | Breaking changes to the API contract or data model      |

In practice for v1.0: PATCH releases ship bug fixes. MINOR releases
ship new features from the v1.1 roadmap. There are no consumers of
the API beyond the bundled frontend, so MAJOR bumps are unlikely until
a public API is offered.

### 6.1 Release Process
```bash
# 1. Ensure main is up to date and CI is green
git checkout main
git pull origin main

# 2. Bump version in package.json
pnpm version patch   # or minor, or major
# This creates a version commit and a git tag automatically

# 3. Push the version commit and tag
git push origin main --follow-tags

# 4. Vercel detects the push and deploys automatically
# Tag appears in Vercel deployment history for rollback reference

# 5. Create a GitHub Release from the tag
# Release notes: generated from conventional commit log
```

### 6.2 Hotfix Process

For critical production bugs that cannot wait for the next normal release:
```bash
# 1. Cut hotfix branch directly from main
git checkout main
git checkout -b fix/critical-bug-description

# 2. Make the minimal fix — no unrelated changes
# 3. PR with expedited review (1 approval, CI must pass)
# 4. Squash merge to main
# 5. Tag immediately as patch release
# 6. Verify deployment in production within 10 minutes of merge
```

---

## 7. Repository Settings (GitHub)

Configure these settings in the GitHub repository settings panel.
Document them here so they can be reproduced on fork or repo transfer.

### Branch Protection Rules for `main`
```
✅ Require a pull request before merging
✅ Require approvals: 1
✅ Dismiss stale pull request approvals when new commits are pushed
✅ Require status checks to pass before merging
   Required checks:
     - type-check
     - lint
     - test:unit
     - test:integration
     - coverage
     - build
✅ Require branches to be up to date before merging
✅ Require linear history (enforces squash merge)
✅ Do not allow bypassing the above settings (applies to admins too)
❌ Allow force pushes: OFF
❌ Allow deletions: OFF
```

### Branch Protection Rules for `staging`
```
✅ Require a pull request before merging
✅ Require status checks to pass:
   - type-check
   - lint
   - test:unit
✅ Allow force pushes: OFF (staging history must be stable for diff)
```

### General Repository Settings
```
Default branch: main
Merge button: Squash merging only
  (disable "Create a merge commit" and "Rebase and merge")
Automatically delete head branches: ON
  (branch is deleted after PR merge — keeps branch list clean)
```

---

## 8. Dependency Update Policy

### 8.1 Automated Updates (Dependabot)
```yaml
# .github/dependabot.yml
version: 2
updates:
  - package-ecosystem: npm
    directory: /
    schedule:
      interval: weekly
      day: monday
      time: "09:00"
    open-pull-requests-limit: 5
    groups:
      patch-updates:
        update-types:
          - patch
      minor-updates:
        update-types:
          - minor
    ignore:
      - dependency-name: "three"
        update-types: ["version-update:semver-major"]
      - dependency-name: "next"
        update-types: ["version-update:semver-major"]
```

Patch updates are grouped into a single weekly PR and auto-merged if
CI passes. Minor updates are individual PRs requiring 1 approval.
Major updates (e.g. Three.js r170, Next.js 15) require a dedicated
migration branch with thorough testing.

### 8.2 Manual Update Requirements

Before merging any dependency update that touches
`three`, `satellite.js`, or `next`:

1. Run the full test suite including E2E across all three browsers
2. Run a manual smoke test of the 3D scene (load, rotate, select object,
   run conjunction scan) — these libraries have no automated visual tests
3. Check the library's changelog for breaking changes in the
   `scene/` or `workers/` integration points
4. Update the version in the Architecture document (Document 6) if
   the version constraint changes

---

## 9. What Never Goes in Git

The `.gitignore` enforces these — document them here for clarity.
```
# Environment variables — NEVER committed
.env
.env.local
.env.production
.env.staging

# Build artifacts
.next/
out/
dist/

# Dependencies
node_modules/

# Editor config (use .editorconfig for shared settings instead)
.vscode/settings.json  # personal settings only — .vscode/extensions.json is OK
.idea/

# OS artifacts
.DS_Store
Thumbs.db

# Test artifacts
coverage/
playwright-report/
test-results/

# Vercel
.vercel/
```

**Secrets management rule:** If a value cannot be made public on GitHub
without security implications, it must be an environment variable managed
in Vercel's dashboard and documented in `.env.local.example` with a
placeholder value and a description of what the real value should be.
```bash
# .env.local.example
# Copy this file to .env.local and fill in real values
# NEVER commit .env.local

# Required: Upstash Redis connection (create a free database at upstash.com)
UPSTASH_REDIS_REST_URL=https://your-database.upstash.io
UPSTASH_REDIS_REST_TOKEN=your-token-here

# Required: Shared secret for the TLE refresh cron job
# Generate with: openssl rand -hex 32
CRON_SECRET=your-secret-here

# Optional: Sentry DSN for error tracking
NEXT_PUBLIC_SENTRY_DSN=https://your-dsn@sentry.io/project-id

# Optional: Injected at build time, shown in the status bar
NEXT_PUBLIC_APP_VERSION=1.0.0
```

---

*End of Git & Workflow Standards*
