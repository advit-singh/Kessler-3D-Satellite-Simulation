/**
 * Unit tests for utils/format.ts
 * Source: docs/09-testing-strategy.md — unit tests for all utils/
 */
import { describe, it, expect } from 'vitest'

import {
  formatEpoch,
  formatAltitude,
  formatVelocity,
  formatDuration,
  formatDistance,
  formatDegrees,
  formatEccentricity,
  formatPeriod,
  formatCoordinate,
  formatObjectCount,
  formatSpeedMultiplier,
} from '@/utils/format'

describe('formatEpoch', () => {
  it('formats a known UTC timestamp correctly', () => {
    // 2024-01-15 12:30:45 UTC
    const epochMs = Date.UTC(2024, 0, 15, 12, 30, 45)
    expect(formatEpoch(epochMs)).toBe('2024-01-15 12:30:45 UTC')
  })

  it('zero-pads single-digit months and days', () => {
    const epochMs = Date.UTC(2024, 0, 1, 0, 0, 0)
    expect(formatEpoch(epochMs)).toBe('2024-01-01 00:00:00 UTC')
  })

  it('handles epoch 0 (Unix epoch)', () => {
    expect(formatEpoch(0)).toBe('1970-01-01 00:00:00 UTC')
  })
})

describe('formatAltitude', () => {
  it('formats altitude with one decimal place', () => {
    expect(formatAltitude(408.312)).toBe('408.3 km')
  })

  it('formats zero altitude', () => {
    expect(formatAltitude(0)).toBe('0.0 km')
  })

  it('formats GEO altitude', () => {
    expect(formatAltitude(35786)).toBe('35786.0 km')
  })
})

describe('formatVelocity', () => {
  it('formats velocity with two decimal places', () => {
    expect(formatVelocity(7.66)).toBe('7.66 km/s')
  })

  it('formats low velocity', () => {
    expect(formatVelocity(0.01)).toBe('0.01 km/s')
  })
})

describe('formatDuration', () => {
  it('formats hours and minutes', () => {
    expect(formatDuration(3600 + 22 * 60)).toBe('+1h 22m')
  })

  it('formats minutes and seconds when under 1 hour', () => {
    expect(formatDuration(125)).toBe('+2m 05s')
  })

  it('formats negative durations', () => {
    expect(formatDuration(-7200)).toBe('-2h 00m')
  })

  it('formats zero', () => {
    expect(formatDuration(0)).toBe('+0m 00s')
  })
})

describe('formatDistance', () => {
  it('formats distances >= 1 km in km', () => {
    expect(formatDistance(5.23)).toBe('5.23 km')
  })

  it('formats distances < 1 km in meters', () => {
    expect(formatDistance(0.5)).toBe('500 m')
  })

  it('formats very small distances', () => {
    expect(formatDistance(0.05)).toBe('50 m')
  })
})

describe('formatDegrees', () => {
  it('formats with 4 decimal places', () => {
    expect(formatDegrees(51.6416)).toBe('51.6416°')
  })
})

describe('formatEccentricity', () => {
  it('formats with 7 decimal places', () => {
    expect(formatEccentricity(0.0001234)).toBe('0.0001234')
  })
})

describe('formatPeriod', () => {
  it('formats orbital period in minutes', () => {
    expect(formatPeriod(92.68)).toBe('92.7 min')
  })
})

describe('formatCoordinate', () => {
  it('formats positive latitude as N', () => {
    expect(formatCoordinate(51.5, true)).toBe('51.50° N')
  })

  it('formats negative latitude as S', () => {
    expect(formatCoordinate(-33.87, true)).toBe('33.87° S')
  })

  it('formats positive longitude as E', () => {
    expect(formatCoordinate(2.35, false)).toBe('2.35° E')
  })

  it('formats negative longitude as W', () => {
    expect(formatCoordinate(-73.94, false)).toBe('73.94° W')
  })
})

describe('formatObjectCount', () => {
  it('formats with thousands separator', () => {
    expect(formatObjectCount(14573)).toBe('14,573')
  })

  it('formats numbers under 1000 without separator', () => {
    expect(formatObjectCount(999)).toBe('999')
  })
})

describe('formatSpeedMultiplier', () => {
  it('formats positive speed', () => {
    expect(formatSpeedMultiplier(100)).toBe('100×')
  })

  it('formats paused state', () => {
    expect(formatSpeedMultiplier(0)).toBe('PAUSED')
  })

  it('formats 1× speed', () => {
    expect(formatSpeedMultiplier(1)).toBe('1×')
  })
})
