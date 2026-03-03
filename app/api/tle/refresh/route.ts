/**
 * GET /api/tle/refresh
 * Source: docs/04-api-contract.md — GET /api/tle/refresh
 *
 * Internal cron endpoint that forces a fresh TLE fetch from Celestrak.
 * Protected by Bearer token (CRON_SECRET).
 */

import { randomUUID } from "crypto";

import { NextResponse } from "next/server";

import { getCronSecret } from "@/lib/env";
import { fetchTLEGroup } from "@/lib/fetch-celestrak";
import { setCatalog } from "@/lib/redis-cache";
import { parseTLECatalog } from "@/lib/tle-parser";

import type { ApiError, RefreshResponse } from "@/types";
import type { NextRequest } from "next/server";

const GROUPS = ["all", "active", "debris", "stations"] as const;

function errorResponse(
  code: string,
  message: string,
  status: number,
  isRetryable: boolean,
  requestId: string,
): NextResponse<ApiError> {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        retryable: isRetryable,
        timestamp: new Date().toISOString(),
      },
    },
    {
      status,
      headers: {
        "X-Request-Id": requestId,
        "Content-Type": "application/json",
      },
    },
  );
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const requestId = randomUUID();
  const startMs = performance.now();

  try {
    /* Validate Authorization header */
    const authHeader = request.headers.get("Authorization");
    const cronSecret = getCronSecret();

    if (!cronSecret) {
      return errorResponse(
        "UNAUTHORIZED",
        "CRON_SECRET is not configured.",
        401,
        false,
        requestId,
      );
    }

    if (!authHeader || authHeader !== `Bearer ${cronSecret}`) {
      return errorResponse(
        "UNAUTHORIZED",
        "Missing or invalid Authorization token.",
        401,
        false,
        requestId,
      );
    }

    /* Fetch all groups in parallel */
    const warnings: string[] = [];
    const groups: Record<string, { objectCount: number; ageSeconds: number }> =
      {};
    let totalObjectCount = 0;
    const now = new Date().toISOString();

    const results = await Promise.allSettled(
      GROUPS.map(async (group) => {
        const rawTle = await fetchTLEGroup(group);
        const { objects, errors } = parseTLECatalog(rawTle);

        if (errors.length > 0) {
          console.warn(
            JSON.stringify({
              level: "warn",
              event: "TLE_PARSE_WARNINGS",
              timestamp: now,
              metadata: { group, errorCount: errors.length },
            }),
          );
        }

        const catalogResponse = {
          metadata: {
            fetchedAt: now,
            servedAt: now,
            objectCount: objects.length,
            source: "CELESTRAK" as const,
            ageSeconds: 0,
            stale: false,
            demo: false,
          },
          objects,
        };

        await setCatalog(group, catalogResponse);
        return { group, objectCount: objects.length };
      }),
    );

    /* Process results */
    for (const result of results) {
      if (result.status === "fulfilled") {
        groups[result.value.group] = {
          objectCount: result.value.objectCount,
          ageSeconds: 0,
        };
        totalObjectCount += result.value.objectCount;
      } else {
        /* Extract group name from error if possible */
        const errMsg = String(result.reason);
        warnings.push(
          `Group fetch failed: ${errMsg} — previous cache retained`,
        );
        console.error(
          JSON.stringify({
            level: "error",
            event: "REFRESH_GROUP_FAILED",
            timestamp: now,
            metadata: { error: errMsg },
          }),
        );
      }
    }

    /* If all groups failed, return 503 */
    if (Object.keys(groups).length === 0) {
      return errorResponse(
        "UPSTREAM_UNREACHABLE",
        "Failed to fetch TLE data from all groups.",
        503,
        true,
        requestId,
      );
    }

    const durationMs = Math.round(performance.now() - startMs);
    const response: RefreshResponse = {
      refreshed: true,
      objectCount: totalObjectCount,
      durationMs,
      fetchedAt: now,
      groups,
      ...(warnings.length > 0 ? { warnings } : {}),
    };

    return NextResponse.json(response, {
      headers: {
        "X-Request-Id": requestId,
        "X-Data-Source": "CELESTRAK",
        "Content-Type": "application/json",
      },
    });
  } catch (err) {
    console.error(
      JSON.stringify({
        level: "error",
        event: "REFRESH_ROUTE_ERROR",
        timestamp: new Date().toISOString(),
        metadata: { error: String(err) },
      }),
    );
    return errorResponse(
      "INTERNAL_ERROR",
      "An unexpected error occurred during refresh.",
      500,
      true,
      requestId,
    );
  }
}
