/**
 * FilterPanel — object filter controls for the satellite catalog.
 * Source: docs/02-user-journey-flow.md (F-003 Filtering)
 *
 * WHY client-side: Filtering is instant because it operates on the
 * already-loaded catalog. Hidden objects use scale(0,0,0) on the
 * InstancedMesh, so the draw call count never changes.
 */

'use client'

import { useState, useCallback, useEffect } from 'react'

import { GhostButton } from '@/components/shared/GhostButton'
import { useCatalogStore } from '@/store/catalog'
import { useFilterStore } from '@/store/filter'
import { usePanelCoordStore } from '@/store/panel-coord'

import type { OrbitalRegime, OperationalStatus } from '@/types'

const QUICK_COUNTRIES = ['USA', 'CIS', 'PRC', 'ESA'] as const
const REGIME_OPTIONS: Array<{ value: OrbitalRegime; label: string }> = [
  { value: 'LEO', label: 'LEO (< 2,000 km)' },
  { value: 'MEO', label: 'MEO (2,000–35,786 km)' },
  { value: 'GEO', label: 'GEO (35,786 km ± 200)' },
  { value: 'HEO', label: 'HEO (highly elliptical)' },
]
const STATUS_OPTIONS: Array<{ value: OperationalStatus; label: string }> = [
  { value: 'OPERATIONAL', label: 'Operational' },
  { value: 'NON-OPERATIONAL', label: 'Non-Operational' },
  { value: 'UNKNOWN', label: 'Unknown' },
  { value: 'PARTIALLY_OPERATIONAL', label: 'Partially Operational' },
]

