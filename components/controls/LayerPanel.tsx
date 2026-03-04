/**
 * LayerPanel — visual layer toggles for the 3D scene.
 * Source: docs/02-user-journey-flow.md (Visual Layers)
 *
 * WHY separate from FilterPanel: Layers control visual rendering
 * (what's drawn to the scene), while filters control data scope
 * (which objects are included). Separating them prevents confusion.
 */

'use client'

import { useState, useCallback, useEffect } from 'react'

import { useCatalogStore } from '@/store/catalog'
import { useFilterStore } from '@/store/filter'
import { usePanelCoordStore } from '@/store/panel-coord'

type LayerState = {
  isOrbitRingsVisible: boolean
  isDensityHeatmapVisible: boolean
  isConjunctionLinesVisible: boolean
}

const DEFAULT_LAYERS: LayerState = {
  isOrbitRingsVisible: false,
  isDensityHeatmapVisible: false,
  isConjunctionLinesVisible: true,
}

export function LayerPanel(): React.JSX.Element {
  const isOpen = usePanelCoordStore(s => s.activeRightPanel === 'layer')
  const togglePanel = usePanelCoordStore(s => s.togglePanel)
  const closePanel = usePanelCoordStore(s => s.closePanel)
  const [layers, setLayers] = useState<LayerState>(DEFAULT_LAYERS)

  const showPayloads = useFilterStore(s => s.showPayloads)
  const showRocketBodies = useFilterStore(s => s.showRocketBodies)
  const showDebris = useFilterStore(s => s.showDebris)
  const setFilter = useFilterStore(s => s.setFilter)
  const visibleCount = useCatalogStore(s => s.visibleCount)
  const reapplyFilters = useCatalogStore(s => s.reapplyFilters)

  const handleTogglePanel = useCallback(() => {
    togglePanel('layer')
  }, [togglePanel])

  /* Close on Escape */
  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePanel()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, closePanel])

  const toggleObjectType = useCallback(
    (key: 'showPayloads' | 'showRocketBodies' | 'showDebris') => {
      setFilter({ [key]: !useFilterStore.getState()[key] })
      /* Defer reapply to next tick so store updates first */
      setTimeout(() => reapplyFilters(), 0)
    },
    [setFilter, reapplyFilters]
  )

  const toggleLayer = useCallback((key: keyof LayerState) => {
    setLayers(prev => ({ ...prev, [key]: !prev[key] }))
  }, [])

  return (
    <>
      {/* Collapsed trigger button */}
      <button
        className="layer-trigger"
        onClick={handleTogglePanel}
        aria-label="Toggle visual layers panel"
      >
        <span className="layer-trigger__icon">⊞</span>
        <span className="layer-trigger__label">LAYERS</span>
        <span className="layer-trigger__count">
          {visibleCount.toLocaleString()} OBJ
        </span>
      </button>

      {/* Expanded panel */}
      {isOpen && (
        <div className="layer-panel" role="dialog" aria-label="Visual layers">
          <h3 className="layer-panel__heading">VISUAL LAYERS</h3>

          <div className="layer-panel__section">
            <div className="layer-panel__section-label">OBJECT TYPES</div>

            <label className="layer-panel__toggle">
              <input
                type="checkbox"
                checked={showPayloads}
                onChange={() => toggleObjectType('showPayloads')}
                className="layer-panel__checkbox"
              />
              <span className="layer-panel__custom-check" />
              <span className="layer-panel__toggle-label">
                Active Satellites
              </span>
            </label>

            <label className="layer-panel__toggle">
              <input
                type="checkbox"
                checked={showRocketBodies}
                onChange={() => toggleObjectType('showRocketBodies')}
                className="layer-panel__checkbox"
              />
              <span className="layer-panel__custom-check" />
              <span className="layer-panel__toggle-label">Rocket Bodies</span>
            </label>

            <label className="layer-panel__toggle">
              <input
                type="checkbox"
                checked={showDebris}
                onChange={() => toggleObjectType('showDebris')}
                className="layer-panel__checkbox"
              />
              <span className="layer-panel__custom-check" />
              <span className="layer-panel__toggle-label">Debris</span>
            </label>
          </div>

          <div className="layer-panel__divider" />

          <div className="layer-panel__section">
            <div className="layer-panel__section-label">VISUAL LAYERS</div>

            <label className="layer-panel__toggle">
              <input
                type="checkbox"
                checked={layers.isOrbitRingsVisible}
                onChange={() => toggleLayer('isOrbitRingsVisible')}
                className="layer-panel__checkbox"
              />
              <span className="layer-panel__custom-check" />
              <span className="layer-panel__toggle-label">Orbit Rings</span>
            </label>

            <label className="layer-panel__toggle">
              <input
                type="checkbox"
                checked={layers.isDensityHeatmapVisible}
                onChange={() => toggleLayer('isDensityHeatmapVisible')}
                className="layer-panel__checkbox"
              />
              <span className="layer-panel__custom-check" />
              <span className="layer-panel__toggle-label">Density Heatmap</span>
            </label>

            <label className="layer-panel__toggle">
              <input
                type="checkbox"
                checked={layers.isConjunctionLinesVisible}
                onChange={() => toggleLayer('isConjunctionLinesVisible')}
                className="layer-panel__checkbox"
              />
              <span className="layer-panel__custom-check" />
              <span className="layer-panel__toggle-label">
                Conjunction Lines
              </span>
            </label>
          </div>
        </div>
      )}

      <style jsx>{`
        .layer-trigger {
          position: fixed;
          top: 16px;
          right: 16px;
          z-index: 100;
          display: flex;
          align-items: center;
          gap: 8px;
          height: 40px;
          padding: 0 12px;
          background: var(--panel-bg);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          border: var(--panel-border);
          color: var(--color-text-dim);
          font-family: var(--font-primary);
          font-size: var(--text-sm);
          text-transform: uppercase;
          letter-spacing: 0.15em;
          cursor: pointer;
          transition: color var(--duration-instant) ease;
        }

        .layer-trigger:hover {
          color: var(--color-text-star);
        }

        .layer-trigger__icon {
          font-size: 14px;
        }

        .layer-trigger__count {
          font-family: var(--font-mono);
          font-size: var(--text-xs);
          color: var(--color-text-muted);
          letter-spacing: 0.08em;
        }

        .layer-panel {
          position: fixed;
          top: 64px;
          right: 16px;
          z-index: 101;
          width: 280px;
          background: var(--panel-bg);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          border: var(--panel-border);
          border-radius: 4px;
          padding: 16px;
        }

        .layer-panel__heading {
          font-family: var(--font-primary);
          font-size: var(--text-sm);
          color: var(--color-text-muted);
          letter-spacing: 0.15em;
          text-transform: uppercase;
          margin: 0 0 12px;
          font-weight: 400;
        }

        .layer-panel__section {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .layer-panel__section-label {
          font-family: var(--font-primary);
          font-size: var(--text-xs);
          color: var(--color-text-ghost);
          letter-spacing: 0.15em;
          text-transform: uppercase;
          margin-bottom: 4px;
        }

        .layer-panel__divider {
          height: 1px;
          background: var(--color-border-dim);
          margin: 12px 0;
        }

        .layer-panel__toggle {
          display: flex;
          align-items: center;
          gap: 8px;
          cursor: pointer;
          padding: 2px 0;
        }

        .layer-panel__checkbox {
          position: absolute;
          opacity: 0;
          width: 0;
          height: 0;
        }

        .layer-panel__custom-check {
          display: inline-block;
          width: 12px;
          height: 12px;
          border: 1px solid var(--color-border-bright);
          flex-shrink: 0;
          position: relative;
        }

        .layer-panel__checkbox:checked + .layer-panel__custom-check {
          background: var(--color-text-star);
          border-color: var(--color-text-star);
        }

        .layer-panel__checkbox:checked + .layer-panel__custom-check::after {
          content: '';
          position: absolute;
          top: 1px;
          left: 3px;
          width: 4px;
          height: 7px;
          border: solid var(--color-void);
          border-width: 0 1.5px 1.5px 0;
          transform: rotate(45deg);
        }

        .layer-panel__toggle-label {
          font-family: var(--font-primary);
          font-size: var(--text-sm);
          color: var(--color-text-base);
          letter-spacing: 0.05em;
        }

        @media (prefers-reduced-motion: reduce) {
          .layer-trigger {
            transition: none;
          }
        }
      `}</style>
    </>
  )
}
