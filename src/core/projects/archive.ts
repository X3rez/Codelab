import { strToU8, unzipSync, zipSync } from 'fflate';
import { extensionOf, supportedExtensions } from '../languages/registry';
import type { ProjectMode } from '../toolchain/types';
import { childrenOf, createFileAtPath, LIMITS, listFiles, pathOf, VfsError, type VfsNodes } from '../vfs/vfs';
import type { FileContents, Project, ProjectSeed } from './types';

/** Keeps what the files alone cannot tell: the mode, the order and empty folders. */
const MANIFEST = '.codelab.json';
export const MAX_ZIP_BYTES = 20 * 1024 * 1024;
const MAX_ENTRIES = 5000;

interface Manifest {
  format: 1;
  name: string;
  mode: ProjectMode;
  entry?: string;
  /** Every folder and file, in the order the explorer shows them. Folders end with "/". */
  order: string[];
}

export function exportProject(project: Project, contents: FileContents): Uint8Array<ArrayBuffer> {
  const { nodes } = project;
  const order: string[] = [];
  const walk = (parentId: string | null) => {
    for (const node of childrenOf(nodes, parentId)) {
      order.push(pathOf(nodes, node.id) + (node.kind === 'folder' ? '/' : ''));
      if (node.kind === 'folder') walk(node.id);
    }
  };
  walk(null);
  const manifest: Manifest = { format: 1, name: project.name, mode: project.mode, order, ...(project.entryId && { entry: pathOf(nodes, project.entryId) }) };
  const files: Record<string, Uint8Array> = { [MANIFEST]: strToU8(JSON.stringify(manifest, null, 2)) };
  for (const file of listFiles(nodes)) files[pathOf(nodes, file.id)] = strToU8(contents[file.id] ?? '');
  return zipSync(files, { level: 6 });
}

/** "My project: v2" -> "My project- v2.zip" */
export const archiveName = (name: string): string => `${name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').trim() || 'project'}.zip`;

const isSafePath = (path: string) => !path.startsWith('/') && !/^[a-z]:/i.test(path) && !path.split('/').some((part) => part === '..' || part === '.' || part === '');
const isClutter = (path: string) => path.split('/').some((part) => part === 'node_modules' || part === '__MACOSX' || (/^\.[^.]/.test(part) && part !== MANIFEST));

export interface ImportedProject {
  seed: ProjectSeed;
  /** Files left out because CodeLab cannot edit them or their path is not valid. */
  skipped: string[];
}

/**
 * Reads a ZIP made by CodeLab or any ZIP with supported files. Sizes are checked from the ZIP's
 * directory before anything is decompressed, so a small file cannot expand without limit.
 */
export function importProject(zip: Uint8Array, fallbackName: string): ImportedProject {
  if (zip.byteLength > MAX_ZIP_BYTES) throw new VfsError('The ZIP file is larger than 20 MB.');
  const skipped: string[] = [];
  let entries = 0;
  let accepted = 0;
  let total = 0;
  let unpacked: Record<string, Uint8Array>;
  try {
    unpacked = unzipSync(zip, {
      filter({ name, originalSize }) {
        if (++entries > MAX_ENTRIES) throw new VfsError('The ZIP has too many files.');
        const path = name.replaceAll('\\', '/');
        if (path.endsWith('/') || isClutter(path)) return false;
        const isManifest = path.split('/').at(-1) === MANIFEST;
        if (!isSafePath(path) || (!isManifest && !supportedExtensions().includes(extensionOf(path))) || originalSize > LIMITS.fileBytes) {
          skipped.push(name);
          return false;
        }
        total += originalSize;
        if (total > LIMITS.projectBytes) throw new VfsError('The project is larger than 10 MB.');
        if (++accepted > LIMITS.files + 1) throw new VfsError(`The project has more than ${LIMITS.files} files.`);
        return true;
      },
    });
  } catch (error) {
    if (error instanceof VfsError) throw error;
    throw new VfsError('That file is not a valid ZIP.');
  }

  let files = new Map<string, string>();
  for (const [name, bytes] of Object.entries(unpacked)) {
    try {
      files.set(name.replaceAll('\\', '/'), new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    } catch {
      skipped.push(name);
    }
  }
  files = withoutSharedFolder(files);
  const manifest = readManifest(files.get(MANIFEST));
  files.delete(MANIFEST);
  if (!files.size && !manifest) throw new VfsError(`The ZIP has no files CodeLab can open (${supportedExtensions().map((e) => `.${e}`).join(', ')}).`);

  const position = new Map(manifest?.order.map((path, index) => [path, index]));
  const paths = [...files.keys()].sort((a, b) => (position.get(a) ?? Infinity) - (position.get(b) ?? Infinity) || a.localeCompare(b));
  // Creating each file here finds the ones that would clash, such as "Readme.md" and "README.md".
  let nodes: VfsNodes = {};
  const usable = paths.filter((path) => {
    try {
      nodes = createFileAtPath(nodes, path).nodes;
      return true;
    } catch {
      skipped.push(path);
      return false;
    }
  });
  const modes: ProjectMode = usable.some((path) => path.endsWith('.html')) ? 'web' : usable.some((path) => path.endsWith('.ts')) ? 'typescript' : 'javascript';
  return {
    skipped,
    seed: {
      name: (manifest?.name || fallbackName).slice(0, 80),
      mode: manifest?.mode ?? modes,
      files: usable.map((path) => ({ path, content: files.get(path) ?? '' })),
      ...(manifest && { order: manifest.order, entry: manifest.entry }),
    },
  };
}

/** Many tools wrap everything in one folder named after the project. */
function withoutSharedFolder(files: Map<string, string>): Map<string, string> {
  const folders = new Set([...files.keys()].map((path) => (path.includes('/') ? path.slice(0, path.indexOf('/') + 1) : '')));
  const [folder] = folders;
  if (files.has(MANIFEST) || folders.size !== 1 || !folder) return files;
  return new Map([...files].map(([path, content]) => [path.slice(folder.length), content]));
}

function readManifest(text: string | undefined): Manifest | null {
  if (!text) return null;
  try {
    const data = JSON.parse(text) as Partial<Record<keyof Manifest, unknown>> | null;
    if (data?.format !== 1 || typeof data.name !== 'string' || !['javascript', 'typescript', 'web'].includes(data.mode as string)) return null;
    if (!Array.isArray(data.order)) return null;
    return {
      format: 1,
      name: data.name,
      mode: data.mode as ProjectMode,
      order: data.order.filter((path): path is string => typeof path === 'string' && isSafePath(path.replace(/\/$/, ''))).slice(0, 1000),
      ...(typeof data.entry === 'string' && { entry: data.entry }),
    };
  } catch {
    return null;
  }
}
