/**
 * ObjectCountBadge — bottom-right visible object count display.
 * Source: docs/02-user-journey-flow.md (HUD elements)
 *
 * WHY separate component: The visible count updates independently
 * of other HUD elements when filters change. Isolating it prevents
 * unnecessary re-renders of the StatusBar.
 */

'use client'

import { useCatalogStore } from '@/store/catalog'

export function ObjectCountBadge(): React.JSX.Element {
  const visibleCount = useCatalogStore(s => s.visibleCount)
  const isLoaded = useCatalogStore(s => s.isLoaded)

  return (
    <>
      <div
        className={`count-badge ${isLoaded ? 'count-badge--visible' : ''}`}
        aria-label={`${visibleCount} objects visible`}
      >
        <span className="count-badge__number">
          {visibleCount.toLocaleString()}
        </span>
        <span className="count-badge__label">OBJ</span>
      </div>

      <style jsx>{`
        .count-badge {
          position: fixed;
          bottom: 16px;
          right: 16px;
          z-index: 100;
          display: flex;
          align-items: baseline;
          gap: 4px;
          opacity: 0;
          transition: opacity 280ms var(--ease-space);
          pointer-events: none;
        }

        .count-badge--visible {
          opacity: 1;
        }

        .count-badge__number {
          font-family: var(--font-mono);
          font-size: var(--text-sm);
          color: var(--color-text-muted);
          letter-spacing: 0.08em;
          font-weight: 300;
        }

        .count-badge__label {
          font-family: var(--font-primary);
          font-size: var(--text-xs);
          color: var(--color-text-ghost);
          letter-spacing: 0.15em;
          text-transform: uppercase;
        }

        @media (prefers-reduced-motion: reduce) {
          .count-badge {
            transition: none;
            opacity: 1;
          }
        }
      `}</style>
    </>
  )
}
