/**
 * Custom error classes for domain-specific failures.
 * Source: docs/08-coding-standards.md Section 4.2
 *
 * Every error class carries structured context for logging and debugging.
 * These are thrown within lib/ and caught by API route handlers.
 */

export class CelestrakFetchError extends Error {
  public readonly statusCode: number | null;
  public readonly attempt: number;
  public readonly isRetryable: boolean;

  constructor(
    message: string,
    statusCode: number | null = null,
    attempt: number = 1,
    isRetryable: boolean = true,
  ) {
    super(message);
    this.name = "CelestrakFetchError";
    this.statusCode = statusCode;
    this.attempt = attempt;
    this.isRetryable = isRetryable;
  }
}

export class TLEParseError extends Error {
  public readonly lineNumber: number;
  public readonly rawLine: string;

  constructor(lineNumber: number, rawLine: string, message: string) {
    super(message);
    this.name = "TLEParseError";
    this.lineNumber = lineNumber;
    this.rawLine = rawLine;
  }
}

export class PropagationError extends Error {
  public readonly noradId: number;
  public readonly epochMs: number;

  constructor(noradId: number, epochMs: number, message: string) {
    super(message);
    this.name = "PropagationError";
    this.noradId = noradId;
    this.epochMs = epochMs;
  }
}
