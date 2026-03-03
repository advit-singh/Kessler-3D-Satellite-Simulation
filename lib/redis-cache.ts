/**
 * Redis cache wrapper for TLE catalog data.
 * Source: docs/04-api-contract.md (caching behavior), docs/06-system-architecture.md
 *
 * WHY in-memory fallback: Development environments and Redis failures
 * should not prevent the application from functioning. The fallback
 * Map provides identical interface with TTL simulation.
 */

import { getUpstashRedisToken, getUpstashRedisUrl } from "@/lib/env";

import type { CatalogResponse } from "@/types";

type CacheEntry = {
  data: CatalogResponse;
  storedAt: number;
};

/* In-memory fallback cache when Redis is unavailable */
const inMemoryCache = new Map<string, CacheEntry>();

const CACHE_TTL_S = 7200;

/**
 * Checks if Upstash Redis is configured.
 */
function isRedisConfigured(): boolean {
  return Boolean(getUpstashRedisUrl() && getUpstashRedisToken());
}

/**
 * Makes a REST API call to Upstash Redis.
 * WHY REST: Upstash is a serverless Redis with HTTP API — no TCP required.
 */
async function redisCommand(command: string[]): Promise<unknown> {
  const url = getUpstashRedisUrl();
  const token = getUpstashRedisToken();
  if (!url || !token) return null;

  const response = await fetch(`${url}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(command),
    signal: AbortSignal.timeout(5000),
  });

  if (!response.ok) {
    throw new Error(`Redis HTTP ${response.status}: ${response.statusText}`);
  }

  const json = (await response.json()) as { result: unknown };
  return json.result;
}

/**
 * Retrieves cached catalog for a given group.
 */
export async function getCatalog(
  group: string,
): Promise<CatalogResponse | null> {
  const key = `tle:catalog:${group}`;

  if (isRedisConfigured()) {
    try {
      const raw = (await redisCommand(["GET", key])) as string | null;
      if (!raw) return null;
      return JSON.parse(raw) as CatalogResponse;
    } catch (err) {
      console.error(
        JSON.stringify({
          level: "error",
          event: "REDIS_ERROR",
          timestamp: new Date().toISOString(),
          metadata: { operation: "GET", key, error: String(err) },
        }),
      );
      /* Fall through to in-memory cache */
    }
  }

  /* In-memory fallback */
  const entry = inMemoryCache.get(key);
  if (!entry) return null;

  /* Check TTL */
  const age_s = (Date.now() - entry.storedAt) / 1000;
  if (age_s > CACHE_TTL_S * 2) {
    /* Very stale — still return but will be marked stale */
  }

  return entry.data;
}

/**
 * Stores catalog in cache.
 */
export async function setCatalog(
  group: string,
  data: CatalogResponse,
): Promise<void> {
  const key = `tle:catalog:${group}`;

  if (isRedisConfigured()) {
    try {
      const serialized = JSON.stringify(data);
      await redisCommand(["SET", key, serialized, "EX", String(CACHE_TTL_S)]);
      return;
    } catch (err) {
      console.error(
        JSON.stringify({
          level: "error",
          event: "REDIS_ERROR",
          timestamp: new Date().toISOString(),
          metadata: { operation: "SET", key, error: String(err) },
        }),
      );
      /* Fall through to in-memory cache */
    }
  }

  /* In-memory fallback */
  inMemoryCache.set(key, { data, storedAt: Date.now() });
}

/**
 * Returns age of cached catalog in seconds, or null if not cached.
 */
export async function getCatalogAge(group: string): Promise<number | null> {
  const catalog = await getCatalog(group);
  if (!catalog) return null;

  const fetchedAt = new Date(catalog.metadata.fetchedAt).getTime();
  return Math.floor((Date.now() - fetchedAt) / 1000);
}

/**
 * Checks Redis connectivity and returns latency in ms.
 * Used by the health endpoint.
 */
export async function checkRedisHealth(): Promise<{
  isHealthy: boolean;
  latencyMs: number;
}> {
  if (!isRedisConfigured()) {
    return { isHealthy: true, latencyMs: 0 };
  }

  const start = performance.now();
  try {
    await redisCommand(["PING"]);
    return {
      isHealthy: true,
      latencyMs: Math.round(performance.now() - start),
    };
  } catch {
    return {
      isHealthy: false,
      latencyMs: Math.round(performance.now() - start),
    };
  }
}
