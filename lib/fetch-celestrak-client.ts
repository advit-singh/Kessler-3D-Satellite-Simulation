/**
 * Client-side CelesTrak TLE fetcher.
 *
 * WHY client-side: On static hosting (GitHub Pages) there is no API server.
 * CelesTrak supports CORS, so the browser can fetch TLE data directly.
 * This module provides the same data as the server-side API route but
 * runs entirely in the browser.
 */

import { parseTLECatalog } from '@/lib/tle-parser'

import type { CatalogResponse, TLEObject } from '@/types'

/**
 * CelesTrak GP (General Perturbations) data API.
 * Returns 3-line TLE text for various satellite groups.
 */
const CELESTRAK_GP_URL = 'https://celestrak.org/NORAD/elements/gp.php'

/** Maximum time to wait for a single group fetch. */
const FETCH_TIMEOUT_MS = 15_000

/** Retry count per group. */
const MAX_RETRIES = 2

/** Exponential backoff base delay. */
const RETRY_BASE_DELAY_MS = 1500

/**
 * Groups to fetch for the full catalog.
 * WHY separate groups: CelesTrak does not expose a single "everything"
 * endpoint. We fetch the major groups and merge them.
 */
const CATALOG_GROUPS = ['active', 'stations'] as const

/**
 * Fetches a single TLE group from CelesTrak with retry logic.
 */
async function fetchGroupWithRetry(group: string): Promise<string> {
  const url = `${CELESTRAK_GP_URL}?GROUP=${encodeURIComponent(group)}&FORMAT=tle`
  let lastError: Error | null = null

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        headers: { Accept: 'text/plain' },
      })

      if (!response.ok) {
        throw new Error(`CelesTrak ${group}: HTTP ${response.status}`)
      }

      const text = await response.text()

      /* Guard: empty response likely means rate-limited or error */
      if (text.trim().length < 50) {
        throw new Error(`CelesTrak ${group}: empty or truncated response`)
      }

      return text
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err))
      if (attempt < MAX_RETRIES - 1) {
        const delay_ms = RETRY_BASE_DELAY_MS * Math.pow(2, attempt)
        await new Promise(resolve => setTimeout(resolve, delay_ms))
      }
    }
  }

  throw lastError ?? new Error(`Failed to fetch CelesTrak group: ${group}`)
}

/**
 * Fetches the full TLE catalog directly from CelesTrak (client-side).
 * Merges multiple groups, deduplicates by NORAD ID, and returns a
 * CatalogResponse compatible with the store's loadCatalog().
 *
 * @returns CatalogResponse with source: CELESTRAK
 * @throws Error if all groups fail
 */
export async function fetchCatalogFromCelestrak(): Promise<CatalogResponse> {
  /* Fetch all groups in parallel */
  const results = await Promise.allSettled(
    CATALOG_GROUPS.map(group => fetchGroupWithRetry(group))
  )

  /* Collect successful results */
  const rawParts: string[] = []
  const failedGroups: string[] = []

  for (let i = 0; i < results.length; i++) {
    const result = results[i]
    const group = CATALOG_GROUPS[i]
    if (result && result.status === 'fulfilled') {
      rawParts.push(result.value)
    } else if (group) {
      failedGroups.push(group)
    }
  }

  if (rawParts.length === 0) {
    throw new Error(
      `All CelesTrak group fetches failed: ${failedGroups.join(', ')}`
    )
  }

  /* Merge and parse */
  const combinedRaw = rawParts.join('\n')
  const { objects, errors } = parseTLECatalog(combinedRaw)

  if (errors.length > 0) {
    console.warn(
      JSON.stringify({
        level: 'warn',
        event: 'CLIENT_TLE_PARSE_WARNINGS',
        timestamp: new Date().toISOString(),
        metadata: { errorCount: errors.length, failedGroups },
      })
    )
  }

  /* Deduplicate by NORAD ID (later entries win) */
  const deduped = new Map<number, TLEObject>()
  for (const obj of objects) {
    deduped.set(obj.noradId, obj)
  }
  const uniqueObjects = Array.from(deduped.values())

  const now = new Date().toISOString()
  return {
    metadata: {
      fetchedAt: now,
      servedAt: now,
      objectCount: uniqueObjects.length,
      source: 'CELESTRAK',
      ageSeconds: 0,
      stale: false,
      demo: false,
    },
    objects: uniqueObjects,
  }
}
