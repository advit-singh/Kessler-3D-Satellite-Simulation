/**
 * GET /api/tle/object/[noradId]
 * Source: docs/04-api-contract.md — GET /api/tle/object/:noradId
 *
 * Returns a single TLE object by NORAD ID from the catalog cache.
 * Does NOT trigger upstream fetch — only serves from cache or demo.
 */

import { randomUUID } from "crypto";

import { NextResponse } from "next/server";

import { readDemoCatalog } from "@/lib/demo-fallback";
import { getCatalog } from "@/lib/redis-cache";

import type { ApiError, SingleObjectResponse } from "@/types";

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

export async function GET(
  _request: Request,
  { params }: { params: { noradId: string } },
): Promise<NextResponse> {
  const requestId = randomUUID();

  try {
    /* Validate noradId as positive integer */
    const noradIdRaw = params.noradId;
    const noradId = Number(noradIdRaw);

    if (!Number.isInteger(noradId) || noradId <= 0) {
      return errorResponse(
        "INVALID_PARAMETER",
        `Invalid NORAD ID: "${noradIdRaw}". Must be a positive integer.`,
        400,
        false,
        requestId,
      );
    }

    /* Search cached catalog first */
    const catalog = await getCatalog("all");
    if (catalog) {
      const found = catalog.objects.find((obj) => obj.noradId === noradId);
      if (found) {
        const response: SingleObjectResponse = {
          object: found,
          metadata: {
            fetchedAt: catalog.metadata.fetchedAt,
            source: catalog.metadata.source,
            ageSeconds: catalog.metadata.ageSeconds,
          },
        };
        return NextResponse.json(response, {
          headers: {
            "X-Request-Id": requestId,
            "X-Data-Source": catalog.metadata.source,
            "Content-Type": "application/json",
          },
        });
      }
    }

    /* Search demo catalog as fallback */
    try {
      const demoCatalog = await readDemoCatalog();
      const found = demoCatalog.objects.find((obj) => obj.noradId === noradId);
      if (found) {
        const response: SingleObjectResponse = {
          object: found,
          metadata: {
            fetchedAt: demoCatalog.metadata.fetchedAt,
            source: "DEMO",
            ageSeconds: 0,
          },
        };
        return NextResponse.json(response, {
          headers: {
            "X-Request-Id": requestId,
            "X-Data-Source": "DEMO",
            "Content-Type": "application/json",
          },
        });
      }
    } catch {
      /* Demo catalog not available — object simply not found */
    }

    return errorResponse(
      "OBJECT_NOT_FOUND",
      `No object found with NORAD ID ${noradId}.`,
      404,
      false,
      requestId,
    );
  } catch (err) {
    console.error(
      JSON.stringify({
        level: "error",
        event: "OBJECT_ROUTE_ERROR",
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
