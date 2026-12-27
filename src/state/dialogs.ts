import { create } from 'zustand';

export type DialogId = 'projects' | 'templates';

export const useDialogs = create<{ open: DialogId | null }>()(() => ({ open: null }));
export const openDialog = (open: DialogId | null): void => useDialogs.setState({ open });
