/**
 * Unit tests for lib/errors.ts
 * Source: docs/09-testing-strategy.md — unit tests for all lib/
 */
import { describe, it, expect } from 'vitest'

import {
  CelestrakFetchError,
  TLEParseError,
  PropagationError,
} from '@/lib/errors'

describe('CelestrakFetchError', () => {
  it('sets all properties correctly', () => {
    const err = new CelestrakFetchError('timeout', 503, 2, true)
    expect(err.name).toBe('CelestrakFetchError')
    expect(err.message).toBe('timeout')
    expect(err.statusCode).toBe(503)
    expect(err.attempt).toBe(2)
    expect(err.isRetryable).toBe(true)
    expect(err).toBeInstanceOf(Error)
  })

  it('defaults to retryable with no status code', () => {
    const err = new CelestrakFetchError('network error')
    expect(err.statusCode).toBeNull()
    expect(err.attempt).toBe(1)
    expect(err.isRetryable).toBe(true)
  })

  it('can be non-retryable (4xx)', () => {
    const err = new CelestrakFetchError('not found', 404, 1, false)
    expect(err.isRetryable).toBe(false)
    expect(err.statusCode).toBe(404)
  })
})

describe('TLEParseError', () => {
  it('sets all properties correctly', () => {
    const err = new TLEParseError(42, 'bad line content', 'invalid checksum')
    expect(err.name).toBe('TLEParseError')
    expect(err.message).toBe('invalid checksum')
    expect(err.lineNumber).toBe(42)
    expect(err.rawLine).toBe('bad line content')
    expect(err).toBeInstanceOf(Error)
  })
})

describe('PropagationError', () => {
  it('sets all properties correctly', () => {
    const epochMs = Date.now()
    const err = new PropagationError(25544, epochMs, 'decayed orbit')
    expect(err.name).toBe('PropagationError')
    expect(err.message).toBe('decayed orbit')
    expect(err.noradId).toBe(25544)
    expect(err.epochMs).toBe(epochMs)
    expect(err).toBeInstanceOf(Error)
  })
})
