import type { ProjectMode } from '../toolchain/types';
import type { VfsNodes } from '../vfs/vfs';

export interface Project {
  id: string;
  name: string;
  mode: ProjectMode;
  createdAt: number;
  updatedAt: number;
  openedAt: number;
  allowNetwork: boolean;
  /** File that Run always starts from. When null, Run uses the file being edited. */
  entryId: string | null;
  openTabs: string[];
  activeId: string | null;
  nodes: VfsNodes;
}

/** File contents by node id. Stored apart from the project so saving one file stays cheap. */
export type FileContents = Record<string, string>;

export interface ProjectSeed {
  name: string;
  mode: ProjectMode;
  files: { path: string; content: string }[];
  /** Path of the file to open first. Defaults to the first script, or the first file. */
  open?: string;
  /** Folders (ending in "/") and files in display order. Restores empty folders too. */
  order?: string[];
  /** Path of the file Run always starts from. */
  entry?: string;
}
