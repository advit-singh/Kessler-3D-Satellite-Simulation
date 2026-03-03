/**
 * LoadingRing — pure CSS orbital ring animation.
 * Source: docs/02-user-journey-flow.md (Loading sequence)
 *
 * WHY SVG + CSS: Zero JS overhead. Renders before hydration.
 * Animates with CSS @keyframes only.
 */

'use client'

export function LoadingRing(): React.JSX.Element {
  return (
    <div className="loading-ring" role="img" aria-label="Loading indicator">
      <svg
        width="64"
        height="64"
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <circle
          cx="32"
          cy="32"
          r="28"
          stroke="var(--color-border-bright)"
          strokeWidth="1"
          strokeDasharray="140 36"
          strokeLinecap="round"
          className="loading-ring__orbit"
        />
      </svg>

      <style jsx>{`
        .loading-ring {
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }

        .loading-ring__orbit {
          animation: spin 3s linear infinite;
          transform-origin: center;
        }

        @keyframes spin {
          from {
            transform: rotate(0deg);
          }
          to {
            transform: rotate(360deg);
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .loading-ring__orbit {
            animation-duration: 1ms;
          }
        }
      `}</style>
    </div>
  )
}
