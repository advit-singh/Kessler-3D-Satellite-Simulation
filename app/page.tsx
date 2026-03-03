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

import { SceneCanvas } from '@/scene/SceneCanvas'
import { LoadingScreen } from '@/components/loading/LoadingScreen'
import { StatusBar } from '@/components/hud/StatusBar'
import { ObjectCountBadge } from '@/components/hud/ObjectCountBadge'
import { KeyboardHints } from '@/components/hud/KeyboardHints'
import { TimelineBar } from '@/components/controls/TimelineBar'
import { LayerPanel } from '@/components/controls/LayerPanel'
import { FilterPanel } from '@/components/controls/FilterPanel'
import { InfoPanel } from '@/components/panels/InfoPanel'
import { ConjunctionPanel } from '@/components/panels/ConjunctionPanel'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { useCatalogStore } from '@/store/catalog'

import type { CatalogResponse } from '@/types'

const CATALOG_ENDPOINT = '/api/tle/catalog'
const FETCH_TIMEOUT_MS = 8000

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
  const loadCatalog = useCatalogStore((s) => s.loadCatalog)
  const setLoading = useCatalogStore((s) => s.setLoading)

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
          level: 'error',
          event: 'CATALOG_FETCH_FAILED',
          timestamp: new Date().toISOString(),
          metadata: { error: err instanceof Error ? err.message : String(err) },
        })
      )
      setLoading(false)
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
