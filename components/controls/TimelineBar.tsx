/**
 * TimelineBar — bottom-left playback control panel.
 * Source: docs/02-user-journey-flow.md (F-002 Simulation Clock)
 *
 * WHY 520×88: Spec-defined dimensions that balance information density
 * with minimal viewport obstruction. The timeline is the primary
 * temporal control for the simulation.
 */

'use client'

import { useCallback, useRef, useState } from 'react'

import { GhostButton } from '@/components/shared/GhostButton'
import { useSimulationStore } from '@/store/simulation'
import { formatEpoch, formatSpeedMultiplier } from '@/utils/format'

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000

export function TimelineBar(): React.JSX.Element {
  const epochMs = useSimulationStore((s) => s.epochMs)
  const speed = useSimulationStore((s) => s.speed)
  const isPlaying = useSimulationStore((s) => s.isPlaying)
  const isLive = useSimulationStore((s) => s.isLive)
  const minEpochMs = useSimulationStore((s) => s.minEpochMs)
  const maxEpochMs = useSimulationStore((s) => s.maxEpochMs)
  const setEpoch = useSimulationStore((s) => s.setEpoch)
  const speedUp = useSimulationStore((s) => s.speedUp)
  const speedDown = useSimulationStore((s) => s.speedDown)
  const togglePlayback = useSimulationStore((s) => s.togglePlayback)
  const jumpToLive = useSimulationStore((s) => s.jumpToLive)
  const setPlaying = useSimulationStore((s) => s.setPlaying)

  const [isDragging, setIsDragging] = useState(false)
  const previousSpeedRef = useRef(speed)

  const handleSliderChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const value = parseFloat(e.target.value)
    setEpoch(value)
  }, [setEpoch])

  const handleSliderStart = useCallback(() => {
    previousSpeedRef.current = speed
    setPlaying(false)
    setIsDragging(true)
  }, [speed, setPlaying])

  const handleSliderEnd = useCallback(() => {
    setIsDragging(false)
    if (previousSpeedRef.current !== 0) {
      setPlaying(true)
    }
  }, [setPlaying])

  const speedLabel = formatSpeedMultiplier(speed)
  const epochLabel = formatEpoch(epochMs)

  return (
    <>
      <div className="timeline-bar" aria-label="Timeline controls">
        {/* Top row: playback controls + speed */}
        <div className="timeline-bar__controls">
          <div className="timeline-bar__buttons">
            <button
              className="timeline-bar__btn"
              onClick={speedDown}
              aria-label="Decrease speed"
              title="Decrease speed"
            >
              ◀◀
            </button>
            <button
              className="timeline-bar__btn"
              onClick={togglePlayback}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              title={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? '⏸' : '▶'}
            </button>
            <button
              className="timeline-bar__btn"
              onClick={speedUp}
              aria-label="Increase speed"
              title="Increase speed"
            >
              ▶▶
            </button>

            <GhostButton
              onClick={jumpToLive}
              className={`timeline-bar__live ${isLive ? 'timeline-bar__live--active' : ''}`}
              aria-label="Jump to live"
            >
              {isLive && <span className="timeline-bar__live-dot" />}
              LIVE
            </GhostButton>
          </div>

          <span className="timeline-bar__speed">SPEED: {speedLabel}</span>
        </div>

        {/* Slider row */}
        <div className="timeline-bar__slider-row">
          <input
            type="range"
            className="timeline-bar__slider"
            min={minEpochMs}
            max={maxEpochMs}
            value={epochMs}
            onChange={handleSliderChange}
            onMouseDown={handleSliderStart}
            onMouseUp={handleSliderEnd}
            onTouchStart={handleSliderStart}
            onTouchEnd={handleSliderEnd}
            role="slider"
            aria-label="Simulation timeline"
            aria-valuemin={minEpochMs}
            aria-valuemax={maxEpochMs}
            aria-valuenow={epochMs}
            step={1000}
          />
        </div>

        {/* Bottom row: epoch label */}
        <div className="timeline-bar__epoch">
          <span className="timeline-bar__epoch-text">{epochLabel}</span>
        </div>
      </div>

      <style jsx>{`
        .timeline-bar {
          position: fixed;
          bottom: 0;
          left: 0;
          z-index: 100;
          width: 520px;
          height: 88px;
          background: var(--panel-bg);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          border-top: var(--panel-border);
          border-right: var(--panel-border);
          padding: 8px 16px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
        }

        .timeline-bar__controls {
          display: flex;
          align-items: center;
          justify-content: space-between;
        }

        .timeline-bar__buttons {
          display: flex;
          align-items: center;
          gap: 4px;
        }

        .timeline-bar__btn {
          background: none;
          border: none;
          color: var(--color-text-base);
          font-size: 12px;
          padding: 4px 6px;
          cursor: pointer;
          transition: color var(--duration-instant) ease;
          line-height: 1;
        }

        .timeline-bar__btn:hover {
          color: var(--color-text-star);
        }

        .timeline-bar__live--active {
          color: var(--color-text-star) !important;
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }

        .timeline-bar__live-dot {
          display: inline-block;
          width: 4px;
          height: 4px;
          border-radius: 50%;
          background: var(--color-text-star);
          animation: pulse-dot 2s ease-in-out infinite;
        }

        @keyframes pulse-dot {
          0%, 100% { opacity: 0.5; }
          50% { opacity: 1; }
        }

        .timeline-bar__speed {
          font-family: var(--font-mono);
          font-size: var(--text-sm);
          color: var(--color-text-dim);
          letter-spacing: 0.08em;
          font-weight: 300;
        }

        .timeline-bar__slider-row {
          width: 100%;
          padding: 0 2px;
        }

        .timeline-bar__slider {
          -webkit-appearance: none;
          appearance: none;
          width: 100%;
          height: 3px;
          background: var(--color-border-mid);
          outline: none;
          cursor: pointer;
        }

        .timeline-bar__slider::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 10px;
          height: 10px;
          background: var(--color-text-star);
          border: none;
          border-radius: 0;
          cursor: pointer;
        }

        .timeline-bar__slider::-moz-range-thumb {
          width: 10px;
          height: 10px;
          background: var(--color-text-star);
          border: none;
          border-radius: 0;
          cursor: pointer;
        }

        .timeline-bar__epoch {
          display: flex;
          align-items: center;
        }

        .timeline-bar__epoch-text {
          font-family: var(--font-mono);
          font-size: var(--text-base);
          color: var(--color-text-base);
          letter-spacing: 0.08em;
          font-weight: 300;
        }

        @media (prefers-reduced-motion: reduce) {
          .timeline-bar__btn,
          .timeline-bar__live-dot {
            transition: none;
            animation: none;
          }
        }
      `}</style>
    </>
  )
}
