/**
 * InfoPanel — left-side detail panel for selected objects.
 * Source: docs/02-user-journey-flow.md (F-003 Object Selection)
 *
 * WHY slides from left: The left panel provides detailed object data
 * while the right side is reserved for conjunction analysis. This
 * spatial separation prevents cognitive overload.
 */

'use client'

import { useEffect, useState, useCallback } from 'react'

import { GhostButton } from '@/components/shared/GhostButton'
import { MonoValue } from '@/components/shared/MonoValue'
import { useCatalogStore, getRecordByNoradId } from '@/store/catalog'
import { useSimulationStore } from '@/store/simulation'
import { getSceneManager } from '@/scene/SceneCanvas'
import {
  formatAltitude,
  formatVelocity,
  formatDegrees,
  formatPeriod,
  formatEccentricity,
  formatDistance,
  formatDataAge,
} from '@/utils/format'

import type { SatelliteRecord, PropagatedState } from '@/types'

function getStatusColor(status: string): string {
  switch (status) {
    case 'OPERATIONAL': return 'var(--color-text-star)'
    case 'NON_OPERATIONAL': return 'var(--color-text-muted)'
    default: return 'var(--color-text-ghost)'
  }
}

function formatTleEpoch(tle1: string): string {
  const epochYr = parseInt(tle1.substring(18, 20), 10)
  const epochDay = parseFloat(tle1.substring(20, 32))
  const fullYear = epochYr >= 57 ? 1900 + epochYr : 2000 + epochYr
  return `${fullYear}-${epochDay.toFixed(6)}`
}

