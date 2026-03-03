/**
 * StatusBar — top-left HUD showing application state.
 * Source: docs/02-user-journey-flow.md (F-001 StatusBar)
 *
 * WHY always visible: The status bar is the user's primary awareness
 * channel for data freshness, object count, and simulation time.
 * It must never be hidden or obscured.
 */

'use client'

import { useState, useEffect } from 'react'

import { useCatalogStore } from '@/store/catalog'
import { useSimulationStore } from '@/store/simulation'
import { formatDataAge, formatEpoch } from '@/utils/format'

function getDataSourceLabel(source: string | undefined): string {
  if (!source) return '—'
  switch (source) {
    case 'CELESTRAK':
      return 'CELESTRAK'
    case 'CACHE':
      return 'CACHE'
    case 'DEMO':
      return 'DEMO'
    default:
      return source.toUpperCase()
  }
}

function getTleAgeColor(ageSeconds: number | undefined): string {
  if (ageSeconds === undefined) return 'var(--color-text-dim)'
  const hours = ageSeconds / 3600
  if (hours < 1) return 'var(--color-text-base)'
  if (hours < 6) return 'var(--color-text-muted)'
  return 'var(--color-text-dim)'
}

function getTleAgeWarning(ageSeconds: number | undefined): string {
  if (ageSeconds === undefined) return ''
  if (ageSeconds > 21600) return ' ⚠'
  return ''
}

export function StatusBar(): React.JSX.Element {
  const visibleCount = useCatalogStore(s => s.visibleCount)
  const metadata = useCatalogStore(s => s.metadata)
  const isLoaded = useCatalogStore(s => s.isLoaded)
  const epochMs = useSimulationStore(s => s.epochMs)

  /* Update TLE age every 60 seconds */
  const [tleAgeLabel, setTleAgeLabel] = useState('—')
  useEffect(() => {
    if (!metadata?.fetchedAt) return

    const update = () => {
      setTleAgeLabel(formatDataAge(metadata.fetchedAt))
    }
    update()
    const interval = setInterval(update, 60_000)
    return () => clearInterval(interval)
  }, [metadata?.fetchedAt])

  const epochLabel = formatEpoch(epochMs)
  const sourceLabel = getDataSourceLabel(metadata?.source)
  const ageColor = getTleAgeColor(metadata?.ageSeconds)
  const ageWarning = getTleAgeWarning(metadata?.ageSeconds)

  return (
    <>
      <div
        className={`status-bar ${isLoaded ? 'status-bar--visible' : ''}`}
        role="status"
        aria-label="Application status"
      >
        <div className="status-bar__header">
          <h1 className="status-bar__title">KESSLER</h1>
          <p className="status-bar__subtitle">
            ORBITAL SURVEILLANCE SYSTEM v1.0
          </p>
        </div>

        <div className="status-bar__fields">
          <div className="status-bar__field">
            <span className="status-bar__label">TRACKED OBJECTS</span>
            <span className="status-bar__value">
              {visibleCount.toLocaleString()}
            </span>
          </div>
          <div className="status-bar__field">
            <span className="status-bar__label">DATA SOURCE</span>
            <span className="status-bar__value">{sourceLabel}</span>
          </div>
          <div className="status-bar__field">
            <span className="status-bar__label">TLE UPDATED</span>
            <span className="status-bar__value" style={{ color: ageColor }}>
              {tleAgeLabel}
              {ageWarning}
            </span>
          </div>
          <div className="status-bar__field">
            <span className="status-bar__label">SIMULATION</span>
            <span className="status-bar__value" suppressHydrationWarning>
              {epochLabel}
            </span>
          </div>
        </div>
      </div>

      <style jsx>{`
        .status-bar {
          position: fixed;
          top: 0;
          left: 0;
          z-index: 100;
          background: var(--panel-bg);
          backdrop-filter: blur(8px);
          -webkit-backdrop-filter: blur(8px);
          border-right: var(--panel-border);
          border-bottom: var(--panel-border);
          padding: 16px 20px;
          opacity: 0;
          transform: translateY(-8px);
          transition:
            opacity 280ms var(--ease-space),
            transform 280ms var(--ease-space);
          pointer-events: none;
        }

        .status-bar--visible {
          opacity: 1;
          transform: translateY(0);
          pointer-events: auto;
        }

        .status-bar__header {
          margin-bottom: 12px;
        }

        .status-bar__title {
          font-family: var(--font-primary);
          font-size: var(--text-lg);
          font-weight: 600;
          color: var(--color-text-star);
          letter-spacing: 0.2em;
          margin: 0;
        }

        .status-bar__subtitle {
          font-family: var(--font-primary);
          font-size: var(--text-xs);
          color: var(--color-text-muted);
          letter-spacing: 0.15em;
          text-transform: uppercase;
          margin: 4px 0 0;
        }

        .status-bar__fields {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .status-bar__field {
          display: flex;
          justify-content: space-between;
          align-items: baseline;
          gap: 16px;
        }

        .status-bar__label {
          font-family: var(--font-primary);
          font-size: var(--text-xs);
          color: var(--color-text-dim);
          text-transform: uppercase;
          letter-spacing: 0.15em;
          white-space: nowrap;
        }

        .status-bar__value {
          font-family: var(--font-mono);
          font-size: var(--text-sm);
          color: var(--color-text-base);
          letter-spacing: 0.08em;
          font-weight: 300;
          white-space: nowrap;
        }

        @media (prefers-reduced-motion: reduce) {
          .status-bar {
            transition: none;
            opacity: 1;
            transform: none;
          }
        }
      `}</style>
    </>
  )
}
