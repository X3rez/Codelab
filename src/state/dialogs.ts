import { create } from 'zustand';

export type DialogId = 'projects' | 'templates' | 'settings' | 'palette';
/** Steps of the command palette. Every step after `commands` asks for the detail of one command. */
export type PalettePage = 'commands' | 'new-project' | 'open-project' | 'go-to-file' | 'theme' | 'language' | 'snippet' | 'new-file' | 'new-folder' | 'rename-project';

interface DialogStore {
  open: DialogId | null;
  page: PalettePage;
}

export const useDialogs = create<DialogStore>()(() => ({ open: null, page: 'commands' }));
export const openDialog = (open: DialogId | null): void => useDialogs.setState({ open, page: 'commands' });
export const openPalette = (page: PalettePage = 'commands'): void => useDialogs.setState({ open: 'palette', page });
