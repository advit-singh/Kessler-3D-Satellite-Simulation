/**
 * LoadingScreen — full-viewport overlay during initial data load.
 * Source: docs/02-user-journey-flow.md (S-01 Cold Start)
 *
 * WHY position:fixed + z-index: This overlay must cover the Three.js
 * canvas while data loads. It fades out when the first frame renders
 * and the scene is visible underneath.
 */

'use client'

import { useState, useEffect, useCallback } from 'react'

import { LoadingRing } from '@/components/loading/LoadingRing'
import { useCatalogStore } from '@/store/catalog'

type LoadingPhase =
  | 'INITIALIZING ORBITAL CATALOG...'
  | 'CONNECTING TO CELESTRAK...'
  | 'PARSING TLE DATA...'
  | 'PROPAGATING OBJECTS...'
  | 'BUILDING SCENE...'

export function LoadingScreen(): React.JSX.Element | null {
  const [isVisible, setIsVisible] = useState(true)
  const [isFadingOut, setIsFadingOut] = useState(false)
  const [phase, setPhase] = useState<LoadingPhase>(
    'INITIALIZING ORBITAL CATALOG...'
  )

  const isLoading = useCatalogStore(s => s.isLoading)
  const isLoaded = useCatalogStore(s => s.isLoaded)
  const objectCount = useCatalogStore(s => s.objectCount)

  /* Progress through loading phases */
  useEffect(() => {
    if (isLoading && objectCount === 0) {
      setPhase('CONNECTING TO CELESTRAK...')
    } else if (isLoading && objectCount > 0) {
      setPhase('PROPAGATING OBJECTS...')
    } else if (isLoaded) {
      setPhase('BUILDING SCENE...')
    }
  }, [isLoading, isLoaded, objectCount])

  /** Called by SceneManager when first frame renders. */
  const handleFirstFrame = useCallback(() => {
    setIsFadingOut(true)
    setTimeout(() => {
      setIsVisible(false)
    }, 600)
  }, [])

  /* Expose the callback globally for SceneManager */
  useEffect(() => {
    ;(window as unknown as Record<string, unknown>).__kesslerLoadingComplete =
      handleFirstFrame
    return () => {
      delete (window as unknown as Record<string, unknown>)
        .__kesslerLoadingComplete
    }
  }, [handleFirstFrame])

  /* Auto-dismiss after scene loads (fallback if SceneManager doesn't call) */
  useEffect(() => {
    if (isLoaded && !isFadingOut) {
      const timer = setTimeout(() => {
        setIsFadingOut(true)
        setTimeout(() => setIsVisible(false), 600)
      }, 2000)
      return () => clearTimeout(timer)
    }
    return undefined
  }, [isLoaded, isFadingOut])

  if (!isVisible) return null

  const countDisplay =
    objectCount > 0 ? ` [${objectCount.toLocaleString()} OBJECTS]` : ''

  return (
    <div
      className="loading-screen"
      role="status"
      aria-live="polite"
      style={{
        opacity: isFadingOut ? 0 : 1,
        transition: 'opacity 600ms var(--ease-appear)',
      }}
    >
      <div className="loading-screen__content">
        <h1 className="loading-screen__title">KESSLER</h1>
        <LoadingRing />
        <p className="loading-screen__status">
          {phase}
          {countDisplay}
        </p>
      </div>

      <style jsx>{`
        .loading-screen {
          position: fixed;
          inset: 0;
          z-index: 9999;
          display: flex;
          align-items: center;
          justify-content: center;
          background: var(--color-void);
        }

        .loading-screen__content {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 24px;
        }

        .loading-screen__title {
          font-family: var(--font-primary);
          font-size: var(--text-xl);
          font-weight: 300;
          color: var(--color-text-bright);
          letter-spacing: 0.3em;
          margin: 0;
        }

        .loading-screen__status {
          font-family: var(--font-mono);
          font-size: var(--text-sm);
          color: var(--color-text-muted);
          letter-spacing: 0.08em;
          margin: 0;
        }

        @media (prefers-reduced-motion: reduce) {
          .loading-screen {
            transition: none;
          }
        }
      `}</style>
    </div>
  )
}
