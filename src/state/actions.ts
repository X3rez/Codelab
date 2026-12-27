import type { EditorEngine } from '@/editor/engine';
import type { SourceLocation } from '@/core/execution/stack';
import { findByPath } from '@/core/vfs/vfs';
import { useLayout } from './layout';
import { errorMessage, notify } from './notices';
import { openFile, saveAll, useWorkspace } from './workspace';

let engine: EditorEngine | null = null;

export const setEngine = (next: EditorEngine | null): void => {
  engine = next;
};
export const getEngine = (): EditorEngine | null => engine;

export function save(): void {
  saveAll().catch((error: unknown) => notify(errorMessage(error), 'error'));
}

/** Runs a file operation and shows its problem, if any, instead of throwing. */
export function attempt(action: () => void): boolean {
  try {
    action();
    return true;
  } catch (error) {
    notify(errorMessage(error), 'error');
    return false;
  }
}

/** Opens the file of a console message or problem at its line. */
export function goTo({ path, line, column }: SourceLocation): void {
  const { project } = useWorkspace.getState();
  const node = project && findByPath(project.nodes, path);
  if (!node) return;
  useLayout.getState().set({ mobileView: 'editor', maximized: null });
  openFile(node.id);
  requestAnimationFrame(() => engine?.reveal({ line, column }));
}
