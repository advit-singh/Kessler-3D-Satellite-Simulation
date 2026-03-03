/**
 * GET /api/tle/catalog
 * Source: docs/04-api-contract.md — GET /api/tle/catalog
 *
 * Returns the full TLE catalog. Resolution chain:
 *   1. Redis cache (source: CACHE)
 *   2. Celestrak upstream fetch (source: CELESTRAK)
 *   3. Bundled demo dataset (source: DEMO)
 */

import { randomUUID } from "crypto";
import { NextResponse } from "next/server";

import { fetchTLEGroup } from "@/lib/fetch-celestrak";
import { getCatalog, getCatalogAge, setCatalog } from "@/lib/redis-cache";
import { parseTLECatalog } from "@/lib/tle-parser";
import { readDemoCatalog } from "@/lib/demo-fallback";

import type { NextRequest } from "next/server";
import type { ApiError, CatalogResponse, DataSource } from "@/types";

const VALID_GROUPS = new Set(["all", "active", "debris", "stations"]);
const MAX_CACHE_AGE_S = 7200;

/**
 * Creates consistent error response per docs/04 error envelope.
 */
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

  try {
    const { searchParams } = request.nextUrl;
    const group = searchParams.get("group") ?? "all";
    const format = searchParams.get("format") ?? "json";

    /* Validate group parameter */
    if (!VALID_GROUPS.has(group)) {
      return errorResponse(
        "INVALID_PARAMETER",
        `Invalid value for 'group'. Must be one of: all, active, debris, stations.`,
        400,
        false,
        requestId,
      );
    }

    /* Only JSON format in v1.0 */
    if (format !== "json") {
      return errorResponse(
        "INVALID_PARAMETER",
        `Invalid value for 'format'. Only 'json' is supported in v1.0.`,
        400,
        false,
        requestId,
      );
    }

    /* ETag support: check If-None-Match */
    const ifNoneMatch = request.headers.get("If-None-Match");

    /* Step 1: Try cached catalog */
    let source: DataSource = "CACHE";
    let catalogResponse = await getCatalog(group);
    const cacheAge_s = await getCatalogAge(group);

    /* Step 2: If cache miss or expired, fetch from Celestrak */
    if (
      !catalogResponse ||
      (cacheAge_s !== null && cacheAge_s > MAX_CACHE_AGE_S)
    ) {
      try {
        const rawTle = await fetchTLEGroup(group);
        const { objects, errors } = parseTLECatalog(rawTle);

        if (errors.length > 0) {
          console.warn(
            JSON.stringify({
              level: "warn",
              event: "TLE_PARSE_WARNINGS",
              timestamp: new Date().toISOString(),
              metadata: { group, errorCount: errors.length },
            }),
          );
        }

        const now = new Date().toISOString();
        catalogResponse = {
          metadata: {
            fetchedAt: now,
            servedAt: now,
            objectCount: objects.length,
            source: "CELESTRAK",
            ageSeconds: 0,
            stale: false,
            demo: false,
          },
          objects,
        };
        source = "CELESTRAK";

        /* Store in cache */
        await setCatalog(group, catalogResponse);
      } catch (fetchErr) {
        console.error(
          JSON.stringify({
            level: "error",
            event: "CELESTRAK_FETCH_FAILED",
            timestamp: new Date().toISOString(),
            metadata: { group, error: String(fetchErr) },
          }),
        );

        /* Step 3: If stale cache exists, return it */
        if (catalogResponse) {
          source = "CACHE";
          catalogResponse = {
            ...catalogResponse,
            metadata: {
              ...catalogResponse.metadata,
              stale: true,
              servedAt: new Date().toISOString(),
              ageSeconds: cacheAge_s ?? 0,
            },
          };
        }
      }
    }

    /* Step 4: If still no data, use demo fallback */
    if (!catalogResponse) {
      try {
        catalogResponse = await readDemoCatalog();
        source = "DEMO";
      } catch (demoErr) {
        console.error(
          JSON.stringify({
            level: "error",
            event: "DEMO_FALLBACK_FAILED",
            timestamp: new Date().toISOString(),
            metadata: { error: String(demoErr) },
          }),
        );
        return errorResponse(
          "DATA_UNAVAILABLE",
          "Unable to fetch TLE data from upstream source.",
          503,
          true,
          requestId,
        );
      }
    }

    /* Update served-at timestamp and source */
    catalogResponse = {
      ...catalogResponse,
      metadata: {
        ...catalogResponse.metadata,
        servedAt: new Date().toISOString(),
        source,
        ageSeconds: cacheAge_s ?? catalogResponse.metadata.ageSeconds,
      },
    };

    /* ETag: use age as a simple cache validator */
    const etag = `"${catalogResponse.metadata.ageSeconds}"`;
    if (ifNoneMatch === etag) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          "X-Request-Id": requestId,
          ETag: etag,
        },
      });
    }

    return NextResponse.json(catalogResponse, {
      headers: {
        "X-Request-Id": requestId,
        "X-Data-Source": source,
        "X-Cache-Age": String(catalogResponse.metadata.ageSeconds),
        ETag: etag,
        "Content-Type": "application/json",
      },
    });
  } catch (err) {
    console.error(
      JSON.stringify({
        level: "error",
        event: "CATALOG_ROUTE_ERROR",
        timestamp: new Date().toISOString(),
        metadata: { error: String(err) },
      }),
    );
    return errorResponse(
      "INTERNAL_ERROR",
      "An unexpected error occurred.",
      500,
      true,
      requestId,
    );
  }
}
