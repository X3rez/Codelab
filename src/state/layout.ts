import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { preferences } from '@/core/storage/preferences';

export type PanelId = 'editor' | 'console' | 'preview';
export type MobileView = 'files' | PanelId;
export type ViewportPreset = 'fit' | 'desktop' | 'tablet' | 'mobile' | 'custom';

export const VIEWPORTS: Record<Exclude<ViewportPreset, 'fit' | 'custom'>, { width: number; height: number }> = {
  desktop: { width: 1280, height: 800 },
  tablet: { width: 820, height: 1180 },
  mobile: { width: 390, height: 844 },
};

interface LayoutStore {
  sidebar: boolean;
  sidebarView: 'files' | 'snippets';
  preview: boolean;
  /** Where results appear in relation to the editor. */
  output: 'right' | 'bottom';
  maximized: PanelId | null;
  consoleTab: 'console' | 'problems' | 'compiled';
  mobileView: MobileView;
  viewport: ViewportPreset;
  customViewport: { width: number; height: number };
  /** Panel sizes by group, as percentages. */
  sizes: Record<string, Record<string, number>>;
  set(changes: Partial<Omit<LayoutStore, 'set' | 'toggleMaximized' | 'saveSizes'>>): void;
  toggleMaximized(panel: PanelId): void;
  saveSizes(group: string, sizes: Record<string, number>): void;
}

export const useLayout = create<LayoutStore>()(
  persist(
    (set) => ({
      sidebar: true,
      sidebarView: 'files',
      preview: true,
      output: 'right',
      maximized: null,
      consoleTab: 'console',
      mobileView: 'editor',
      viewport: 'fit',
      customViewport: { width: 600, height: 600 },
      sizes: {},
      set: (changes) => set(changes),
      toggleMaximized: (panel) => set((state) => ({ maximized: state.maximized === panel ? null : panel })),
      saveSizes: (group, sizes) => set((state) => ({ sizes: { ...state.sizes, [group]: sizes } })),
    }),
    {
      name: 'codelab:layout',
      version: 1,
      storage: createJSONStorage(() => preferences),
      partialize: ({ sidebar, sidebarView, preview, output, viewport, customViewport, sizes }) => ({ sidebar, sidebarView, preview, output, viewport, customViewport, sizes }),
    },
  ),
);
