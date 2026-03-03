/**
 * useSelectedObject — provides the currently selected satellite record
 * with live-updated propagated state.
 * Source: docs/06-system-architecture.md (hooks layer)
 *
 * WHY imperative reads: Propagated positions are updated 60× per second
 * in module-level arrays (not Zustand state). We use a polling interval
 * to read the latest position data imperatively, avoiding 60fps React
 * re-renders across the entire component tree.
 */

'use client'

import { useEffect, useState, useCallback } from 'react'

import { useCatalogStore } from '@/store/catalog'
import { getRecordByNoradId } from '@/store/catalog'

import type { SatelliteRecord, PropagatedState, OrbitalElements } from '@/types'

const POSITION_POLL_INTERVAL_MS = 100

type SelectedObjectData = {
  record: SatelliteRecord | null
  propagatedState: PropagatedState | null
  elements: OrbitalElements | null
  isSelected: boolean
}

/**
 * Returns the currently selected SatelliteRecord with live propagation data.
 * Updates position data at 10fps via polling (not per-frame).
 */
export function useSelectedObject(): SelectedObjectData {
  const selectedNoradId = useCatalogStore(s => s.selectedNoradId)
  const [propagatedState, setPropagatedState] =
    useState<PropagatedState | null>(null)
  const [elements, setElements] = useState<OrbitalElements | null>(null)
  const [record, setRecord] = useState<SatelliteRecord | null>(null)

  const readLiveData = useCallback(() => {
    if (selectedNoradId === null) {
      setPropagatedState(null)
      setElements(null)
      setRecord(null)
      return
    }

    const rec = getRecordByNoradId(selectedNoradId)
    if (!rec) {
      setPropagatedState(null)
      setElements(null)
      setRecord(null)
      return
    }

    setRecord(rec)
    setPropagatedState(rec.propagatedState)
    setElements(rec.elements)
  }, [selectedNoradId])

  useEffect(() => {
    /* Initial read */
    readLiveData()

    if (selectedNoradId === null) return

    /* Poll at 10fps for position updates */
    const timer = setInterval(readLiveData, POSITION_POLL_INTERVAL_MS)
    return () => clearInterval(timer)
  }, [selectedNoradId, readLiveData])

  return {
    record,
    propagatedState,
    elements,
    isSelected: selectedNoradId !== null,
  }
}
