/**
 * Simulation Clock and Zustand Store
 * Source: docs/05-data-model.md (E-7 SimulationState)
 *
 * WHY a separate class: The SimulationClock is ticked every rAF frame.
 * Zustand subscription overhead per frame is negligible, but having an
 * imperative tick() method that the render loop calls directly avoids
 * any scheduling ambiguity.
 */

import { create } from "zustand";

import { DEFAULT_SPEED_INDEX, SPEED_STEPS } from "@/types";

import type { SimulationState } from "@/types";

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const LIVE_THRESHOLD_MS = 30_000;

/**
 * Derives whether the simulation is "live" — within 30s of real time at 1×.
 */
function deriveIsLive(epochMs: number, speed: number): boolean {
  const delta = Math.abs(epochMs - Date.now());
  return delta < LIVE_THRESHOLD_MS && speed === 1;
}

type SimulationActions = {
  /** Called every rAF frame by SceneManager. */
  tick: (deltaMs: number) => void;

  /** Sets the speed multiplier by index into SPEED_STEPS. */
  setSpeedIndex: (index: number) => void;

  /** Increments speed index by one step. */
  speedUp: () => void;

  /** Decrements speed index by one step. */
  speedDown: () => void;

  /** Jumps simulation epoch to a specific time. */
  setEpoch: (epochMs: number) => void;

  /** Jumps to live wall-clock time at 1× speed. */
  jumpToLive: () => void;

  /** Toggles play/pause. */
  togglePlayback: () => void;

  /** Sets playing state explicitly. */
  setPlaying: (isPlaying: boolean) => void;
};

export type SimulationStore = SimulationState & SimulationActions;

function createInitialState(): SimulationState {
  const now = Date.now();
  const speedIndex = DEFAULT_SPEED_INDEX;
  const speed = SPEED_STEPS[speedIndex] ?? 1;
  return {
    epochMs: now,
    speedIndex,
    speed,
    isPlaying: true,
    isLive: true,
    minEpochMs: now - SEVEN_DAYS_MS,
    maxEpochMs: now + SEVEN_DAYS_MS,
  };
}

export const useSimulationStore = create<SimulationStore>((set) => ({
  ...createInitialState(),

  tick: (deltaMs: number) => {
    set((state) => {
      if (!state.isPlaying) return state;

      const advanceMs = deltaMs * state.speed;
      const nextEpoch = Math.max(
        state.minEpochMs,
        Math.min(state.maxEpochMs, state.epochMs + advanceMs),
      );

      return {
        epochMs: nextEpoch,
        isLive: deriveIsLive(nextEpoch, state.speed),
      };
    });
  },

  setSpeedIndex: (index: number) => {
    const clampedIndex = Math.max(0, Math.min(SPEED_STEPS.length - 1, index));
    const newSpeed = SPEED_STEPS[clampedIndex] ?? 1;
    set((state) => ({
      speedIndex: clampedIndex,
      speed: newSpeed,
      isLive: deriveIsLive(state.epochMs, newSpeed),
    }));
  },

  speedUp: () => {
    set((state) => {
      const nextIndex = Math.min(SPEED_STEPS.length - 1, state.speedIndex + 1);
      const newSpeed = SPEED_STEPS[nextIndex] ?? 1;
      return {
        speedIndex: nextIndex,
        speed: newSpeed,
        isLive: deriveIsLive(state.epochMs, newSpeed),
      };
    });
  },

  speedDown: () => {
    set((state) => {
      const nextIndex = Math.max(0, state.speedIndex - 1);
      const newSpeed = SPEED_STEPS[nextIndex] ?? 1;
      return {
        speedIndex: nextIndex,
        speed: newSpeed,
        isLive: deriveIsLive(state.epochMs, newSpeed),
      };
    });
  },

  setEpoch: (epochMs: number) => {
    set((state) => {
      const clamped = Math.max(
        state.minEpochMs,
        Math.min(state.maxEpochMs, epochMs),
      );
      return {
        epochMs: clamped,
        isLive: deriveIsLive(clamped, state.speed),
      };
    });
  },

  jumpToLive: () => {
    const now = Date.now();
    const liveSpeed = SPEED_STEPS[DEFAULT_SPEED_INDEX] ?? 1;
    set({
      epochMs: now,
      speedIndex: DEFAULT_SPEED_INDEX,
      speed: liveSpeed,
      isPlaying: true,
      isLive: true,
    });
  },

  togglePlayback: () => {
    set((state) => ({ isPlaying: !state.isPlaying }));
  },

  setPlaying: (isPlaying: boolean) => {
    set({ isPlaying });
  },
}));
