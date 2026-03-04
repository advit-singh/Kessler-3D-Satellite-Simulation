/**
 * Main Page — composes SceneCanvas with all HUD/panel overlays.
 * Source: docs/06-system-architecture.md (app/page.tsx)
 *
 * WHY 'use client': The page orchestrates Three.js scene initialization,
 * catalog fetching, and interactive overlays — all of which require
 * browser APIs. Server Components cannot use useEffect or state.
 */

'use client'

import { useEffect, useRef, useCallback } from 'react'

import { ErrorBoundary } from '@/components/ErrorBoundary'
import { FilterPanel } from '@/components/controls/FilterPanel'
import { LayerPanel } from '@/components/controls/LayerPanel'
import { TimelineBar } from '@/components/controls/TimelineBar'
import { KeyboardHints } from '@/components/hud/KeyboardHints'
import { ObjectCountBadge } from '@/components/hud/ObjectCountBadge'
import { StatusBar } from '@/components/hud/StatusBar'
import { LoadingScreen } from '@/components/loading/LoadingScreen'
import { ConjunctionPanel } from '@/components/panels/ConjunctionPanel'
import { InfoPanel } from '@/components/panels/InfoPanel'
import { fetchCatalogFromCelestrak } from '@/lib/fetch-celestrak-client'
import { SceneCanvas } from '@/scene/SceneCanvas'
import { useCatalogStore } from '@/store/catalog'

import type { CatalogResponse } from '@/types'

/* basePath prefix for static assets (e.g. demo-catalog.json) */
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? ''
const CATALOG_API_ENDPOINT = `${BASE_PATH}/api/tle/catalog`
const DEMO_CATALOG_ENDPOINT = `${BASE_PATH}/data/demo-catalog.json`
const API_FETCH_TIMEOUT_MS = 10_000

/**
 * Attempts to fetch from the local API route (available in server deployments).
 * Returns null if the API is unreachable (e.g. GitHub Pages static hosting).
 */
async function tryApiFetch(): Promise<CatalogResponse | null> {
  try {
    const response = await fetch(CATALOG_API_ENDPOINT, {
      signal: AbortSignal.timeout(API_FETCH_TIMEOUT_MS),
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) return null
    return (await response.json()) as CatalogResponse
  } catch {
    return null
  }
}

/**
 * Loads demo catalog as a last-resort fallback.
 */
async function loadDemoFallback(): Promise<CatalogResponse> {
  const demoRes = await fetch(DEMO_CATALOG_ENDPOINT)
  if (!demoRes.ok) {
    throw new Error(`Demo catalog fetch failed: ${demoRes.status}`)
  }
  const objects = (await demoRes.json()) as CatalogResponse['objects']
  const now = new Date().toISOString()
  return {
    metadata: {
      fetchedAt: now,
      servedAt: now,
      objectCount: objects.length,
      source: 'DEMO',
      ageSeconds: 0,
      stale: false,
      demo: true,
    },
    objects,
  }
}

export default function HomePage(): React.JSX.Element {
  const hasFetchedRef = useRef(false)
  const loadCatalog = useCatalogStore(s => s.loadCatalog)
  const setLoading = useCatalogStore(s => s.setLoading)

  const initCatalog = useCallback(async () => {
    if (hasFetchedRef.current) return
    hasFetchedRef.current = true

    setLoading(true)

    /**
     * Data resolution chain (mirrors server-side API route logic):
     *   1. Local API route (/api/tle/catalog) — available on server deployments
     *   2. Direct CelesTrak fetch (client-side) — real data on static hosting
     *   3. Bundled demo catalog — guaranteed offline fallback
     */
    try {
      /* Step 1: Try local API (fast path for server deployments) */
      const apiResult = await tryApiFetch()
      if (apiResult && apiResult.objects.length > 0) {
        loadCatalog(apiResult)
        return
      }

      /* Step 2: Fetch real data directly from CelesTrak */
      // eslint-disable-next-line no-console
      console.info(
        JSON.stringify({
          level: 'info',
          event: 'CELESTRAK_DIRECT_FETCH',
          timestamp: new Date().toISOString(),
          metadata: {
            reason: 'API route unavailable, fetching from CelesTrak directly',
          },
        })
      )
      const celestrakResult = await fetchCatalogFromCelestrak()
      loadCatalog(celestrakResult)
    } catch (err: unknown) {
      console.error(
        JSON.stringify({
          level: 'warn',
          event: 'CELESTRAK_DIRECT_FETCH_FAILED',
          timestamp: new Date().toISOString(),
          metadata: {
            error: err instanceof Error ? err.message : String(err),
            fallback: 'demo-catalog.json',
          },
        })
      )

      /* Step 3: Demo fallback — last resort */
      try {
        const demoResult = await loadDemoFallback()
        loadCatalog(demoResult)
      } catch (demErr: unknown) {
        console.error(
          JSON.stringify({
            level: 'error',
            event: 'ALL_CATALOG_SOURCES_FAILED',
            timestamp: new Date().toISOString(),
            metadata: {
              error: demErr instanceof Error ? demErr.message : String(demErr),
            },
          })
        )
        setLoading(false)
      }
    }
  }, [loadCatalog, setLoading])

  useEffect(() => {
    void initCatalog()
  }, [initCatalog])

  return (
    <ErrorBoundary>
      {/* Three.js canvas — z-index 0, full viewport */}
      <SceneCanvas />

      {/* Loading overlay — z-index 9999, fades when scene renders */}
      <LoadingScreen />

      {/* HUD elements */}
      <StatusBar />
      <ObjectCountBadge />
      <KeyboardHints />

      {/* Controls */}
      <TimelineBar />
      <LayerPanel />
      <FilterPanel />

      {/* Panels */}
      <InfoPanel />
      <ConjunctionPanel />
    </ErrorBoundary>
  )
}
