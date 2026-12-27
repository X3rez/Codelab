import { create } from 'zustand';

export interface Notice {
  id: number;
  kind: 'info' | 'error';
  message: string;
}

interface NoticeStore {
  notices: Notice[];
  dismiss(id: number): void;
}

export const useNotices = create<NoticeStore>((set) => ({
  notices: [],
  dismiss: (id) => set((state) => ({ notices: state.notices.filter((n) => n.id !== id) })),
}));

let nextId = 0;

/** Shows a short message in the corner. Errors stay longer because they usually need a reaction. */
export function notify(message: string, kind: Notice['kind'] = 'info'): void {
  const id = nextId++;
  useNotices.setState((state) => ({ notices: [...state.notices.slice(-2), { id, kind, message }] }));
  setTimeout(() => useNotices.getState().dismiss(id), kind === 'error' ? 7000 : 3000);
}

export const errorMessage = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** Does something started by the user and shows its problem, if any, instead of losing it. */
export function attemptAsync(action: () => unknown): void {
  void (async () => action())().catch((error: unknown) => notify(errorMessage(error), 'error'));
}
