/**
 * Panel coordination store — ensures only one right-side panel
 * (Filter or Layer) is expanded at a time. Prevents visual overlap
 * in the top-right corner.
 *
 * WHY a store: FilterPanel and LayerPanel are sibling components
 * with no parent-child relationship. A shared store is the simplest
 * way to coordinate their open/close state without prop drilling.
 */

import { create } from 'zustand'

type ActiveRightPanel = 'filter' | 'layer' | null

type PanelCoordState = {
  activeRightPanel: ActiveRightPanel
  openPanel: (panel: 'filter' | 'layer') => void
  closePanel: () => void
  togglePanel: (panel: 'filter' | 'layer') => void
}

export const usePanelCoordStore = create<PanelCoordState>(set => ({
  activeRightPanel: null,

  openPanel: (panel: 'filter' | 'layer') => {
    set({ activeRightPanel: panel })
  },

  closePanel: () => {
    set({ activeRightPanel: null })
  },

  togglePanel: (panel: 'filter' | 'layer') => {
    set(state => ({
      activeRightPanel: state.activeRightPanel === panel ? null : panel,
    }))
  },
}))
