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
import { SceneCanvas } from '@/scene/SceneCanvas'
import { useCatalogStore } from '@/store/catalog'

import type { CatalogResponse } from '@/types'

// The basePath prefix is inlined at build time by Next.js (NEXT_PUBLIC_* vars).
// In dev it is empty; on GitHub Pages it is /Kessler---3D-Satellite-Simulation.
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? ''
const CATALOG_ENDPOINT = `${BASE_PATH}/api/tle/catalog`
const DEMO_CATALOG_ENDPOINT = `${BASE_PATH}/data/demo-catalog.json`
const FETCH_TIMEOUT_MS = 30_000

/**
 * Fetches the TLE catalog from the API with timeout and error handling.
 */
async function fetchCatalog(): Promise<CatalogResponse> {
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)

  try {
    const response = await fetch(CATALOG_ENDPOINT, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    })

    if (!response.ok) {
      throw new Error(`Catalog fetch failed: ${response.status}`)
    }

    const data = (await response.json()) as CatalogResponse
    return data
  } finally {
    clearTimeout(timeoutId)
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

    try {
      const catalogResponse = await fetchCatalog()
      loadCatalog(catalogResponse)
    } catch (err: unknown) {
      console.error(
        JSON.stringify({
          level: 'warn',
          event: 'CATALOG_API_UNAVAILABLE',
          timestamp: new Date().toISOString(),
          metadata: {
            error: err instanceof Error ? err.message : String(err),
            fallback: 'demo-catalog.json',
          },
        })
      )

      /* API is unreachable (e.g. GitHub Pages static hosting).
         Fall back to the bundled demo catalog so the scene still renders. */
      try {
        const demoRes = await fetch(DEMO_CATALOG_ENDPOINT)
        if (!demoRes.ok) throw new Error(`Demo catalog fetch: ${demoRes.status}`)
        const objects = (await demoRes.json()) as CatalogResponse['objects']
        const now = new Date().toISOString()
        loadCatalog({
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
        })
      } catch (demErr: unknown) {
        console.error(
          JSON.stringify({
            level: 'error',
            event: 'CATALOG_FETCH_FAILED',
            timestamp: new Date().toISOString(),
            metadata: { error: demErr instanceof Error ? demErr.message : String(demErr) },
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
