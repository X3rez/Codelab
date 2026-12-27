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

interface LayoutValues {
  sidebar: boolean;
  sidebarView: 'files' | 'snippets';
  preview: boolean;
  /** Where results appear in relation to the editor. */
  output: 'right' | 'bottom';
  maximized: PanelId | null;
  /** Only code and results: no bars and no sidebar. */
  focus: boolean;
  consoleTab: 'console' | 'problems' | 'compiled';
  mobileView: MobileView;
  viewport: ViewportPreset;
  customViewport: { width: number; height: number };
  /** Panel sizes by group, as percentages. */
  sizes: Record<string, Record<string, number>>;
  /** Goes up when the layout is restored, so mounted panels return to their first size. */
  resets: number;
}

interface LayoutStore extends LayoutValues {
  set(changes: Partial<LayoutValues>): void;
  toggleMaximized(panel: PanelId): void;
  toggleFocus(): void;
  reset(): void;
  saveSizes(group: string, sizes: Record<string, number>): void;
}

const DEFAULT_LAYOUT: LayoutValues = {
  sidebar: true,
  sidebarView: 'files',
  preview: true,
  output: 'right',
  maximized: null,
  focus: false,
  consoleTab: 'console',
  mobileView: 'editor',
  viewport: 'fit',
  customViewport: { width: 600, height: 600 },
  sizes: {},
  resets: 0,
};

export const useLayout = create<LayoutStore>()(
  persist(
    (set) => ({
      ...DEFAULT_LAYOUT,
      set: (changes) => set(changes),
      toggleMaximized: (panel) => set((state) => ({ maximized: state.maximized === panel ? null : panel })),
      toggleFocus: () => set((state) => ({ focus: !state.focus, maximized: null })),
      reset: () => set((state) => ({ ...DEFAULT_LAYOUT, resets: state.resets + 1 })),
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
