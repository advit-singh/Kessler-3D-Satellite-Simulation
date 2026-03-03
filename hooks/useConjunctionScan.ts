/**
 * useConjunctionScan — provides scan control for conjunction analysis.
 * Source: docs/06-system-architecture.md (hooks layer)
 *
 * WHY a hook: The conjunction scan involves coordinating the Web Worker,
 * the Zustand store, and the catalog data. This hook encapsulates that
 * orchestration so components just call triggerScan() and clearScan().
 */

'use client'

import { useCallback } from 'react'

import { getCatalog } from '@/store/catalog'
import { useConjunctionStore } from '@/store/conjunction'
import { useSimulationStore } from '@/store/simulation'
import { requestConjunctionScan, resetConjunctionWorker } from '@/workers'

import type { ConjunctionWorkerRequest } from '@/types'

const SCAN_DURATION_HOURS = 72

/**
 * Exposes conjunction scan control functions.
 */
export function useConjunctionScan(): {
  triggerScan: () => void
  clearScan: () => void
  cancelScan: () => void
} {
  const startScan = useConjunctionStore((s) => s.startScan)
  const updateProgress = useConjunctionStore((s) => s.updateProgress)
  const completeScan = useConjunctionStore((s) => s.completeScan)
  const failScan = useConjunctionStore((s) => s.failScan)
  const clearScan = useConjunctionStore((s) => s.clearScan)

  const triggerScan = useCallback(() => {
    const catalog = getCatalog()
    const visibleObjects = catalog.filter((r) => r.isVisible && !r.isDecayed)
    const epochMs = useSimulationStore.getState().epochMs

    if (visibleObjects.length === 0) {
      failScan('No visible objects to scan')
      return
    }

    /* Mark store as scanning */
    startScan(visibleObjects.length, epochMs)

    /* Build worker request */
    const tles = visibleObjects.map((r) => ({
      tle1: r.tle1,
      tle2: r.tle2,
      noradId: r.noradId,
      name: r.name,
      objectType: r.type,
      country: r.country,
      operationalStatus: r.operationalStatus,
      cosparId: r.cosparId,
    }))

    const request: ConjunctionWorkerRequest = {
      type: 'START_SCAN',
      tles,
      startEpochMs: epochMs,
      durationHours: SCAN_DURATION_HOURS,
    }

    const scanStart = performance.now()

    requestConjunctionScan(request, (progress) => {
      updateProgress(progress)
    })
      .then((response) => {
        if (response.type === 'SCAN_COMPLETE') {
          const durationMs = performance.now() - scanStart
          completeScan(response.events, durationMs)
        } else if (response.type === 'ERROR') {
          failScan(response.message)
        }
      })
      .catch((err: unknown) => {
        failScan(err instanceof Error ? err.message : 'Unknown scan error')
      })
  }, [startScan, updateProgress, completeScan, failScan])

  const cancelScan = useCallback(() => {
    resetConjunctionWorker()
    clearScan()
  }, [clearScan])

  return { triggerScan, clearScan, cancelScan }
}
