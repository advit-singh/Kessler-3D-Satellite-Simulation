/**
 * useSimulationClock — provides formatted simulation time and speed for HUD.
 * Source: docs/06-system-architecture.md (hooks layer)
 *
 * WHY a hook: StatusBar and TimelineBar both need formatted epoch and speed
 * labels. This hook subscribes once to the simulation store and derives
 * display-ready strings so components stay thin.
 */

'use client'

import { useSimulationStore } from '@/store/simulation'
import { formatEpoch, formatSpeedMultiplier } from '@/utils/format'

/**
 * Returns formatted simulation clock values for HUD display.
 */
export function useSimulationClock(): {
  epochLabel: string
  speedLabel: string
  epochMs: number
  speed: number
  isLive: boolean
  isPlaying: boolean
} {
  const epochMs = useSimulationStore((s) => s.epochMs)
  const speed = useSimulationStore((s) => s.speed)
  const isLive = useSimulationStore((s) => s.isLive)
  const isPlaying = useSimulationStore((s) => s.isPlaying)

  const epochLabel = formatEpoch(epochMs)
  const speedLabel = formatSpeedMultiplier(speed)

  return { epochLabel, speedLabel, epochMs, speed, isLive, isPlaying }
}