export function FilterPanel(): React.JSX.Element {
  const isOpen = usePanelCoordStore(s => s.activeRightPanel === 'filter')
  const togglePanel = usePanelCoordStore(s => s.togglePanel)
  const closePanel = usePanelCoordStore(s => s.closePanel)

  const countries = useFilterStore(s => s.countries)
  const altitudeMin_km = useFilterStore(s => s.altitudeMin_km)
  const altitudeMax_km = useFilterStore(s => s.altitudeMax_km)
  const showLEO = useFilterStore(s => s.showLEO)
  const showMEO = useFilterStore(s => s.showMEO)
  const showGEO = useFilterStore(s => s.showGEO)
  const showHEO = useFilterStore(s => s.showHEO)
  const showOperational = useFilterStore(s => s.showOperational)
  const showNonOperational = useFilterStore(s => s.showNonOperational)
  const showPartiallyOperational = useFilterStore(
    s => s.showPartiallyOperational
  )
  const showUnknownStatus = useFilterStore(s => s.showUnknownStatus)
  const launchYearMin = useFilterStore(s => s.launchYearMin)
  const launchYearMax = useFilterStore(s => s.launchYearMax)
  const setFilter = useFilterStore(s => s.setFilter)
  const setAltitudeRange = useFilterStore(s => s.setAltitudeRange)
  const setLaunchYearRange = useFilterStore(s => s.setLaunchYearRange)
  const addCountry = useFilterStore(s => s.addCountry)
  const removeCountry = useFilterStore(s => s.removeCountry)
  const clearCountries = useFilterStore(s => s.clearCountries)
  const resetAll = useFilterStore(s => s.resetAll)
  const visibleCount = useCatalogStore(s => s.visibleCount)
  const reapplyFilters = useCatalogStore(s => s.reapplyFilters)

  const [countryInput, setCountryInput] = useState('')

  const handleTogglePanel = useCallback(() => {
    togglePanel('filter')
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

  const handleApplyFilters = useCallback(() => {
    reapplyFilters()
  }, [reapplyFilters])

  const handleResetAll = useCallback(() => {
    resetAll()
    setTimeout(() => reapplyFilters(), 0)
  }, [resetAll, reapplyFilters])

  const handleAddCountry = useCallback(
    (country: string) => {
      addCountry(country)
    },
    [addCountry]
  )

  const handleRemoveCountry = useCallback(
    (country: string) => {
      removeCountry(country)
    },
    [removeCountry]
  )

  const handleCountryInputSubmit = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter' && countryInput.trim()) {
        addCountry(countryInput.trim().toUpperCase())
        setCountryInput('')
      }
    },
    [countryInput, addCountry]
  )

  const isRegimeEnabled = (regime: OrbitalRegime): boolean => {
    switch (regime) {
      case 'LEO':
        return showLEO
      case 'MEO':
        return showMEO
      case 'GEO':
        return showGEO
      case 'HEO':
        return showHEO
    }
  }

  const isStatusEnabled = (status: OperationalStatus): boolean => {
    switch (status) {
      case 'OPERATIONAL':
        return showOperational
      case 'NON-OPERATIONAL':
        return showNonOperational
      case 'PARTIALLY_OPERATIONAL':
        return showPartiallyOperational
      case 'STANDBY':
        return showPartiallyOperational
      case 'UNKNOWN':
        return showUnknownStatus
    }
  }

  const toggleRegime = useCallback(
    (regime: OrbitalRegime) => {
      const state = useFilterStore.getState()
      switch (regime) {
        case 'LEO':
          setFilter({ showLEO: !state.showLEO })
          break
        case 'MEO':
          setFilter({ showMEO: !state.showMEO })
          break
        case 'GEO':
          setFilter({ showGEO: !state.showGEO })
          break
        case 'HEO':
          setFilter({ showHEO: !state.showHEO })
          break
      }
    },
    [setFilter]
  )

  const toggleStatus = useCallback(
    (status: OperationalStatus) => {
      const state = useFilterStore.getState()
      switch (status) {
        case 'OPERATIONAL':
          setFilter({ showOperational: !state.showOperational })
          break
        case 'NON-OPERATIONAL':
          setFilter({ showNonOperational: !state.showNonOperational })
          break
        case 'PARTIALLY_OPERATIONAL':
          setFilter({
            showPartiallyOperational: !state.showPartiallyOperational,
          })
          break
        case 'STANDBY':
          setFilter({
            showPartiallyOperational: !state.showPartiallyOperational,
          })
          break
        case 'UNKNOWN':
          setFilter({ showUnknownStatus: !state.showUnknownStatus })
          break
      }
    },
    [setFilter]
  )

  /* Count active filters for badge */
  const activeFilterCount = (() => {
    let count = 0
    if (countries.size > 0) count++
    if (altitudeMin_km > 0 || altitudeMax_km < 50000) count++
    if (!showLEO || !showMEO || !showGEO || !showHEO) count++
    if (
      !showOperational ||
      !showNonOperational ||
      !showPartiallyOperational ||
      !showUnknownStatus
    )
      count++
    if (launchYearMin > 1957 || launchYearMax < 2026) count++
    return count
  })()

  return (
    <>
      {/* Trigger button */}
      <button
        className="filter-trigger"
        onClick={handleTogglePanel}
        aria-label="Toggle filter panel"
      >
        <span className="filter-trigger__label">
          ≡ FILTER{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
        </span>
      </button>

      {/* Expanded panel */}
      {isOpen && (
        <div className="filter-panel" role="dialog" aria-label="Object filters">
          <h3 className="filter-panel__heading">OBJECT FILTERS</h3>

          {/* Country / Origin */}
          <div className="filter-panel__section">
            <div className="filter-panel__section-label">COUNTRY / ORIGIN</div>
            <input
              type="text"
              className="filter-panel__input"
              placeholder="Search country code..."
              value={countryInput}
              onChange={e => setCountryInput(e.target.value)}
              onKeyDown={handleCountryInputSubmit}
              aria-label="Country filter input"
            />
            <div className="filter-panel__pills">
              <button
                className={`filter-panel__pill ${countries.size === 0 ? 'filter-panel__pill--active' : ''}`}
                onClick={clearCountries}
              >
                All
              </button>
              {QUICK_COUNTRIES.map(c => (
                <button
                  key={c}
                  className={`filter-panel__pill ${countries.has(c) ? 'filter-panel__pill--active' : ''}`}
                  onClick={() =>
                    countries.has(c)
                      ? handleRemoveCountry(c)
                      : handleAddCountry(c)
                  }
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="filter-panel__divider" />

          {/* Altitude Range */}
          <div className="filter-panel__section">
            <div className="filter-panel__section-label">ALTITUDE RANGE</div>
            <div className="filter-panel__range-inputs">
              <div className="filter-panel__range-field">
                <label className="filter-panel__range-label">MIN</label>
                <input
                  type="number"
                  className="filter-panel__range-input"
                  value={altitudeMin_km}
                  onChange={e =>
                    setAltitudeRange(
                      parseInt(e.target.value, 10) || 0,
                      altitudeMax_km
                    )
                  }
                  aria-label="Minimum altitude in km"
                />
                <span className="filter-panel__range-unit">km</span>
              </div>
              <div className="filter-panel__range-field">
                <label className="filter-panel__range-label">MAX</label>
                <input
                  type="number"
                  className="filter-panel__range-input"
                  value={altitudeMax_km}
                  onChange={e =>
                    setAltitudeRange(
                      altitudeMin_km,
                      parseInt(e.target.value, 10) || 50000
                    )
                  }
                  aria-label="Maximum altitude in km"
                />
                <span className="filter-panel__range-unit">km</span>
              </div>
            </div>
          </div>

          <div className="filter-panel__divider" />

          {/* Orbital Regime */}
          <div className="filter-panel__section">
            <div className="filter-panel__section-label">ORBITAL REGIME</div>
            {REGIME_OPTIONS.map(opt => (
              <label key={opt.value} className="filter-panel__toggle">
                <input
                  type="checkbox"
                  checked={isRegimeEnabled(opt.value)}
                  onChange={() => toggleRegime(opt.value)}
                  className="filter-panel__checkbox"
                />
                <span className="filter-panel__custom-check" />
                <span className="filter-panel__toggle-label">{opt.label}</span>
              </label>
            ))}
          </div>

          <div className="filter-panel__divider" />

          {/* Operational Status */}
          <div className="filter-panel__section">
            <div className="filter-panel__section-label">
              OPERATIONAL STATUS
            </div>
            {STATUS_OPTIONS.map(opt => (
              <label key={opt.value} className="filter-panel__toggle">
                <input
                  type="checkbox"
                  checked={isStatusEnabled(opt.value)}
                  onChange={() => toggleStatus(opt.value)}
                  className="filter-panel__checkbox"
                />
                <span className="filter-panel__custom-check" />
                <span className="filter-panel__toggle-label">{opt.label}</span>
              </label>
            ))}
          </div>

          <div className="filter-panel__divider" />

          {/* Launch Year */}
          <div className="filter-panel__section">
            <div className="filter-panel__section-label">LAUNCH YEAR</div>
            <div className="filter-panel__range-inputs">
              <div className="filter-panel__range-field">
                <label className="filter-panel__range-label">FROM</label>
                <input
                  type="number"
                  className="filter-panel__range-input"
                  value={launchYearMin}
                  min={1957}
                  max={2026}
                  onChange={e =>
                    setLaunchYearRange(
                      parseInt(e.target.value, 10) || 1957,
                      launchYearMax
                    )
                  }
                  aria-label="Launch year from"
                />
              </div>
              <div className="filter-panel__range-field">
                <label className="filter-panel__range-label">TO</label>
                <input
                  type="number"
                  className="filter-panel__range-input"
                  value={launchYearMax}
                  min={1957}
                  max={2026}
                  onChange={e =>
                    setLaunchYearRange(
                      launchYearMin,
                      parseInt(e.target.value, 10) || 2026
                    )
                  }
                  aria-label="Launch year to"
                />
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="filter-panel__actions">
            <GhostButton hasBorder onClick={handleApplyFilters}>
              APPLY FILTERS
            </GhostButton>
            <GhostButton onClick={handleResetAll}>
              RESET ALL · {visibleCount.toLocaleString()} OBJ
            </GhostButton>
          </div>
        </div>
      )}

      <style jsx>{`
        .filter-trigger {
          position: fixed;
          top: 16px;
          right: 128px;
          z-index: 100;
          display: flex;
          align-items: center;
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

        .filter-trigger:hover {
          color: var(--color-text-star);
        }

        .filter-panel {
          position: fixed;
          top: 64px;
          right: 16px;
          z-index: 102;
          width: 280px;
          max-height: calc(100vh - 100px);
          overflow-y: auto;
          background: var(--panel-bg);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          border: var(--panel-border);
          border-radius: 4px;
          padding: 16px;
        }

        .filter-panel__heading {
          font-family: var(--font-primary);
          font-size: var(--text-sm);
          color: var(--color-text-muted);
          letter-spacing: 0.15em;
          text-transform: uppercase;
          margin: 0 0 12px;
          font-weight: 400;
        }

        .filter-panel__section {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .filter-panel__section-label {
          font-family: var(--font-primary);
          font-size: var(--text-xs);
          color: var(--color-text-ghost);
          letter-spacing: 0.15em;
          text-transform: uppercase;
          margin-bottom: 4px;
        }

        .filter-panel__divider {
          height: 1px;
          background: var(--color-border-dim);
          margin: 12px 0;
        }

        .filter-panel__input {
          width: 100%;
          background: var(--color-surface-1);
          border: 1px solid var(--color-border-dim);
          color: var(--color-text-base);
          font-family: var(--font-primary);
          font-size: var(--text-sm);
          padding: 6px 8px;
          outline: none;
        }

        .filter-panel__input:focus {
          border-color: var(--color-border-bright);
        }

        .filter-panel__input::placeholder {
          color: var(--color-text-ghost);
        }

        .filter-panel__pills {
          display: flex;
          flex-wrap: wrap;
          gap: 4px;
          margin-top: 4px;
        }

        .filter-panel__pill {
          background: none;
          border: 1px solid var(--color-border-dim);
          color: var(--color-text-dim);
          font-family: var(--font-primary);
          font-size: var(--text-xs);
          padding: 2px 8px;
          cursor: pointer;
          letter-spacing: 0.1em;
          transition:
            color var(--duration-instant) ease,
            border-color var(--duration-instant) ease;
        }

        .filter-panel__pill:hover {
          color: var(--color-text-star);
          border-color: var(--color-border-bright);
        }

        .filter-panel__pill--active {
          color: var(--color-text-star);
          border-color: var(--color-text-star);
        }

        .filter-panel__range-inputs {
          display: flex;
          gap: 8px;
        }

        .filter-panel__range-field {
          display: flex;
          align-items: center;
          gap: 4px;
          flex: 1;
        }

        .filter-panel__range-label {
          font-family: var(--font-primary);
          font-size: var(--text-xs);
          color: var(--color-text-ghost);
          letter-spacing: 0.1em;
          min-width: 30px;
        }

        .filter-panel__range-input {
          width: 100%;
          background: var(--color-surface-1);
          border: 1px solid var(--color-border-dim);
          color: var(--color-text-base);
          font-family: var(--font-mono);
          font-size: var(--text-sm);
          padding: 4px 6px;
          outline: none;
        }

        .filter-panel__range-input:focus {
          border-color: var(--color-border-bright);
        }

        .filter-panel__range-unit {
          font-family: var(--font-mono);
          font-size: var(--text-xs);
          color: var(--color-text-muted);
        }

        .filter-panel__toggle {
          display: flex;
          align-items: center;
          gap: 8px;
          cursor: pointer;
          padding: 2px 0;
        }

        .filter-panel__checkbox {
          position: absolute;
          opacity: 0;
          width: 0;
          height: 0;
        }

        .filter-panel__custom-check {
          display: inline-block;
          width: 12px;
          height: 12px;
          border: 1px solid var(--color-border-bright);
          flex-shrink: 0;
          position: relative;
        }

        .filter-panel__checkbox:checked + .filter-panel__custom-check {
          background: var(--color-text-star);
          border-color: var(--color-text-star);
        }

        .filter-panel__checkbox:checked + .filter-panel__custom-check::after {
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

        .filter-panel__toggle-label {
          font-family: var(--font-primary);
          font-size: var(--text-sm);
          color: var(--color-text-base);
          letter-spacing: 0.05em;
        }

        .filter-panel__actions {
          display: flex;
          flex-direction: column;
          gap: 8px;
          margin-top: 16px;
        }

        @media (prefers-reduced-motion: reduce) {
          .filter-trigger,
          .filter-panel__pill {
            transition: none;
          }
        }
      `}</style>
    </>
  )
}
