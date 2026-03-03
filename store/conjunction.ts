/**
 * Conjunction Analysis Store
 * Source: docs/05-data-model.md (E-5 ConjunctionEvent)
 *
 * Manages the state of conjunction scanning — from triggering a scan,
 * tracking progress, to storing and displaying results.
 */

import { create } from "zustand";

import type { ConjunctionEvent, ConjunctionSeverity } from "@/types";

type ScanStatus = "idle" | "scanning" | "complete" | "error";

type ConjunctionStoreState = {
  /** All detected conjunction events, sorted by score descending. */
  events: ConjunctionEvent[];
  /** Epoch at which the last scan was initiated. */
  scanEpochMs: number;
  /** Duration of the last completed scan in ms. */
  scanDurationMs: number;
  /** Number of objects included in the scan. */
  objectsScanned: number;
  /** Current scan status. */
  status: ScanStatus;
  /** Scan progress percentage (0–100). */
  progress: number;
  /** Error message if scan failed. */
  errorMessage: string | null;
};

type ConjunctionActions = {
  /** Begins a new scan — sets state to 'scanning'. */
  startScan: (objectCount: number, epochMs: number) => void;
  /** Updates the progress percentage during scanning. */
  updateProgress: (progress: number) => void;
  /** Completes the scan with results. */
  completeScan: (events: ConjunctionEvent[], durationMs: number) => void;
  /** Marks the scan as failed. */
  failScan: (message: string) => void;
  /** Clears all scan results and resets to idle. */
  clearScan: () => void;
};

export type ConjunctionStore = ConjunctionStoreState & ConjunctionActions;

/**
 * Counts events by severity for the summary display.
 */
export function countBySeverity(
  events: ConjunctionEvent[],
): Record<ConjunctionSeverity, number> {
  const counts: Record<ConjunctionSeverity, number> = {
    CRITICAL: 0,
    HIGH: 0,
    MODERATE: 0,
    LOW: 0,
  };

  for (const event of events) {
    counts[event.severity]++;
  }

  return counts;
}

export const useConjunctionStore = create<ConjunctionStore>((set) => ({
  events: [],
  scanEpochMs: 0,
  scanDurationMs: 0,
  objectsScanned: 0,
  status: "idle",
  progress: 0,
  errorMessage: null,

  startScan: (objectCount: number, epochMs: number) => {
    set({
      events: [],
      scanEpochMs: epochMs,
      scanDurationMs: 0,
      objectsScanned: objectCount,
      status: "scanning",
      progress: 0,
      errorMessage: null,
    });
  },

  updateProgress: (progress: number) => {
    set({ progress: Math.min(100, Math.max(0, progress)) });
  },

  completeScan: (events: ConjunctionEvent[], durationMs: number) => {
    /* Events should arrive pre-sorted from the worker, but enforce it */
    const sorted = [...events].sort((a, b) => b.score - a.score);

    set({
      events: sorted,
      scanDurationMs: durationMs,
      status: "complete",
      progress: 100,
    });
  },

  failScan: (message: string) => {
    set({
      status: "error",
      progress: 0,
      errorMessage: message,
    });
  },

  clearScan: () => {
    set({
      events: [],
      scanEpochMs: 0,
      scanDurationMs: 0,
      objectsScanned: 0,
      status: "idle",
      progress: 0,
      errorMessage: null,
    });
  },
}));
