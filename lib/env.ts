/**
 * Centralized environment variable access.
 * Source: docs/11-environment-cicd.md Section 3.1
 *
 * All process.env access is funneled through this module.
 * No other file should reference process.env directly.
 */

/**
 * Retrieves a required environment variable or throws.
 * WHY: Fail loudly at startup rather than silently in production.
 */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Missing required environment variable: ${name}. ` +
        `Check .env.local or Vercel dashboard.`,
    );
  }
  return value;
}

/**
 * Retrieves an optional environment variable with a default fallback.
 */
export function optionalEnv(name: string, fallback: string = ""): string {
  return process.env[name] ?? fallback;
}

/* WHY: Lazy getters avoid throwing at module-load time in environments
   where some variables may not be set (e.g., dev without Redis). */

export function getUpstashRedisUrl(): string | undefined {
  return process.env["UPSTASH_REDIS_REST_URL"];
}

export function getUpstashRedisToken(): string | undefined {
  return process.env["UPSTASH_REDIS_REST_TOKEN"];
}

export function getCronSecret(): string {
  return requireEnv("CRON_SECRET");
}

export function getSentryDsn(): string | undefined {
  return process.env["NEXT_PUBLIC_SENTRY_DSN"];
}

export function getAppVersion(): string {
  return optionalEnv("NEXT_PUBLIC_APP_VERSION", "dev");
}

export function getAppEnv(): string {
  return optionalEnv("NEXT_PUBLIC_APP_ENV", "development");
}

export function isProduction(): boolean {
  return process.env["NODE_ENV"] === "production";
}

export function isDevelopment(): boolean {
  return process.env["NODE_ENV"] === "development";
}
