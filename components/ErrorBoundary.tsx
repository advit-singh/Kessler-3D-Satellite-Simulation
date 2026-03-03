/**
 * ErrorBoundary — catches unhandled React errors and displays a
 * "System Fault" screen with auto-reload countdown.
 *
 * WHY class component: React ErrorBoundary API requires
 * getDerivedStateFromError and componentDidCatch, which are only
 * available as class component lifecycle methods.
 */

'use client'

import React from 'react'

interface ErrorBoundaryProps {
  children: React.ReactNode
}

interface ErrorBoundaryState {
  hasError: boolean
  errorMessage: string
  countdownSeconds: number
}

const RELOAD_COUNTDOWN_SECONDS = 5

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  private countdownTimer: ReturnType<typeof setInterval> | null = null

  constructor(props: ErrorBoundaryProps) {
    super(props)
    this.state = {
      hasError: false,
      errorMessage: '',
      countdownSeconds: RELOAD_COUNTDOWN_SECONDS,
    }
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: error.message || 'UNKNOWN ERROR',
      countdownSeconds: RELOAD_COUNTDOWN_SECONDS,
    }
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    /* Log error — Sentry integration point if available */
    if (typeof window !== 'undefined' && 'console' in window) {
      // eslint-disable-next-line no-console
      console.error('[Kessler ErrorBoundary]', error, errorInfo.componentStack)
    }
  }

  componentDidUpdate(
    _prevProps: ErrorBoundaryProps,
    prevState: ErrorBoundaryState
  ): void {
    if (this.state.hasError && !prevState.hasError) {
      this.startCountdown()
    }
  }

  componentWillUnmount(): void {
    this.clearCountdown()
  }

  private startCountdown(): void {
    this.clearCountdown()
    this.countdownTimer = setInterval(() => {
      this.setState((prev) => {
        const next = prev.countdownSeconds - 1
        if (next <= 0) {
          this.clearCountdown()
          window.location.reload()
          return { countdownSeconds: 0 }
        }
        return { countdownSeconds: next }
      })
    }, 1000)
  }

  private clearCountdown(): void {
    if (this.countdownTimer !== null) {
      clearInterval(this.countdownTimer)
      this.countdownTimer = null
    }
  }

  private handleReloadNow = (): void => {
    this.clearCountdown()
    window.location.reload()
  }

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children
    }

    return (
      <div className="error-boundary" role="alert">
        <div className="error-boundary__content">
          <h1 className="error-boundary__title">SYSTEM FAULT</h1>
          <div className="error-boundary__divider" />
          <p className="error-boundary__message">
            {this.state.errorMessage}
          </p>
          <p className="error-boundary__countdown">
            REINITIALIZING IN {this.state.countdownSeconds}s
          </p>
          <button
            className="error-boundary__reload"
            onClick={this.handleReloadNow}
            type="button"
          >
            RELOAD NOW
          </button>
        </div>

        <style jsx>{`
          .error-boundary {
            position: fixed;
            inset: 0;
            z-index: 99999;
            display: flex;
            align-items: center;
            justify-content: center;
            background: var(--color-void);
          }

          .error-boundary__content {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 12px;
          }

          .error-boundary__title {
            font-family: var(--font-primary);
            font-size: var(--text-xl);
            font-weight: 300;
            color: var(--color-text-star);
            letter-spacing: 0.3em;
            margin: 0;
          }

          .error-boundary__divider {
            width: 60px;
            height: 1px;
            background: var(--color-border-dim);
          }

          .error-boundary__message {
            font-family: var(--font-mono);
            font-size: var(--text-sm);
            color: var(--color-text-dim);
            letter-spacing: 0.08em;
            margin: 0;
            max-width: 400px;
            text-align: center;
            word-break: break-word;
          }

          .error-boundary__countdown {
            font-family: var(--font-mono);
            font-size: var(--text-sm);
            color: var(--color-text-muted);
            letter-spacing: 0.12em;
            margin: 8px 0 0;
          }

          .error-boundary__reload {
            background: none;
            border: 1px solid var(--color-border-mid);
            color: var(--color-text-dim);
            font-family: var(--font-primary);
            font-size: var(--text-sm);
            font-weight: 400;
            letter-spacing: 0.15em;
            text-transform: uppercase;
            padding: 8px 24px;
            cursor: pointer;
            margin-top: 8px;
            transition: color var(--duration-instant) ease,
                        border-color var(--duration-instant) ease;
          }

          .error-boundary__reload:hover {
            color: var(--color-text-star);
            border-color: var(--color-border-bright);
          }

          @media (prefers-reduced-motion: reduce) {
            .error-boundary__reload {
              transition: none;
            }
          }
        `}</style>
      </div>
    )
  }
}
