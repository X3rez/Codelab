import { create } from 'zustand';
import type { ConsoleLevel, ConsoleMessage } from '@/core/console/protocol';
import type { SourceLocation, StackFrame } from '@/core/execution/stack';
import type { Diagnostic } from '@/core/toolchain/types';

export interface ConsoleEntry {
  id: number;
  level: ConsoleLevel;
  /** Output from user code, an error found before running, or a message from CodeLab itself. */
  content:
    | { type: 'message'; message: ConsoleMessage; frames: StackFrame[] }
    | { type: 'diagnostic'; diagnostic: Diagnostic }
    | { type: 'system'; text: string };
  location: SourceLocation | null;
}

export type ConsoleFilter = 'all' | ConsoleLevel;

/** Old entries are dropped beyond this point, so long sessions keep a stable memory use. */
export const MAX_ENTRIES = 5000;

interface ConsoleStore {
  entries: ConsoleEntry[];
  filter: ConsoleFilter;
  search: string;
}

export const useConsole = create<ConsoleStore>()(() => ({ entries: [], filter: 'all', search: '' }));

let nextId = 0;
let queue: ConsoleEntry[] = [];
let scheduled = false;

function flush(): void {
  scheduled = false;
  if (!queue.length) return;
  const added = queue;
  queue = [];
  useConsole.setState((state) => ({ entries: [...state.entries, ...added].slice(-MAX_ENTRIES) }));
}

/** Collects entries and renders them together, at most once per 32 ms. */
export function appendEntry(entry: Omit<ConsoleEntry, 'id'>): void {
  queue.push({ id: nextId++, ...entry });
  if (scheduled) return;
  scheduled = true;
  setTimeout(flush, queue.length === 1 ? 0 : 32);
}

export function clearConsole(): void {
  queue = [];
  useConsole.setState({ entries: [] });
}
