/**
 * Fetches raw TLE text from Celestrak upstream.
 * Source: docs/04-api-contract.md (Internal Utilities — lib/fetch-celestrak.ts)
 *
 * WHY User-Agent: Celestrak requests that automated consumers
 * identify themselves in HTTP headers. Failing to do so may
 * result in request throttling.
 */

import { CelestrakFetchError } from '@/lib/errors'
import { fetchTextWithRetry } from '@/utils/fetch-retry'

/**
 * Celestrak GP data endpoint (General Perturbations — 3LE format).
 * API returns text/plain TLE records in 3-line format.
 */
const CELESTRAK_BASE_URL = 'https://celestrak.org/NORAD/elements/gp.php'

/** Maps application group names to Celestrak query values. */
const GROUP_MAP: Record<string, string> = {
  all: 'active,debris,rocket-body',
  active: 'active',
  debris: 'debris',
  stations: 'stations',
} as const

const USER_AGENT = 'Kessler/1.0 (orbital-visualization; contact@kessler.app)'

/**
 * Fetches raw TLE text from Celestrak for a given group.
 *
 * @param group - One of: 'all', 'active', 'debris', 'stations'
 * @returns Raw TLE text (3-line format)
 * @throws CelestrakFetchError if all retries are exhausted
 */
export async function fetchTLEGroup(
  group: string
): Promise<string> {
  const celestrakGroup = GROUP_MAP[group]
  if (!celestrakGroup) {
    throw new CelestrakFetchError(
      `Unknown TLE group: ${group}`,
      400,
      0,
      false
    )
  }

  /**
   * WHY multiple fetches for 'all': Celestrak does not have a single
   * endpoint for all tracked objects. We concatenate active, debris,
   * and rocket-body results.
   */
  if (group === 'all') {
    const groups = ['active', 'debris', 'stations']
    const results = await Promise.all(
      groups.map((g) => fetchSingleGroup(g))
    )
    return results.join('\n')
  }

  return fetchSingleGroup(group)
}

/**
 * Fetches a single group from Celestrak with retry and timeout.
 */
async function fetchSingleGroup(group: string): Promise<string> {
  const celestrakGroup = GROUP_MAP[group] ?? group
  const url = `${CELESTRAK_BASE_URL}?GROUP=${encodeURIComponent(celestrakGroup)}&FORMAT=tle`

  try {
    const text = await fetchTextWithRetry(url, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/plain',
      },
    })
    return text
  } catch (err) {
    throw new CelestrakFetchError(
      `Failed to fetch TLE group "${group}" from Celestrak: ${String(err)}`,
      503,
      3,
      true
    )
  }
}
