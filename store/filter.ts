/**
 * Filter State Store
 * Source: docs/05-data-model.md (E-6 FilterState)
 *
 * WHY Zustand: The filter state drives visibility of 15k+ objects.
 * Zustand provides direct access outside React (for the render loop)
 * and minimal subscription overhead.
 */

import { create } from "zustand";

import { classifyOrbitalRegime } from "@/utils/orbital-math";

import type { FilterState, SatelliteRecord } from "@/types";

export const DEFAULT_FILTER_STATE: FilterState = {
  showPayloads: true,
  showRocketBodies: true,
  showDebris: true,
  countries: new Set(),
  altitudeMin_km: 0,
  altitudeMax_km: 40_000,
  showLEO: true,
  showMEO: true,
  showGEO: true,
  showHEO: true,
  showOperational: true,
  showNonOperational: true,
  showPartiallyOperational: true,
  showUnknownStatus: true,
  launchYearMin: 1957,
  launchYearMax: new Date().getFullYear(),
};

/**
 * Evaluates whether a single satellite record passes all active filters.
 */
export function objectPassesFilter(
  record: SatelliteRecord,
  filter: FilterState,
): boolean {
  /* Object type check */
  if (record.type === "PAYLOAD" && !filter.showPayloads) return false;
  if (record.type === "ROCKET_BODY" && !filter.showRocketBodies) return false;
  if (record.type === "DEBRIS" && !filter.showDebris) return false;

  /* Country check — empty means show all */
  if (filter.countries.size > 0 && !filter.countries.has(record.country)) {
    return false;
  }

  /* Altitude check — use propagated altitude or TLE-derived perigee as fallback */
  const alt_km =
    record.propagatedState?.altitude_km ?? record.elements.perigee_km;
  if (alt_km < filter.altitudeMin_km || alt_km > filter.altitudeMax_km) {
    return false;
  }

  /* Orbital regime check */
  const regime = classifyOrbitalRegime(alt_km, record.elements.eccentricity);
  if (regime === "LEO" && !filter.showLEO) return false;
  if (regime === "MEO" && !filter.showMEO) return false;
  if (regime === "GEO" && !filter.showGEO) return false;
  if (regime === "HEO" && !filter.showHEO) return false;

  /* Operational status check */
  if (record.operationalStatus === "OPERATIONAL" && !filter.showOperational)
    return false;
  if (
    record.operationalStatus === "NON-OPERATIONAL" &&
    !filter.showNonOperational
  )
    return false;
  if (
    record.operationalStatus === "PARTIALLY_OPERATIONAL" &&
    !filter.showPartiallyOperational
  )
    return false;
  if (
    record.operationalStatus === "STANDBY" &&
    !filter.showPartiallyOperational
  )
    return false;
  if (record.operationalStatus === "UNKNOWN" && !filter.showUnknownStatus)
    return false;

  /* Launch year check */
  if (
    record.launchYear < filter.launchYearMin ||
    record.launchYear > filter.launchYearMax
  ) {
    return false;
  }

  return true;
}

/**
 * Applies the current filter to the entire catalog, setting isVisible flags.
 * Runs in place — mutates the SatelliteRecord[] for O(n) performance.
 */
export function applyFilters(
  catalog: SatelliteRecord[],
  filter: FilterState,
): number {
  let visibleCount = 0;
  for (const record of catalog) {
    record.isVisible = objectPassesFilter(record, filter);
    if (record.isVisible) visibleCount++;
  }
  return visibleCount;
}

/* ─────────────────────────────────────────────────────────────────── */

type FilterActions = {
  setFilter: (partial: Partial<FilterState>) => void;
  addCountry: (country: string) => void;
  removeCountry: (country: string) => void;
  clearCountries: () => void;
  setAltitudeRange: (min_km: number, max_km: number) => void;
  setLaunchYearRange: (min: number, max: number) => void;
  resetAll: () => void;
};

export type FilterStore = FilterState & FilterActions;

export const useFilterStore = create<FilterStore>((set) => ({
  ...DEFAULT_FILTER_STATE,

  setFilter: (partial: Partial<FilterState>) => {
    set((state) => ({ ...state, ...partial }));
  },

  addCountry: (country: string) => {
    set((state) => {
      const next = new Set(state.countries);
      next.add(country);
      return { countries: next };
    });
  },

  removeCountry: (country: string) => {
    set((state) => {
      const next = new Set(state.countries);
      next.delete(country);
      return { countries: next };
    });
  },

  clearCountries: () => {
    set({ countries: new Set() });
  },

  setAltitudeRange: (min_km: number, max_km: number) => {
    set({ altitudeMin_km: min_km, altitudeMax_km: max_km });
  },

  setLaunchYearRange: (min: number, max: number) => {
    set({ launchYearMin: min, launchYearMax: max });
  },

  resetAll: () => {
    set({ ...DEFAULT_FILTER_STATE });
  },
}));
