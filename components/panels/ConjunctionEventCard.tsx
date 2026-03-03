/**
 * ConjunctionEventCard — individual event card in the conjunction list.
 * Source: docs/02-user-journey-flow.md (F-006 Conjunction Assessment)
 *
 * WHY left border accent by severity: In the achromatic design system,
 * luminance is the only differentiation axis. The left border provides
 * a clear visual grouping cue — brighter = more critical.
 */

'use client'

import { GhostButton } from '@/components/shared/GhostButton'
import { MonoValue } from '@/components/shared/MonoValue'
import { SeverityBadge } from '@/components/shared/SeverityBadge'
import { formatDistance, formatVelocity, formatDuration } from '@/utils/format'

import type { ConjunctionEvent, ConjunctionSeverity } from '@/types'

const SEVERITY_BORDER_COLOR: Record<ConjunctionSeverity, string> = {
  CRITICAL: 'var(--color-text-star)',
  HIGH: 'var(--color-text-bright)',
  MODERATE: 'var(--color-text-base)',
  LOW: 'var(--color-text-dim)',
}

type ConjunctionEventCardProps = {
  readonly event: ConjunctionEvent
  readonly onJumpToEvent?: (event: ConjunctionEvent) => void
}

export function ConjunctionEventCard({
  event,
  onJumpToEvent,
}: ConjunctionEventCardProps): React.JSX.Element {
  const borderColor = SEVERITY_BORDER_COLOR[event.severity]

  /* Compute time-to-event from now */
  const tEventSeconds = (event.closestApproachEpochMs - Date.now()) / 1000

  return (
    <>
      <div
        className="conjunction-card"
        style={{ borderLeftColor: borderColor }}
      >
        <div className="conjunction-card__header">
          <SeverityBadge severity={event.severity} />
          <span className="conjunction-card__score">
            {event.score.toFixed(0)}/100
          </span>
        </div>

        <div className="conjunction-card__objects">
          <span className="conjunction-card__object-name">
            {event.objectA.name}
          </span>
          <span className="conjunction-card__separator">×</span>
          <span className="conjunction-card__object-name">
            {event.objectB.name}
          </span>
        </div>

        <div className="conjunction-card__data">
          <MonoValue
            label="MISS DIST"
            value={formatDistance(event.missDistance_km)}
            unit="km"
          />
          <MonoValue
            label="REL VEL"
            value={formatVelocity(event.relativeVelocity_km_s)}
            unit="km/s"
          />
          <MonoValue label="T-EVENT" value={formatDuration(tEventSeconds)} />
        </div>

        {onJumpToEvent && (
          <GhostButton
            onClick={() => onJumpToEvent(event)}
            aria-label={`Jump to conjunction event between ${event.objectA.name} and ${event.objectB.name}`}
          >
            JUMP TO EVENT
          </GhostButton>
        )}
      </div>

      <style jsx>{`
        .conjunction-card {
          background: var(--color-surface-2);
          border: var(--panel-border);
          border-left-width: 2px;
          border-left-style: solid;
          border-radius: 4px;
          padding: 12px;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .conjunction-card__header {
          display: flex;
          align-items: center;
          justify-content: space-between;
        }

        .conjunction-card__score {
          font-family: var(--font-mono);
          font-size: var(--text-sm);
          color: var(--color-text-muted);
          letter-spacing: 0.08em;
          font-weight: 300;
        }

        .conjunction-card__objects {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .conjunction-card__object-name {
          font-family: var(--font-primary);
          font-size: var(--text-sm);
          color: var(--color-text-bright);
          font-weight: 400;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .conjunction-card__separator {
          font-family: var(--font-primary);
          font-size: var(--text-xs);
          color: var(--color-text-ghost);
          align-self: center;
        }

        .conjunction-card__data {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 8px;
        }
      `}</style>
    </>
  )
}
