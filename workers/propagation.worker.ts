/**
 * Propagation Web Worker
 * Source: docs/03-feature-inventory.md (F-02 SGP4 Orbital Propagation Engine)
 *
 * WHY a worker: SGP4 propagation for 15k objects takes ~100ms.
 * Running this on the main thread would block rAF and drop to < 10fps.
 * This worker is created once and reused for the session lifetime.
 *
 * PROTOCOL:
 *   Main → Worker: PROPAGATE_BATCH { tles[], epochMs }
 *   Worker → Main: POSITIONS { Float32Array (Transferable), epochMs }
 *   Worker → Main: ERROR { message }
 */

import * as satellite from 'satellite.js'

import type {
  PropagationWorkerRequest,
  PropagationWorkerResponse,
} from '@/types'

import type { SatRec } from 'satellite.js'

/** Earth radius in km — conversion factor to scene units. */
const EARTH_RADIUS_KM = 6371

/**
 * WHY satrec cache: twoline2satrec() is expensive (~0.1ms per call).
 * For 10k objects, that's 1s per propagation cycle wasted on parsing
 * TLE strings that haven't changed. Cache by "tle1+tle2" hash.
 */
const satrecCache = new Map<string, SatRec>()

function getCachedSatrec(tle1: string, tle2: string): SatRec {
  const key = tle1 + tle2
  const cached = satrecCache.get(key)
  if (cached) return cached

  const satrec = satellite.twoline2satrec(tle1, tle2)
  satrecCache.set(key, satrec)
  return satrec
}

/**
 * Handles incoming propagation batch requests.
 */
function handlePropagateBatch(
  request: PropagationWorkerRequest
): Extract<PropagationWorkerResponse, { type: 'POSITIONS' }> {
  const { tles, epochMs } = request
  const date = new Date(epochMs)
  const count = tles.length

  /**
   * Pack positions into a flat Float32Array: [x0,y0,z0, x1,y1,z1, ...]
   * Each xyz triplet is in scene units (1 unit = EARTH_RADIUS_KM).
   */
  const positions = new Float32Array(count * 3)

  for (let i = 0; i < count; i++) {
    const tle = tles[i]
    if (!tle) {
      /* Mark as invalid */
      positions[i * 3] = NaN
      positions[i * 3 + 1] = NaN
      positions[i * 3 + 2] = NaN
      continue
    }

    try {
      const satrec = getCachedSatrec(tle.tle1, tle.tle2)
      const result = satellite.propagate(satrec, date)

      /* satellite.js returns false on propagation failure */
      if (typeof result.position === 'boolean' || !result.position) {
        /* Decayed or failed — mark as NaN */
        positions[i * 3] = NaN
        positions[i * 3 + 1] = NaN
        positions[i * 3 + 2] = NaN
        continue
      }

      const eciPos = result.position as { x: number; y: number; z: number }

      /* Detect NaN/Infinity in ECI output */
      if (
        !Number.isFinite(eciPos.x) ||
        !Number.isFinite(eciPos.y) ||
        !Number.isFinite(eciPos.z)
      ) {
        positions[i * 3] = NaN
        positions[i * 3 + 1] = NaN
        positions[i * 3 + 2] = NaN
        continue
      }

      /* Convert ECI km → scene units */
      positions[i * 3] = eciPos.x / EARTH_RADIUS_KM
      positions[i * 3 + 1] = eciPos.y / EARTH_RADIUS_KM
      positions[i * 3 + 2] = eciPos.z / EARTH_RADIUS_KM
    } catch {
      /* Any exception during propagation → mark as decayed */
      positions[i * 3] = NaN
      positions[i * 3 + 1] = NaN
      positions[i * 3 + 2] = NaN
    }
  }

  return {
    type: 'POSITIONS',
    positions,
    epochMs,
  }
}

/* ═══════════════════════════════════════════════════════════════════
   Worker message handler
   ═══════════════════════════════════════════════════════════════════ */

self.onmessage = (event: MessageEvent<PropagationWorkerRequest>) => {
  const request = event.data

  try {
    if (request.type === 'PROPAGATE_BATCH') {
      const response = handlePropagateBatch(request)

      /* Transfer the Float32Array buffer — zero-copy to main thread */
      const transferable = [response.positions.buffer] as Transferable[]
      ;(self as unknown as Worker).postMessage(response, transferable)
    }
  } catch (err) {
    const errorResponse: PropagationWorkerResponse = {
      type: 'ERROR',
      message: `Propagation worker error: ${String(err)}`,
    }
    ;(self as unknown as Worker).postMessage(errorResponse)
  }
}