export function InfoPanel(): React.JSX.Element | null {
  const selectedNoradId = useCatalogStore((s) => s.selectedNoradId)
  const deselectObject = useCatalogStore((s) => s.deselectObject)
  const epochMs = useSimulationStore((s) => s.epochMs)

  const [isSliding, setIsSliding] = useState(false)
  const [isVisible, setIsVisible] = useState(false)
  const [record, setRecord] = useState<SatelliteRecord | null>(null)
  const [propagated, setPropagated] = useState<PropagatedState | null>(null)

  /* Open/close animation */
  useEffect(() => {
    if (selectedNoradId !== null) {
      const rec = getRecordByNoradId(selectedNoradId)
      if (rec) {
        setRecord(rec)
        setIsVisible(true)
        requestAnimationFrame(() => setIsSliding(true))
      }
    } else {
      setIsSliding(false)
      const timer = setTimeout(() => {
        setIsVisible(false)
        setRecord(null)
      }, 280)
      return () => clearTimeout(timer)
    }
    return undefined
  }, [selectedNoradId])

  /* Update propagated state each frame */
  useEffect(() => {
    if (!record) return

    const interval = setInterval(() => {
      const updated = getRecordByNoradId(record.noradId)
      if (updated?.propagatedState) {
        setPropagated(updated.propagatedState)
      }
    }, 100) // 10 fps for UI updates — fast enough for smooth display

    return () => clearInterval(interval)
  }, [record])

  const handleClose = useCallback(() => {
    deselectObject()
    const sceneManager = getSceneManager()
    if (sceneManager) {
      sceneManager.stopTracking()
    }
  }, [deselectObject])

  const handleTrack = useCallback(() => {
    const sceneManager = getSceneManager()
    if (sceneManager) {
      sceneManager.trackSelectedObject()
    }
  }, [])

  if (!isVisible || !record) return null

  const alt = propagated?.altitude_km
  const vel = propagated?.speed_km_s

  /* TLE stale check (>7 days) */
  const isTleStale = record.isTLEStale
  const tleEpochLabel = formatTleEpoch(record.tle1)

  return (
    <>
      <div
        className={`info-panel ${isSliding ? 'info-panel--open' : ''}`}
        role="complementary"
        aria-label="Object detail panel"
      >
        {/* Close button */}
        <button
          className="info-panel__close"
          onClick={handleClose}
          aria-label="Close panel"
        >
          ×
        </button>

        {/* Object Name */}
        <h2 className="info-panel__name">{record.name}</h2>

        <div className="info-panel__divider" />

        {/* Identity section */}
        <div className="info-panel__section">
          <MonoValue label="NORAD ID" value={`#${record.noradId}`} />
          <MonoValue label="COSPAR ID" value={record.cosparId || '—'} />
          <MonoValue label="COUNTRY" value={record.country || '—'} />
          <MonoValue label="OBJECT TYPE" value={record.type} />
          <div className="info-panel__status-row">
            <span className="info-panel__status-label">STATUS</span>
            <span
              className="info-panel__status-value"
              style={{ color: getStatusColor(record.operationalStatus) }}
            >
              {record.operationalStatus}
            </span>
          </div>
        </div>

        <div className="info-panel__divider" />

        {/* Orbital data section */}
        <div className="info-panel__section">
          <MonoValue
            label="ALTITUDE"
            value={alt !== undefined ? formatAltitude(alt) : '—'}
            unit="km"
          />
          <MonoValue
            label="INCLINATION"
            value={formatDegrees(record.elements.inclination_deg)}
            unit="°"
          />
          <MonoValue
            label="ORBITAL PERIOD"
            value={formatPeriod(record.elements.orbitalPeriod_min)}
            unit="min"
          />
          <MonoValue
            label="VELOCITY"
            value={vel !== undefined ? formatVelocity(vel) : '—'}
            unit="km/s"
          />
          <MonoValue
            label="APOGEE"
            value={formatDistance(record.elements.apogee_km)}
            unit="km"
          />
          <MonoValue
            label="PERIGEE"
            value={formatDistance(record.elements.perigee_km)}
            unit="km"
          />
          <MonoValue
            label="ECCENTRICITY"
            value={formatEccentricity(record.elements.eccentricity)}
          />
        </div>

        <div className="info-panel__divider" />

        {/* TLE metadata */}
        <div className="info-panel__section">
          <MonoValue label="TLE EPOCH" value={tleEpochLabel} />
          {isTleStale && (
            <p className="info-panel__stale-warning">
              ⚠ TLE DATA STALE
            </p>
          )}
        </div>

        <div className="info-panel__divider" />

        {/* Action buttons */}
        <div className="info-panel__actions">
          <GhostButton hasBorder onClick={handleTrack}>
            TRACK THIS OBJECT
          </GhostButton>
          <GhostButton>
            ADD TO CONJUNCTION SCAN
          </GhostButton>
        </div>
      </div>

      <style jsx>{`
        .info-panel {
          position: fixed;
          top: 0;
          left: 0;
          z-index: 100;
          width: 320px;
          height: 100vh;
          overflow-y: auto;
          background: var(--panel-bg);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          border-right: var(--panel-border);
          padding: 24px;
          opacity: 0;
          transform: translateX(-24px);
          transition: opacity 280ms var(--ease-space),
                      transform 280ms var(--ease-space);
        }

        .info-panel--open {
          opacity: 1;
          transform: translateX(0);
        }

        .info-panel__close {
          position: absolute;
          top: 16px;
          right: 16px;
          background: none;
          border: none;
          color: var(--color-text-dim);
          font-size: 20px;
          cursor: pointer;
          padding: 4px;
          line-height: 1;
          transition: color var(--duration-instant) ease;
        }

        .info-panel__close:hover {
          color: var(--color-text-star);
        }

        .info-panel__name {
          font-family: var(--font-primary);
          font-size: var(--text-xl);
          font-weight: 600;
          color: var(--color-text-star);
          margin: 0 0 8px;
          padding-right: 24px;
          overflow: hidden;
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
        }

        .info-panel__divider {
          height: 1px;
          background: var(--color-border-dim);
          margin: 12px 0;
        }

        .info-panel__section {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .info-panel__status-row {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .info-panel__status-label {
          font-family: var(--font-primary);
          font-size: var(--text-xs);
          color: var(--color-text-dim);
          text-transform: uppercase;
          letter-spacing: 0.15em;
        }

        .info-panel__status-value {
          font-family: var(--font-mono);
          font-size: var(--text-base);
          letter-spacing: 0.08em;
          font-weight: 300;
        }

        .info-panel__stale-warning {
          font-family: var(--font-mono);
          font-size: var(--text-xs);
          color: var(--color-text-muted);
          margin: 4px 0 0;
        }

        .info-panel__actions {
          display: flex;
          flex-direction: column;
          gap: 8px;
          margin-top: 8px;
        }

        @media (prefers-reduced-motion: reduce) {
          .info-panel {
            transition: none;
            opacity: 1;
            transform: none;
          }
          .info-panel__close {
            transition: none;
          }
        }
      `}</style>
    </>
  )
}
