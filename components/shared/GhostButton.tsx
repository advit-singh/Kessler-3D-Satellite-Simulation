/**
 * GhostButton — borderless button following the space-age aesthetic.
 * Source: docs/02-user-journey-flow.md (Component Library)
 *
 * WHY ghost style: The dark UI requires buttons that don't compete
 * with the 3D scene for attention. Ghost buttons are nearly invisible
 * until hovered, maintaining the immersive feeling.
 */

'use client'

import type { ButtonHTMLAttributes } from 'react'

type GhostButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  readonly hasBorder?: boolean
}

export function GhostButton({
  children,
  hasBorder = false,
  className = '',
  disabled,
  ...rest
}: GhostButtonProps): React.JSX.Element {
  const borderClass = hasBorder ? 'ghost-button--bordered' : ''
  const disabledClass = disabled ? 'ghost-button--disabled' : ''

  return (
    <>
      <button
        className={`ghost-button ${borderClass} ${disabledClass} ${className}`}
        disabled={disabled}
        {...rest}
      >
        {children}
      </button>

      <style jsx>{`
        .ghost-button {
          background: none;
          border: none;
          color: var(--color-text-dim);
          font-family: var(--font-primary);
          font-size: var(--text-sm);
          font-weight: 400;
          text-transform: uppercase;
          letter-spacing: 0.15em;
          padding: 6px 12px;
          cursor: pointer;
          transition: color var(--duration-instant) ease;
          white-space: nowrap;
        }

        .ghost-button:hover:not(:disabled) {
          color: var(--color-text-star);
        }

        .ghost-button--bordered {
          border: 1px solid var(--color-border-dim);
        }

        .ghost-button--bordered:hover:not(:disabled) {
          border-color: var(--color-border-bright);
        }

        .ghost-button--disabled,
        .ghost-button:disabled {
          color: var(--color-text-ghost);
          cursor: not-allowed;
        }

        @media (prefers-reduced-motion: reduce) {
          .ghost-button {
            transition-duration: 1ms;
          }
        }
      `}</style>
    </>
  )
}
