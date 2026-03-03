/**
 * Unit tests for store/simulation.ts
 * Source: docs/09-testing-strategy.md — unit tests for all store/
 */
import { describe, it, expect, beforeEach } from 'vitest'

import { useSimulationStore } from '@/store/simulation'
import { SPEED_STEPS, DEFAULT_SPEED_INDEX } from '@/types'

describe('SimulationStore', () => {
  beforeEach(() => {
    /* Reset Zustand store to initial state before each test */
    const { jumpToLive } = useSimulationStore.getState()
    jumpToLive()
  })

  it('initializes with default speed (1×)', () => {
    const state = useSimulationStore.getState()
    const expectedSpeed = SPEED_STEPS[DEFAULT_SPEED_INDEX]
    expect(expectedSpeed).toBeDefined()
    expect(state.speed).toBe(expectedSpeed)
  })

  it('initializes as playing', () => {
    const state = useSimulationStore.getState()
    expect(state.isPlaying).toBe(true)
  })

  it('tick advances epoch when playing', () => {
    const before = useSimulationStore.getState().epochMs
    useSimulationStore.getState().tick(1000)
    const after = useSimulationStore.getState().epochMs
    /* At 1× speed, 1000ms delta should advance by ~1000ms */
    expect(after - before).toBeGreaterThan(0)
  })

  it('tick does not advance epoch when paused', () => {
    const { togglePlayback } = useSimulationStore.getState()
    togglePlayback() /* pause */
    const before = useSimulationStore.getState().epochMs
    useSimulationStore.getState().tick(1000)
    const after = useSimulationStore.getState().epochMs
    expect(after).toBe(before)
  })

  it('speedUp increases speed index', () => {
    const before = useSimulationStore.getState().speed
    useSimulationStore.getState().speedUp()
    const after = useSimulationStore.getState().speed
    expect(after).toBeGreaterThan(before)
  })

  it('speedDown decreases speed index', () => {
    /* First speed up, then speed down */
    useSimulationStore.getState().speedUp()
    const before = useSimulationStore.getState().speed
    useSimulationStore.getState().speedDown()
    const after = useSimulationStore.getState().speed
    expect(after).toBeLessThan(before)
  })

  it('setEpoch sets epoch within valid range', () => {
    /* setEpoch clamps to minEpochMs..maxEpochMs (±7 days from now) */
    const now = Date.now()
    const target = now + 3600_000 /* 1 hour ahead — within range */
    useSimulationStore.getState().setEpoch(target)
    /* Should be very close to target (within ±7 day clamp) */
    const stored = useSimulationStore.getState().epochMs
    expect(Math.abs(stored - target)).toBeLessThan(1000)
  })

  it('jumpToLive resets to wall clock', () => {
    useSimulationStore.getState().setEpoch(Date.UTC(2020, 0, 1))
    useSimulationStore.getState().jumpToLive()
    const state = useSimulationStore.getState()
    expect(Math.abs(state.epochMs - Date.now())).toBeLessThan(5000)
  })

  it('togglePlayback flips isPlaying', () => {
    expect(useSimulationStore.getState().isPlaying).toBe(true)
    useSimulationStore.getState().togglePlayback()
    expect(useSimulationStore.getState().isPlaying).toBe(false)
    useSimulationStore.getState().togglePlayback()
    expect(useSimulationStore.getState().isPlaying).toBe(true)
  })
})
