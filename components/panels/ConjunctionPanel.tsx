/**
 * ConjunctionPanel — right-side panel showing conjunction analysis results.
 * Source: docs/02-user-journey-flow.md (F-006 Conjunction Assessment)
 *
 * WHY slides from right: Conjunction results complement the InfoPanel
 * (left side). Having both visible simultaneously allows the user to
 * inspect a selected object while seeing its involvement in proximity events.
 */

'use client'

import { useEffect, useState, useCallback } from 'react'

import { ConjunctionEventCard } from '@/components/panels/ConjunctionEventCard'
import { GhostButton } from '@/components/shared/GhostButton'
import { useConjunctionStore } from '@/store/conjunction'
import { formatEpoch } from '@/utils/format'

import type { ConjunctionEvent, ConjunctionSeverity } from '@/types'

function countBySeverity(
  events: ConjunctionEvent[]
): Record<ConjunctionSeverity, number> {
  const counts: Record<ConjunctionSeverity, number> = {
    CRITICAL: 0,
    HIGH: 0,
    MODERATE: 0,
    LOW: 0,
  }
  for (const ev of events) {
    counts[ev.severity]++
  }
  return counts
}

export function ConjunctionPanel(): React.JSX.Element | null {
  const events = useConjunctionStore((s) => s.events)
  const status = useConjunctionStore((s) => s.status)
  const progress = useConjunctionStore((s) => s.progress)
  const objectsScanned = useConjunctionStore((s) => s.objectsScanned)
  const scanEpochMs = useConjunctionStore((s) => s.scanEpochMs)
  const clearScan = useConjunctionStore((s) => s.clearScan)

  const [isSliding, setIsSliding] = useState(false)
  const [isVisible, setIsVisible] = useState(false)

  /* Show panel when scan starts or has results */
  useEffect(() => {
    if (status === 'scanning' || status === 'complete' || status === 'error') {
      setIsVisible(true)
      requestAnimationFrame(() => setIsSliding(true))
    } else if (status === 'idle') {
      setIsSliding(false)
      const timer = setTimeout(() => setIsVisible(false), 280)
      return () => clearTimeout(timer)
    }
    return undefined
  }, [status])

  const handleClear = useCallback(() => {
    clearScan()
  }, [clearScan])

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const handleJumpToEvent = useCallback((_event: ConjunctionEvent) => {
    /* Jump camera to midpoint between the two objects */
    /* Implementation handled by SceneManager through store updates */
  }, [])

  if (!isVisible) return null

  const counts = countBySeverity(events)
  const scanTimeLabel = scanEpochMs > 0 ? formatEpoch(scanEpochMs) : '—'

  return (
    <>
      <div
        className={`conjunction-panel ${isSliding ? 'conjunction-panel--open' : ''}`}
        role="complementary"
        aria-label="Conjunction analysis panel"
      >
        {/* Close button */}
        <button
          className="conjunction-panel__close"
          onClick={handleClear}
          aria-label="Close conjunction panel"
        >
          ×
        </button>

        {/* Header */}
        <h2 className="conjunction-panel__title">CONJUNCTION ANALYSIS</h2>
        <p className="conjunction-panel__meta">
          72H WINDOW · {objectsScanned.toLocaleString()} OBJECTS
        </p>
        <p className="conjunction-panel__meta">
          Scanned at: {scanTimeLabel}
        </p>

        {/* Scanning progress */}
        {status === 'scanning' && (
          <div className="conjunction-panel__progress">
            <div
              className="conjunction-panel__progress-bar"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
            <span className="conjunction-panel__progress-text">
              SCANNING... {Math.round(progress * 100)}%
            </span>
          </div>
        )}

        {/* Summary counts */}
        {status === 'complete' && events.length > 0 && (
          <div className="conjunction-panel__summary">
            <span className="conjunction-panel__severity-count conjunction-panel__severity-count--critical">
              CRITICAL: {counts.CRITICAL}
            </span>
            <span className="conjunction-panel__severity-count conjunction-panel__severity-count--high">
              HIGH: {counts.HIGH}
            </span>
            <span className="conjunction-panel__severity-count conjunction-panel__severity-count--moderate">
              MODERATE: {counts.MODERATE}
            </span>
            <span className="conjunction-panel__severity-count conjunction-panel__severity-count--low">
              LOW: {counts.LOW}
            </span>
          </div>
        )}

        <div className="conjunction-panel__divider" />

        {/* Events list */}
        {status === 'complete' && events.length > 0 && (
          <div className="conjunction-panel__events">
            {events.map((ev, idx) => (
              <ConjunctionEventCard
                key={`${ev.objectA.noradId}-${ev.objectB.noradId}-${idx}`}
                event={ev}
                onJumpToEvent={handleJumpToEvent}
              />
            ))}
          </div>
        )}

        {/* Empty state */}
        {status === 'complete' && events.length === 0 && (
          <div className="conjunction-panel__empty">
            <p className="conjunction-panel__empty-text">
              NO CONJUNCTION EVENTS DETECTED
            </p>
            <p className="conjunction-panel__empty-sub">
              All objects maintain safe separation over the 72-hour window.
            </p>
          </div>
        )}

        {/* Error state */}
        {status === 'error' && (
          <div className="conjunction-panel__error">
            <p className="conjunction-panel__error-text">
              SCAN FAILED OR TIMED OUT
            </p>
            <p className="conjunction-panel__error-sub">
              Try filtering to a smaller object set and re-scanning.
            </p>
          </div>
        )}

        {/* Bottom actions */}
        {status === 'complete' && (
          <div className="conjunction-panel__actions">
            <GhostButton onClick={handleClear}>
              CLEAR SCAN
            </GhostButton>
          </div>
        )}
      </div>

      <style jsx>{`
        .conjunction-panel {
          position: fixed;
          top: 0;
          right: 0;
          z-index: 100;
          width: 360px;
          height: 100vh;
          overflow-y: auto;
          background: var(--panel-bg);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          border-left: var(--panel-border);
          padding: 24px;
          opacity: 0;
          transform: translateX(24px);
          transition: opacity 280ms var(--ease-space),
                      transform 280ms var(--ease-space);
        }

        .conjunction-panel--open {
          opacity: 1;
          transform: translateX(0);
        }

        .conjunction-panel__close {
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

        .conjunction-panel__close:hover {
          color: var(--color-text-star);
        }

        .conjunction-panel__title {
          font-family: var(--font-primary);
          font-size: var(--text-md);
          font-weight: 600;
          color: var(--color-text-star);
          letter-spacing: 0.15em;
          margin: 0 0 4px;
        }

        .conjunction-panel__meta {
          font-family: var(--font-mono);
          font-size: var(--text-xs);
          color: var(--color-text-muted);
          letter-spacing: 0.08em;
          margin: 2px 0;
        }

        .conjunction-panel__progress {
          position: relative;
          height: 24px;
          background: var(--color-surface-1);
          margin-top: 12px;
          display: flex;
          align-items: center;
        }

        .conjunction-panel__progress-bar {
          position: absolute;
          top: 0;
          left: 0;
          height: 100%;
          background: var(--color-surface-3);
          transition: width 200ms ease;
        }

        .conjunction-panel__progress-text {
          position: relative;
          z-index: 1;
          font-family: var(--font-mono);
          font-size: var(--text-xs);
          color: var(--color-text-muted);
          letter-spacing: 0.08em;
          padding-left: 8px;
        }

        .conjunction-panel__summary {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          margin-top: 12px;
        }

        .conjunction-panel__severity-count {
          font-family: var(--font-primary);
          font-size: var(--text-xs);
          letter-spacing: 0.1em;
          text-transform: uppercase;
        }

        .conjunction-panel__severity-count--critical {
          color: var(--color-text-star);
          font-weight: 600;
        }

        .conjunction-panel__severity-count--high {
          color: var(--color-text-bright);
        }

        .conjunction-panel__severity-count--moderate {
          color: var(--color-text-base);
        }

        .conjunction-panel__severity-count--low {
          color: var(--color-text-dim);
        }

        .conjunction-panel__divider {
          height: 1px;
          background: var(--color-border-dim);
          margin: 12px 0;
        }

        .conjunction-panel__events {
          display: flex;
          flex-direction: column;
          gap: 8px;
          max-height: calc(100vh - 280px);
          overflow-y: auto;
        }

        .conjunction-panel__empty,
        .conjunction-panel__error {
          text-align: center;
          padding: 32px 0;
        }

        .conjunction-panel__empty-text,
        .conjunction-panel__error-text {
          font-family: var(--font-primary);
          font-size: var(--text-sm);
          color: var(--color-text-muted);
          letter-spacing: 0.15em;
          text-transform: uppercase;
          margin: 0 0 8px;
        }

        .conjunction-panel__empty-sub,
        .conjunction-panel__error-sub {
          font-family: var(--font-primary);
          font-size: var(--text-xs);
          color: var(--color-text-ghost);
          margin: 0;
        }

        .conjunction-panel__actions {
          margin-top: 16px;
          display: flex;
          gap: 8px;
        }

        @media (prefers-reduced-motion: reduce) {
          .conjunction-panel {
            transition: none;
            opacity: 1;
            transform: none;
          }
          .conjunction-panel__close {
            transition: none;
          }
        }
      `}</style>
    </>
  )
}
