import { extensionOf, supportedExtensions } from '../languages/registry';

export interface VfsNode {
  id: string;
  parentId: string | null;
  name: string;
  kind: 'file' | 'folder';
  order: number;
}

/** Nodes are flat and paths are derived, so moving a folder never touches its children. */
export type VfsNodes = Readonly<Record<string, VfsNode>>;

export const LIMITS = {
  fileBytes: 1024 * 1024,
  projectBytes: 10 * 1024 * 1024,
  files: 200,
  nameLength: 80,
  depth: 8,
} as const;

export class VfsError extends Error {
  override name = 'VfsError';
}

export const createId = (): string => crypto.randomUUID();

const INVALID_CHARS = /[\\/:*?"<>|\u0000-\u001f]/;

export function childrenOf(nodes: VfsNodes, parentId: string | null): VfsNode[] {
  return Object.values(nodes)
    .filter((node) => node.parentId === parentId)
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
}

export function pathOf(nodes: VfsNodes, id: string): string {
  const parts: string[] = [];
  for (let node = nodes[id]; node; node = node.parentId ? nodes[node.parentId] : undefined) parts.unshift(node.name);
  return parts.join('/');
}

export function findByPath(nodes: VfsNodes, path: string): VfsNode | undefined {
  let parentId: string | null = null;
  let found: VfsNode | undefined;
  for (const part of path.split('/').filter(Boolean)) {
    found = Object.values(nodes).find((node) => node.parentId === parentId && node.name === part);
    if (!found) return undefined;
    parentId = found.id;
  }
  return found;
}

/** Depth-first list of files, in the order the explorer shows them. */
export function listFiles(nodes: VfsNodes, parentId: string | null = null): VfsNode[] {
  return childrenOf(nodes, parentId).flatMap((node) => (node.kind === 'file' ? [node] : listFiles(nodes, node.id)));
}

export function descendantsOf(nodes: VfsNodes, id: string): string[] {
  return [id, ...childrenOf(nodes, id).flatMap((child) => descendantsOf(nodes, child.id))];
}

/** Returns the reason a name is not acceptable, or null when it is fine. */
export function nameProblem(
  nodes: VfsNodes,
  parentId: string | null,
  name: string,
  kind: VfsNode['kind'],
  ignoreId?: string,
): string | null {
  if (!name.trim() || name !== name.trim()) return 'Enter a name without spaces at the start or end.';
  if (name.startsWith('.')) return 'Names cannot start with a dot.';
  if (name.length > LIMITS.nameLength) return `Names can have up to ${LIMITS.nameLength} characters.`;
  if (INVALID_CHARS.test(name)) return 'That name contains characters that are not allowed.';
  if (kind === 'file' && !supportedExtensions().includes(extensionOf(name))) {
    return `Use one of these extensions: ${supportedExtensions().map((e) => `.${e}`).join(', ')}.`;
  }
  const taken = childrenOf(nodes, parentId).some((n) => n.id !== ignoreId && n.name.toLowerCase() === name.toLowerCase());
  return taken ? `"${name}" already exists here.` : null;
}

function assertName(...args: Parameters<typeof nameProblem>): void {
  const problem = nameProblem(...args);
  if (problem) throw new VfsError(problem);
}

function depthOf(nodes: VfsNodes, id: string | null): number {
  let depth = 0;
  for (let current = id; current; current = nodes[current]?.parentId ?? null) depth++;
  return depth;
}

function nextOrder(nodes: VfsNodes, parentId: string | null): number {
  return childrenOf(nodes, parentId).reduce((max, node) => Math.max(max, node.order + 1), 0);
}

export function createNode(
  nodes: VfsNodes,
  input: { parentId: string | null; name: string; kind: VfsNode['kind']; id?: string },
): { nodes: VfsNodes; node: VfsNode } {
  if (input.parentId && nodes[input.parentId]?.kind !== 'folder') throw new VfsError('The destination folder no longer exists.');
  assertName(nodes, input.parentId, input.name, input.kind);
  if (depthOf(nodes, input.parentId) >= LIMITS.depth) throw new VfsError(`Folders can be nested up to ${LIMITS.depth} levels.`);
  if (input.kind === 'file' && listFiles(nodes).length >= LIMITS.files) {
    throw new VfsError(`A project can have up to ${LIMITS.files} files.`);
  }
  const node: VfsNode = {
    id: input.id ?? createId(),
    parentId: input.parentId,
    name: input.name,
    kind: input.kind,
    order: nextOrder(nodes, input.parentId),
  };
  return { nodes: { ...nodes, [node.id]: node }, node };
}

/** Creates a folder and its parents, or finds the ones that exist. */
export function createFolderAtPath(nodes: VfsNodes, path: string): { nodes: VfsNodes; id: string | null } {
  const parts = path.split('/').filter(Boolean);
  let parentId: string | null = null;
  let current = nodes;
  for (const part of parts) {
    const existing: VfsNode | undefined = childrenOf(current, parentId).find((n) => n.name === part && n.kind === 'folder');
    if (existing) {
      parentId = existing.id;
    } else {
      const created = createNode(current, { parentId, name: part, kind: 'folder' });
      current = created.nodes;
      parentId = created.node.id;
    }
  }
  return { nodes: current, id: parentId };
}

/** Creates a file and any folder its path needs. */
export function createFileAtPath(nodes: VfsNodes, path: string): { nodes: VfsNodes; node: VfsNode } {
  const parts = path.split('/').filter(Boolean);
  const name = parts.pop();
  if (!name) throw new VfsError('The file path is empty.');
  const folder = createFolderAtPath(nodes, parts.join('/'));
  return createNode(folder.nodes, { parentId: folder.id, name, kind: 'file' });
}

export function renameNode(nodes: VfsNodes, id: string, name: string): VfsNodes {
  const node = nodes[id];
  if (!node) throw new VfsError('That item no longer exists.');
  assertName(nodes, node.parentId, name, node.kind, id);
  return { ...nodes, [id]: { ...node, name } };
}

export function removeNode(nodes: VfsNodes, id: string): { nodes: VfsNodes; removed: string[] } {
  const removed = descendantsOf(nodes, id);
  const next: Record<string, VfsNode> = { ...nodes };
  for (const key of removed) delete next[key];
  return { nodes: next, removed };
}

/** "app.js" -> "app copy.js", "app copy 2.js", … */
export function uniqueName(nodes: VfsNodes, parentId: string | null, name: string): string {
  const taken = new Set(childrenOf(nodes, parentId).map((n) => n.name.toLowerCase()));
  const extension = extensionOf(name);
  const base = extension ? name.slice(0, -extension.length - 1) : name;
  for (let i = 1; ; i++) {
    const candidate = `${base} copy${i > 1 ? ` ${i}` : ''}${extension ? `.${extension}` : ''}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

/** Duplicates a file or a whole folder. `copies` maps each original file id to its copy. */
export function duplicateNode(nodes: VfsNodes, id: string): { nodes: VfsNodes; node: VfsNode; copies: Record<string, string> } {
  const source = nodes[id];
  if (!source) throw new VfsError('That item no longer exists.');
  const copies: Record<string, string> = {};
  const copy = (current: VfsNodes, original: VfsNode, parentId: string | null, name: string): { nodes: VfsNodes; node: VfsNode } => {
    let result = createNode(current, { parentId, name, kind: original.kind });
    const root = result.node;
    if (original.kind === 'file') copies[original.id] = root.id;
    for (const child of childrenOf(nodes, original.id)) {
      result = copy(result.nodes, child, root.id, child.name);
    }
    return { nodes: result.nodes, node: root };
  };
  const result = copy(nodes, source, source.parentId, uniqueName(nodes, source.parentId, source.name));
  return { nodes: moveNode(result.nodes, result.node.id, source.parentId, indexIn(nodes, id) + 1), node: result.node, copies };
}

export function indexIn(nodes: VfsNodes, id: string): number {
  const node = nodes[id];
  return node ? childrenOf(nodes, node.parentId).findIndex((n) => n.id === id) : -1;
}

/** Moves a node to a position inside a folder (or the root) and renumbers its new siblings. */
export function moveNode(nodes: VfsNodes, id: string, parentId: string | null, index: number): VfsNodes {
  const node = nodes[id];
  if (!node) throw new VfsError('That item no longer exists.');
  if (parentId && descendantsOf(nodes, id).includes(parentId)) throw new VfsError('A folder cannot be moved into itself.');
  if (parentId !== node.parentId) assertName(nodes, parentId, node.name, node.kind, id);
  const siblings = childrenOf(nodes, parentId).filter((n) => n.id !== id);
  siblings.splice(Math.max(0, Math.min(index, siblings.length)), 0, { ...node, parentId });
  const next: Record<string, VfsNode> = { ...nodes };
  siblings.forEach((sibling, order) => (next[sibling.id] = { ...sibling, order }));
  return next;
}
