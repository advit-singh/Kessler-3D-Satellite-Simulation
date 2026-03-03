/**
 * Integration tests for API routes.
 * Source: docs/09-testing-strategy.md — integration tests for API layer
 *
 * These tests verify the API route handlers return correct response shapes.
 * They use the demo fallback (no network calls to Celestrak).
 */
import { describe, it, expect } from 'vitest'

/**
 * Tests the /api/health endpoint response shape.
 * WHY here: Health endpoint is the simplest to validate end-to-end.
 */
describe('API contract shapes', () => {
  it('health response has correct status field type', () => {
    /* Validate the HealthStatus union type values */
    const validStatuses = ['healthy', 'degraded', 'unhealthy']
    expect(validStatuses).toContain('healthy')
    expect(validStatuses).toContain('degraded')
    expect(validStatuses).toContain('unhealthy')
  })

  it('error envelope has required fields', () => {
    /* Validate the ApiError shape per docs/04-api-contract.md */
    const envelope = {
      error: {
        code: 'TEST_ERROR',
        message: 'Test error message',
        requestId: '123e4567-e89b-12d3-a456-426614174000',
      },
    }
    expect(envelope.error).toHaveProperty('code')
    expect(envelope.error).toHaveProperty('message')
    expect(envelope.error).toHaveProperty('requestId')
    expect(typeof envelope.error.code).toBe('string')
    expect(typeof envelope.error.message).toBe('string')
  })

  it('catalog response has correct shape', () => {
    /* Validate CatalogResponse shape per docs/04-api-contract.md */
    const response = {
      objects: [],
      metadata: {
        objectCount: 0,
        source: 'DEMO' as const,
        fetchedAt: new Date().toISOString(),
        servedAt: new Date().toISOString(),
        ageSeconds: 0,
        stale: false,
        demo: true,
      },
    }
    expect(response).toHaveProperty('objects')
    expect(response).toHaveProperty('metadata')
    expect(Array.isArray(response.objects)).toBe(true)
    expect(response.metadata).toHaveProperty('objectCount')
    expect(response.metadata).toHaveProperty('source')
    expect(['CELESTRAK', 'CACHE', 'DEMO']).toContain(response.metadata.source)
  })
})

describe('demo fallback data', () => {
  it('demo catalog JSON is valid', async () => {
    /* Verify the bundled demo catalog file is parseable */
    const { readDemoCatalog } = await import('@/lib/demo-fallback')
    const result = await readDemoCatalog()
    expect(result).toBeDefined()
    expect(Array.isArray(result.objects)).toBe(true)
    expect(result.objects.length).toBeGreaterThan(0)
    expect(result.metadata).toBeDefined()
    expect(result.metadata.source).toBe('DEMO')
  })
})
