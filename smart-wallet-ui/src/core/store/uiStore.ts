import { create } from 'zustand';

export type QuickActionMode = 'expense' | 'deposit' | 'p2p';

export interface UiState {
  quickActionOpen: boolean;
  quickActionMode: QuickActionMode;
  syncDrawerOpen: boolean;
  commandPaletteOpen: boolean;
  sidebarExpanded: boolean;
  mobileSidebarOpen: boolean;
}

export interface UiActions {
  openQuickAction: (mode?: QuickActionMode) => void;
  closeQuickAction: () => void;
  setQuickActionMode: (mode: QuickActionMode) => void;
  openSyncDrawer: () => void;
  closeSyncDrawer: () => void;
  setSyncDrawerOpen: (open: boolean) => void;
  openCommandPalette: () => void;
  closeCommandPalette: () => void;
  toggleCommandPalette: () => void;
  setSidebarExpanded: (expanded: boolean) => void;
  toggleSidebarExpanded: () => void;
  setMobileSidebarOpen: (open: boolean) => void;
  resetUiStore: () => void;
}

export type UiStore = UiState & UiActions;

const initialState: UiState = {
  quickActionOpen: false,
  quickActionMode: 'p2p',
  syncDrawerOpen: false,
  commandPaletteOpen: false,
  sidebarExpanded: false,
  mobileSidebarOpen: false,
};

export const useUiStore = create<UiStore>()((set) => ({
  ...initialState,

  openQuickAction: (mode) =>
    set((state) => ({ quickActionOpen: true, quickActionMode: mode ?? state.quickActionMode })),
  closeQuickAction: () => set({ quickActionOpen: false }),
  setQuickActionMode: (mode) => set({ quickActionMode: mode }),

  openSyncDrawer: () => set({ syncDrawerOpen: true }),
  closeSyncDrawer: () => set({ syncDrawerOpen: false }),
  setSyncDrawerOpen: (open) => set({ syncDrawerOpen: open }),

  openCommandPalette: () => set({ commandPaletteOpen: true }),
  closeCommandPalette: () => set({ commandPaletteOpen: false }),
  toggleCommandPalette: () => set((state) => ({ commandPaletteOpen: !state.commandPaletteOpen })),

  setSidebarExpanded: (expanded) => set({ sidebarExpanded: expanded }),
  toggleSidebarExpanded: () => set((state) => ({ sidebarExpanded: !state.sidebarExpanded })),
  setMobileSidebarOpen: (open) => set({ mobileSidebarOpen: open }),

  resetUiStore: () => set(initialState),
}));
