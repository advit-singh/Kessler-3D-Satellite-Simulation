/**
 * Worker Singleton Factory
 * Source: docs/06-system-architecture.md
 *
 * WHY singletons: Workers are expensive to create (parse + compile).
 * They are created once at app initialization and reused for the
 * entire session lifetime. This module provides lazy initialization.
 */

import type {
  PropagationWorkerRequest,
  PropagationWorkerResponse,
  ConjunctionWorkerRequest,
  ConjunctionWorkerResponse,
} from "@/types";

let propagationWorker: Worker | null = null;
let conjunctionWorker: Worker | null = null;

/**
 * Returns the singleton PropagationWorker, creating it on first call.
 * Workers are only available in browser environments.
 */
export function getPropagationWorker(): Worker | null {
  if (typeof window === "undefined") return null;

  if (!propagationWorker) {
    try {
      propagationWorker = new Worker(
        new URL("./propagation.worker.ts", import.meta.url),
      );
      propagationWorker.onerror = (event) => {
        console.error(
          JSON.stringify({
            level: "error",
            event: "PROPAGATION_WORKER_ERROR",
            timestamp: new Date().toISOString(),
            metadata: { message: event.message },
          }),
        );
      };
    } catch (err) {
      console.error(
        JSON.stringify({
          level: "error",
          event: "PROPAGATION_WORKER_INIT_FAILED",
          timestamp: new Date().toISOString(),
          metadata: { error: String(err) },
        }),
      );
      return null;
    }
  }

  return propagationWorker;
}

/**
 * Returns the singleton ConjunctionWorker, creating it on first call.
 */
export function getConjunctionWorker(): Worker | null {
  if (typeof window === "undefined") return null;

  if (!conjunctionWorker) {
    try {
      conjunctionWorker = new Worker(
        new URL("./conjunction.worker.ts", import.meta.url),
      );
      conjunctionWorker.onerror = (event) => {
        console.error(
          JSON.stringify({
            level: "error",
            event: "CONJUNCTION_WORKER_ERROR",
            timestamp: new Date().toISOString(),
            metadata: { message: event.message },
          }),
        );
      };
    } catch (err) {
      console.error(
        JSON.stringify({
          level: "error",
          event: "CONJUNCTION_WORKER_INIT_FAILED",
          timestamp: new Date().toISOString(),
          metadata: { error: String(err) },
        }),
      );
      return null;
    }
  }

  return conjunctionWorker;
}

/**
 * Sends a propagation batch request and returns a Promise for the response.
 * WHY Promise wrapper: The render loop needs to await propagation results
 * in a clean async pattern, not manage raw onmessage callbacks.
 */
export function requestPropagation(
  request: PropagationWorkerRequest,
): Promise<PropagationWorkerResponse> {
  return new Promise((resolve, reject) => {
    const worker = getPropagationWorker();
    if (!worker) {
      reject(new Error("Propagation worker not available"));
      return;
    }

    const handleMessage = (event: MessageEvent<PropagationWorkerResponse>) => {
      worker.removeEventListener("message", handleMessage);
      resolve(event.data);
    };

    const handleError = (event: ErrorEvent) => {
      worker.removeEventListener("error", handleError);
      reject(new Error(event.message));
    };

    worker.addEventListener("message", handleMessage);
    worker.addEventListener("error", handleError);
    worker.postMessage(request);
  });
}

/**
 * Sends a conjunction scan request. Progress updates are handled via
 * a callback, and the final result is returned as a Promise.
 */
export function requestConjunctionScan(
  request: ConjunctionWorkerRequest,
  onProgress?: (progress: number) => void,
): Promise<ConjunctionWorkerResponse> {
  return new Promise((resolve, reject) => {
    const worker = getConjunctionWorker();
    if (!worker) {
      reject(new Error("Conjunction worker not available"));
      return;
    }

    const handleMessage = (event: MessageEvent<ConjunctionWorkerResponse>) => {
      const data = event.data;

      if (data.type === "PROGRESS") {
        onProgress?.(data.progress);
        return;
      }

      /* Terminal messages: SCAN_COMPLETE or ERROR */
      worker.removeEventListener("message", handleMessage);
      worker.removeEventListener("error", handleError);
      resolve(data);
    };

    const handleError = (event: ErrorEvent) => {
      worker.removeEventListener("message", handleMessage);
      worker.removeEventListener("error", handleError);
      reject(new Error(event.message));
    };

    worker.addEventListener("message", handleMessage);
    worker.addEventListener("error", handleError);
    worker.postMessage(request);
  });
}

/**
 * Terminates and replaces the conjunction worker (for scan cancellation).
 */
export function resetConjunctionWorker(): void {
  if (conjunctionWorker) {
    conjunctionWorker.terminate();
    conjunctionWorker = null;
  }
}
