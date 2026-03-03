/**
 * GET /api/health
 * Source: docs/04-api-contract.md — GET /api/health
 *
 * Health check endpoint. Always returns 200 — the `status` field
 * in the response body communicates actual health state.
 */

import { randomUUID } from "crypto";

import { NextResponse } from "next/server";

import { getAppVersion } from "@/lib/env";
import { checkRedisHealth, getCatalog, getCatalogAge } from "@/lib/redis-cache";

import type { HealthResponse, HealthStatus } from "@/types";

export async function GET(): Promise<NextResponse> {
  const requestId = randomUUID();

  try {
    /* Check Redis health */
    const redisHealth = await checkRedisHealth();
    const redisStatus: HealthStatus = redisHealth.isHealthy
      ? "healthy"
      : "degraded";

    /* Check TLE catalog */
    let catalogStatus: HealthStatus = "unhealthy";
    let catalogObjectCount = 0;
    let catalogAge_s = 0;

    const catalog = await getCatalog("all");
    const age_s = await getCatalogAge("all");

    if (catalog) {
      catalogObjectCount = catalog.metadata.objectCount;
      catalogAge_s = age_s ?? 0;

      if (catalog.metadata.demo) {
        catalogStatus = "degraded";
      } else if (age_s !== null && age_s > 7200) {
        catalogStatus = "degraded";
      } else {
        catalogStatus = "healthy";
      }
    }

    /* Determine overall status */
    let overallStatus: HealthStatus = "healthy";
    if (redisStatus === "degraded" || catalogStatus === "degraded") {
      overallStatus = "degraded";
    }
    if (catalogStatus === "unhealthy") {
      overallStatus = "unhealthy";
    }

    const response: HealthResponse = {
      status: overallStatus,
      version: getAppVersion(),
      timestamp: new Date().toISOString(),
      checks: {
        redis: {
          status: redisStatus,
          latencyMs: redisHealth.latencyMs,
        },
        tleCatalog: {
          status: catalogStatus,
          objectCount: catalogObjectCount,
          ageSeconds: catalogAge_s,
        },
      },
    };

    return NextResponse.json(response, {
      headers: {
        "X-Request-Id": requestId,
        "Content-Type": "application/json",
      },
    });
  } catch (err) {
    console.error(
      JSON.stringify({
        level: "error",
        event: "HEALTH_CHECK_ERROR",
        timestamp: new Date().toISOString(),
        metadata: { error: String(err) },
      }),
    );

    /* Health endpoint always returns 200 per spec */
    const fallback: HealthResponse = {
      status: "unhealthy",
      version: getAppVersion(),
      timestamp: new Date().toISOString(),
      checks: {
        redis: { status: "unhealthy", latencyMs: 0 },
        tleCatalog: { status: "unhealthy", objectCount: 0, ageSeconds: 0 },
      },
    };

    return NextResponse.json(fallback, {
      headers: {
        "X-Request-Id": requestId,
        "Content-Type": "application/json",
      },
    });
  }
}
