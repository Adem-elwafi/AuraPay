import { beforeEach, describe, expect, it } from 'vitest';
import { useUiStore } from '../index';

const state = () => useUiStore.getState();

const defaults = {
  quickActionOpen: false,
  quickActionMode: 'p2p',
  syncDrawerOpen: false,
  commandPaletteOpen: false,
  sidebarExpanded: false,
  mobileSidebarOpen: false,
};

describe('useUiStore', () => {
  beforeEach(() => state().resetUiStore());

  it('starts with the documented defaults', () => {
    expect(useUiStore.getInitialState()).toMatchObject(defaults);
    expect(state()).toMatchObject(defaults);
  });

  it('opens and closes the quick action, keeping the mode unless one is passed', () => {
    state().openQuickAction();
    expect(state()).toMatchObject({ quickActionOpen: true, quickActionMode: 'p2p' });

    state().openQuickAction('expense');
    expect(state().quickActionMode).toBe('expense');

    state().closeQuickAction();
    expect(state()).toMatchObject({ quickActionOpen: false, quickActionMode: 'expense' });

    state().openQuickAction();
    expect(state().quickActionMode).toBe('expense');
  });

  it('sets the quick action mode without opening it', () => {
    state().setQuickActionMode('deposit');
    expect(state()).toMatchObject({ quickActionOpen: false, quickActionMode: 'deposit' });
  });

  it('controls the sync drawer', () => {
    state().openSyncDrawer();
    expect(state().syncDrawerOpen).toBe(true);
    state().closeSyncDrawer();
    expect(state().syncDrawerOpen).toBe(false);
    state().setSyncDrawerOpen(true);
    expect(state().syncDrawerOpen).toBe(true);
    state().setSyncDrawerOpen(false);
    expect(state().syncDrawerOpen).toBe(false);
  });

  it('controls the command palette', () => {
    state().openCommandPalette();
    expect(state().commandPaletteOpen).toBe(true);
    state().closeCommandPalette();
    expect(state().commandPaletteOpen).toBe(false);
    state().toggleCommandPalette();
    expect(state().commandPaletteOpen).toBe(true);
    state().toggleCommandPalette();
    expect(state().commandPaletteOpen).toBe(false);
  });

  it('controls the desktop and mobile sidebars', () => {
    state().setSidebarExpanded(true);
    expect(state().sidebarExpanded).toBe(true);
    state().toggleSidebarExpanded();
    expect(state().sidebarExpanded).toBe(false);
    state().toggleSidebarExpanded();
    expect(state().sidebarExpanded).toBe(true);
    state().setMobileSidebarOpen(true);
    expect(state().mobileSidebarOpen).toBe(true);
    state().setMobileSidebarOpen(false);
    expect(state().mobileSidebarOpen).toBe(false);
  });

  it('resetUiStore restores every default', () => {
    state().openQuickAction('deposit');
    state().openSyncDrawer();
    state().openCommandPalette();
    state().setSidebarExpanded(true);
    state().setMobileSidebarOpen(true);

    state().resetUiStore();

    expect(state()).toMatchObject(defaults);
  });
});
