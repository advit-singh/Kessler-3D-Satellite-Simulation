/**
 * MonoValue — label + value pair with monospace data readout.
 * Source: docs/02-user-journey-flow.md (Component Library)
 *
 * WHY monospace: Technical data values (altitudes, velocities, epochs)
 * must use monospace to maintain tabular alignment and the operations
 * console aesthetic.
 */

'use client'

type MonoValueProps = {
  readonly label: string
  readonly value: string
  readonly unit?: string
  readonly className?: string
}

export function MonoValue({
  label,
  value,
  unit,
  className = '',
}: MonoValueProps): React.JSX.Element {
  return (
    <>
      <div className={`mono-value ${className}`}>
        <span className="mono-value__label">{label}</span>
        <span className="mono-value__data">
          <span className="mono-value__value">{value}</span>
          {unit && <span className="mono-value__unit"> {unit}</span>}
        </span>
      </div>

      <style jsx>{`
        .mono-value {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .mono-value__label {
          font-family: var(--font-primary);
          font-size: var(--text-xs);
          color: var(--color-text-dim);
          text-transform: uppercase;
          letter-spacing: 0.15em;
          font-weight: 400;
        }

        .mono-value__data {
          display: flex;
          align-items: baseline;
          gap: 2px;
        }

        .mono-value__value {
          font-family: var(--font-mono);
          font-size: var(--text-base);
          color: var(--color-text-bright);
          letter-spacing: 0.08em;
          font-weight: 300;
        }

        .mono-value__unit {
          font-family: var(--font-mono);
          font-size: var(--text-xs);
          color: var(--color-text-muted);
          letter-spacing: 0.08em;
        }
      `}</style>
    </>
  )
}
