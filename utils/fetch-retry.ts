/**
 * Fetch with exponential backoff retry logic.
 * Source: docs/04-api-contract.md, docs/08-coding-standards.md Section 5
 *
 * WHY: Celestrak and upstream APIs may be transiently unavailable.
 * Retry on network errors and 5xx only; fail immediately on 4xx.
 */

import { CelestrakFetchError } from "@/lib/errors";

const DEFAULT_RETRIES = 3;
const BASE_DELAY_MS = 2000;
const FETCH_TIMEOUT_MS = 8000;

/**
 * Fetches a URL with exponential backoff retry.
 * Retries on network errors and 5xx responses.
 * Throws immediately on 4xx (client errors are not retryable).
 */
export async function fetchWithRetry<T>(
  url: string,
  options: RequestInit = {},
  retries: number = DEFAULT_RETRIES,
): Promise<T> {
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, {
        ...options,
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });

      /* 4xx errors are not retryable — fail immediately */
      if (response.status >= 400 && response.status < 500) {
        throw new CelestrakFetchError(
          `Client error ${response.status}: ${response.statusText}`,
          response.status,
          attempt,
          false,
        );
      }

      /* 5xx errors are retryable */
      if (response.status >= 500) {
        throw new CelestrakFetchError(
          `Server error ${response.status}: ${response.statusText}`,
          response.status,
          attempt,
          true,
        );
      }

      const data = (await response.json()) as T;
      return data;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));

      /* Do not retry non-retryable errors */
      if (err instanceof CelestrakFetchError && !err.isRetryable) {
        throw err;
      }

      /* If we have retries left, wait with exponential backoff */
      if (attempt < retries) {
        const delay_ms = BASE_DELAY_MS * Math.pow(2, attempt - 1);
        await new Promise((resolve) => setTimeout(resolve, delay_ms));
      }
    }
  }

  throw new CelestrakFetchError(
    `All ${retries} retry attempts failed: ${lastError?.message ?? "Unknown error"}`,
    null,
    retries,
    true,
  );
}

/**
 * Fetches raw text with retry (for TLE catalog which is plain text).
 */
export async function fetchTextWithRetry(
  url: string,
  options: RequestInit = {},
  retries: number = DEFAULT_RETRIES,
): Promise<string> {
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, {
        ...options,
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });

      if (response.status >= 400 && response.status < 500) {
        throw new CelestrakFetchError(
          `Client error ${response.status}: ${response.statusText}`,
          response.status,
          attempt,
          false,
        );
      }

      if (response.status >= 500) {
        throw new CelestrakFetchError(
          `Server error ${response.status}: ${response.statusText}`,
          response.status,
          attempt,
          true,
        );
      }

      return await response.text();
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));

      if (err instanceof CelestrakFetchError && !err.isRetryable) {
        throw err;
      }

      if (attempt < retries) {
        const delay_ms = BASE_DELAY_MS * Math.pow(2, attempt - 1);
        await new Promise((resolve) => setTimeout(resolve, delay_ms));
      }
    }
  }

  throw new CelestrakFetchError(
    `All ${retries} retry attempts failed: ${lastError?.message ?? "Unknown error"}`,
    null,
    retries,
    true,
  );
}
