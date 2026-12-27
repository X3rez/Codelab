import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { preferences } from '@/core/storage/preferences';

export interface Settings {
  theme: string;
  fontSize: number;
  fontFamily: string;
  tabSize: number;
  wordWrap: boolean;
  minimap: boolean;
  suggestions: boolean;
  autoSave: boolean;
  autoRun: boolean;
  /** Seconds; 0 means no limit. */
  maxSeconds: number;
  blockOnTypeErrors: boolean;
  animations: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'codelab-dark',
  fontSize: 14,
  fontFamily: 'JetBrains Mono',
  tabSize: 2,
  wordWrap: false,
  minimap: false,
  suggestions: true,
  autoSave: true,
  autoRun: false,
  maxSeconds: 30,
  blockOnTypeErrors: false,
  animations: true,
};

export const FONT_FAMILIES = ['JetBrains Mono', 'Fira Code', 'Source Code Pro', 'System monospace'] as const;

export const fontStack = (family: string): string =>
  family === 'System monospace' ? 'ui-monospace, Consolas, Menlo, monospace' : `"${family} Variable", ui-monospace, Consolas, monospace`;

interface SettingsStore extends Settings {
  update(changes: Partial<Settings>): void;
  reset(): void;
}

export const useSettings = create<SettingsStore>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      update: (changes) => set(changes),
      reset: () => set(DEFAULT_SETTINGS),
    }),
    { name: 'codelab:settings', version: 1, storage: createJSONStorage(() => preferences) },
  ),
);
