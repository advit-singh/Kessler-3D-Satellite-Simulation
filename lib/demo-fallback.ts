/**
 * Demo catalog fallback loader.
 * Source: docs/04-api-contract.md — Caching Behavior (step 5)
 *
 * WHY static JSON: When Celestrak is unreachable and Redis is empty,
 * the app must still function with a bundled dataset. This 1000-object
 * snapshot ensures the visualization renders something meaningful.
 */

import { readFile } from "fs/promises";
import { join } from "path";

import type { CatalogResponse } from "@/types";

const DEMO_PATH = join(process.cwd(), "public", "data", "demo-catalog.json");

/**
 * Reads the bundled demo catalog from disk.
 * Returns a CatalogResponse with source: DEMO and demo: true.
 */
export async function readDemoCatalog(): Promise<CatalogResponse> {
  const raw = await readFile(DEMO_PATH, "utf-8");
  const objects = JSON.parse(raw) as CatalogResponse["objects"];

  const now = new Date().toISOString();
  return {
    metadata: {
      fetchedAt: now,
      servedAt: now,
      objectCount: objects.length,
      source: "DEMO",
      ageSeconds: 0,
      stale: false,
      demo: true,
    },
    objects,
  };
}
