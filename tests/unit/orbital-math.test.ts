/**
 * Unit tests for utils/orbital-math.ts
 * Source: docs/09-testing-strategy.md — unit tests for all utils/
 */
import { describe, it, expect } from 'vitest'

import {
  EARTH_RADIUS_KM,
  LEO_MAX_ALTITUDE_KM,
  GEO_ALTITUDE_KM,
  classifyOrbitalRegime,
  eciToSceneCoords,
  computeAltitude_km,
  computeSpeed_km_s,
  deriveOrbitalElements,
} from '@/utils/orbital-math'

describe('classifyOrbitalRegime', () => {
  it('classifies LEO correctly (ISS ~408 km)', () => {
    expect(classifyOrbitalRegime(408, 0.0001)).toBe('LEO')
  })

  it('classifies LEO at boundary', () => {
    expect(classifyOrbitalRegime(1999, 0.001)).toBe('LEO')
  })

  it('classifies MEO correctly', () => {
    expect(classifyOrbitalRegime(20200, 0.01)).toBe('MEO')
  })

  it('classifies GEO within ±200 km', () => {
    expect(classifyOrbitalRegime(GEO_ALTITUDE_KM, 0.0001)).toBe('GEO')
    expect(classifyOrbitalRegime(GEO_ALTITUDE_KM - 150, 0.0001)).toBe('GEO')
    expect(classifyOrbitalRegime(GEO_ALTITUDE_KM + 150, 0.0001)).toBe('GEO')
  })

  it('classifies HEO based on eccentricity', () => {
    expect(classifyOrbitalRegime(500, 0.74)).toBe('HEO')
  })

  it('prioritizes HEO over LEO when eccentricity is high', () => {
    expect(classifyOrbitalRegime(300, 0.3)).toBe('HEO')
  })
})

describe('eciToSceneCoords', () => {
  it('converts ECI to scene units (1 = Earth radius)', () => {
    const result = eciToSceneCoords({ x: EARTH_RADIUS_KM, y: 0, z: 0 })
    expect(result.x).toBeCloseTo(1.0, 5)
    expect(result.y).toBeCloseTo(0, 5)
    expect(result.z).toBeCloseTo(0, 5)
  })

  it('scales proportionally', () => {
    const result = eciToSceneCoords({
      x: EARTH_RADIUS_KM * 2,
      y: EARTH_RADIUS_KM * 3,
      z: 0,
    })
    expect(result.x).toBeCloseTo(2.0, 5)
    expect(result.y).toBeCloseTo(3.0, 5)
  })
})

describe('computeAltitude_km', () => {
  it('computes altitude above surface', () => {
    const alt = computeAltitude_km({ x: EARTH_RADIUS_KM + 408, y: 0, z: 0 })
    expect(alt).toBeCloseTo(408, 0)
  })

  it('computes altitude for GEO position', () => {
    const geoRadius = EARTH_RADIUS_KM + GEO_ALTITUDE_KM
    const alt = computeAltitude_km({ x: geoRadius, y: 0, z: 0 })
    expect(alt).toBeCloseTo(GEO_ALTITUDE_KM, 0)
  })
})

describe('computeSpeed_km_s', () => {
  it('computes magnitude of velocity vector', () => {
    const speed = computeSpeed_km_s({ x: 3, y: 4, z: 0 })
    expect(speed).toBeCloseTo(5.0, 5)
  })

  it('handles 3D velocity', () => {
    const speed = computeSpeed_km_s({ x: 1, y: 2, z: 2 })
    expect(speed).toBeCloseTo(3.0, 5)
  })
})

describe('deriveOrbitalElements', () => {
  it('derives ISS-like orbital elements from TLE line 2', () => {
    // Real ISS TLE line 2 format
    const tle2 =
      '2 25544  51.6416 247.4627 0006703  69.9862  25.2906 15.48919191357485'
    const epoch = new Date('2024-01-15T12:00:00Z')
    const elements = deriveOrbitalElements(tle2, epoch)

    expect(elements.inclination_deg).toBeCloseTo(51.6416, 3)
    expect(elements.eccentricity).toBeCloseTo(0.0006703, 6)
    expect(elements.raan_deg).toBeCloseTo(247.4627, 3)
    expect(elements.argumentOfPerigee_deg).toBeCloseTo(69.9862, 3)
    expect(elements.meanAnomaly_deg).toBeCloseTo(25.2906, 3)
    expect(elements.meanMotion_rev_per_day).toBeCloseTo(15.489, 2)
    // ISS orbital period ~92.9 min
    expect(elements.orbitalPeriod_min).toBeCloseTo(92.96, 0)
    // ISS perigee ~410 km, apogee ~418 km
    expect(elements.perigee_km).toBeGreaterThan(350)
    expect(elements.perigee_km).toBeLessThan(450)
    expect(elements.apogee_km).toBeGreaterThan(350)
    expect(elements.apogee_km).toBeLessThan(450)
    expect(elements.tleEpoch).toBe(epoch)
  })
})

describe('physical constants', () => {
  it('has correct Earth radius', () => {
    expect(EARTH_RADIUS_KM).toBe(6371)
  })

  it('has correct LEO boundary', () => {
    expect(LEO_MAX_ALTITUDE_KM).toBe(2000)
  })
})
