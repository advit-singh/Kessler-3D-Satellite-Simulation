/**
 * KeyboardHints — brief instruction overlay for first-time users.
 * Source: docs/02-user-journey-flow.md (S-01 first load)
 *
 * WHY auto-dismiss: After 4 seconds, the user has had time to read
 * the hint. Showing it longer would obstruct the scene. Session
 * storage prevents re-display during the same browser session.
 */

'use client'

import { useState, useEffect } from 'react'

const SESSION_KEY = 'kessler_hints_dismissed'

export function KeyboardHints(): React.JSX.Element | null {
  const [isVisible, setIsVisible] = useState(false)
  const [isFadingOut, setIsFadingOut] = useState(false)

  useEffect(() => {
    /* Check if already dismissed this session */
    if (typeof window !== 'undefined') {
      const isDismissed = sessionStorage.getItem(SESSION_KEY)
      if (isDismissed) return
    }

    /* Show after a brief delay (let loading screen finish) */
    const showTimer = setTimeout(() => {
      setIsVisible(true)
    }, 1500)

    /* Auto-dismiss after 4 seconds */
    const dismissTimer = setTimeout(() => {
      setIsFadingOut(true)
      setTimeout(() => {
        setIsVisible(false)
        if (typeof window !== 'undefined') {
          sessionStorage.setItem(SESSION_KEY, 'true')
        }
      }, 400)
    }, 5500) // 1500ms delay + 4000ms display

    return () => {
      clearTimeout(showTimer)
      clearTimeout(dismissTimer)
    }
  }, [])

  if (!isVisible) return null

  return (
    <>
      <div
        className="keyboard-hints"
        style={{ opacity: isFadingOut ? 0 : 1 }}
      >
        DRAG TO ROTATE &middot; SCROLL TO ZOOM &middot; CLICK ANY OBJECT
      </div>

      <style jsx>{`
        .keyboard-hints {
          position: fixed;
          bottom: 120px;
          left: 50%;
          transform: translateX(-50%);
          z-index: 100;
          font-family: var(--font-primary);
          font-size: var(--text-sm);
          color: var(--color-text-muted);
          letter-spacing: 0.15em;
          white-space: nowrap;
          transition: opacity 400ms var(--ease-appear);
          pointer-events: none;
          user-select: none;
        }

        @media (prefers-reduced-motion: reduce) {
          .keyboard-hints {
            transition: none;
          }
        }
      `}</style>
    </>
  )
}
