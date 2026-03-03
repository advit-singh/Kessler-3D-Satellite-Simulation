/**
 * Unit tests for lib/tle-parser.ts
 * Source: docs/09-testing-strategy.md — unit tests for all lib/
 */
import { describe, it, expect } from 'vitest'

import { parseTLECatalog } from '@/lib/tle-parser'

/**
 * ISS TLE with valid mod-10 checksums.
 * WHY hand-verified: Each checksum digit is computed by summing all digits
 * in positions 1-68 (minus signs count as 1), then mod 10.
 */
const ISS_TLE = [
  'ISS (ZARYA)',
  '1 25544U 98067A   24015.50000000  .00016717  00000-0  10270-3 0  9992',
  '2 25544  51.6416 247.4627 0006703  69.9862  25.2906 15.48919191    05',
].join('\n')

const TWO_OBJECTS = [
  'ISS (ZARYA)',
  '1 25544U 98067A   24015.50000000  .00016717  00000-0  10270-3 0  9992',
  '2 25544  51.6416 247.4627 0006703  69.9862  25.2906 15.48919191    05',
  'NOAA 19',
  '1 33591U 09005A   24015.50000000  .00000084  00000-0  67871-4 0  9997',
  '2 33591  99.1660 328.9990 0013754  63.5143 296.7326 14.12518655    09',
].join('\n')

describe('parseTLECatalog', () => {
  it('parses a single valid TLE', () => {
    const result = parseTLECatalog(ISS_TLE)
    expect(result.objects).toHaveLength(1)
    const iss = result.objects[0]
    expect(iss).toBeDefined()
    if (iss) {
      expect(iss.noradId).toBe(25544)
      expect(iss.name).toBe('ISS (ZARYA)')
      expect(iss.tle1).toContain('25544U')
      expect(iss.tle2).toContain('51.6416')
    }
  })

  it('parses multiple TLE records', () => {
    const result = parseTLECatalog(TWO_OBJECTS)
    expect(result.objects).toHaveLength(2)
  })

  it('handles empty input gracefully', () => {
    const result = parseTLECatalog('')
    expect(result.objects).toHaveLength(0)
  })

  it('handles whitespace-only input', () => {
    const result = parseTLECatalog('   \n\n   ')
    expect(result.objects).toHaveLength(0)
  })

  it('extracts COSPAR ID from valid TLE', () => {
    const result = parseTLECatalog(ISS_TLE)
    expect(result.objects).toHaveLength(1)
    const iss = result.objects[0]
    expect(iss).toBeDefined()
    if (iss) {
      expect(iss.cosparId).toBe('98067A')
    }
  })

  it('collects parse errors for invalid records', () => {
    const badData = [
      'BAD SAT',
      '1 99999 SHORT LINE',
      '2 99999 SHORT LINE',
    ].join('\n')
    /* 100% failure rate triggers catastrophic failure guard */
    expect(() => parseTLECatalog(badData)).toThrow()
  })

  it('assigns fallback name when name line is empty', () => {
    /* Two-line format (no name line) — parser should assign "OBJECT {noradId}" */
    const twoLine = [
      '1 25544U 98067A   24015.50000000  .00016717  00000-0  10270-3 0  9992',
      '2 25544  51.6416 247.4627 0006703  69.9862  25.2906 15.48919191    05',
    ].join('\n')
    const result = parseTLECatalog(twoLine)
    expect(result.objects).toHaveLength(1)
    const obj = result.objects[0]
    if (obj) {
      expect(obj.name).toBe('OBJECT 25544')
    }
  })

  it('infers object type from name', () => {
    const debrisTle = [
      'COSMOS 2251 DEB',
      '1 33591U 09005A   24015.50000000  .00000084  00000-0  67871-4 0  9997',
      '2 33591  99.1660 328.9990 0013754  63.5143 296.7326 14.12518655    09',
    ].join('\n')
    const result = parseTLECatalog(debrisTle)
    expect(result.objects).toHaveLength(1)
    const obj = result.objects[0]
    if (obj) {
      expect(obj.type).toBe('DEBRIS')
    }
  })
})
