/**
 * SeverityBadge — text-only conjunction severity indicator.
 * Source: docs/02-user-journey-flow.md (F-06 Conjunction Assessment)
 *
 * WHY text-only: The spec mandates no background color and no colored
 * border. Severity is communicated through luminance contrast alone
 * (achromatic design system).
 */

'use client'

import type { ConjunctionSeverity } from '@/types'

type SeverityBadgeProps = {
  readonly severity: ConjunctionSeverity
}

const SEVERITY_STYLES: Record<
  ConjunctionSeverity,
  {
    color: string
    fontWeight: number
    hasLetterSpacing: boolean
  }
> = {
  CRITICAL: {
    color: 'var(--color-text-star)',
    fontWeight: 600,
    hasLetterSpacing: true,
  },
  HIGH: {
    color: 'var(--color-text-bright)',
    fontWeight: 400,
    hasLetterSpacing: false,
  },
  MODERATE: {
    color: 'var(--color-text-base)',
    fontWeight: 400,
    hasLetterSpacing: false,
  },
  LOW: {
    color: 'var(--color-text-dim)',
    fontWeight: 300,
    hasLetterSpacing: false,
  },
}

export function SeverityBadge({
  severity,
}: SeverityBadgeProps): React.JSX.Element {
  const style = SEVERITY_STYLES[severity]

  return (
    <span
      className="severity-badge"
      aria-label={`Severity: ${severity}`}
      style={{
        color: style.color,
        fontWeight: style.fontWeight,
        letterSpacing: style.hasLetterSpacing ? '0.15em' : undefined,
      }}
    >
      {severity}

      <style jsx>{`
        .severity-badge {
          font-family: var(--font-primary);
          font-size: var(--text-sm);
          text-transform: uppercase;
          display: inline-block;
        }
      `}</style>
    </span>
  )
}
