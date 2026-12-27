import { create } from 'zustand';
import { openDatabase, ProjectRepository, SnippetRepository } from '@/core/storage/database';
import { cloneProject, createProject, entryOf } from '@/core/projects/create';
import { languages } from '@/core/languages/registry';
import type { FileContents, Project, ProjectSeed } from '@/core/projects/types';
import type { SourceFile } from '@/core/toolchain/types';
import { createNode, duplicateNode, LIMITS, listFiles, moveNode, pathOf, removeNode, renameNode, VfsError, type VfsNode, type VfsNodes } from '@/core/vfs/vfs';
import { t } from '@/ui/strings';
import { notify } from './notices';

const database = openDatabase('codelab', {
  onBlocked: () => notify(t.databaseBlocked, 'error'),
  onOutdated: () => notify(t.databaseOutdated, 'error'),
});
export const repository = new ProjectRepository(database);
export const snippetRepository = new SnippetRepository(database);

export type SaveState = 'saved' | 'unsaved' | 'saving' | 'failed';

interface WorkspaceStore {
  project: Project | null;
  contents: FileContents;
  /** Files whose text differs from what is stored. */
  dirty: ReadonlySet<string>;
  saveState: SaveState;
  /** True when another tab has this project open. */
  readOnly: boolean;
}

export const useWorkspace = create<WorkspaceStore>()(() => ({
  project: null,
  contents: {},
  dirty: new Set(),
  saveState: 'saved',
  readOnly: false,
}));

const { getState: get, setState: set } = useWorkspace;

/** Text as it is in the database, to tell which files have unsaved changes. */
let stored: FileContents = {};
let saveQueue: Promise<void> = Promise.resolve();
let releaseLock: () => void = () => {};

const byteLength = (text: string) => new Blob([text]).size;

export function sourceFiles(nodes: VfsNodes, contents: FileContents): SourceFile[] {
  return listFiles(nodes).map((node) => ({ path: pathOf(nodes, node.id), content: contents[node.id] ?? '' }));
}

/** Queues writes so two saves never overlap or finish out of order. */
function write(task: () => Promise<void>): Promise<void> {
  const next = saveQueue.then(task);
  saveQueue = next.catch(() => {});
  return next;
}

/** Only one tab may edit a project. The lock is released when the tab closes or switches project. */
async function lock(id: string): Promise<boolean> {
  releaseLock();
  releaseLock = () => {};
  if (!navigator.locks) return true;
  return new Promise((resolve) => {
    void navigator.locks.request(`codelab:project:${id}`, { ifAvailable: true }, (granted) => {
      resolve(granted !== null);
      if (!granted) return;
      return new Promise<void>((release) => (releaseLock = release));
    });
  });
}

async function show(project: Project, contents: FileContents): Promise<void> {
  const writable = await lock(project.id);
  stored = contents;
  const opened = { ...project, openedAt: Date.now() };
  set({ project: opened, contents, dirty: new Set(), saveState: 'saved', readOnly: !writable });
  if (writable) await write(() => repository.save(opened));
}

export async function createAndOpen(seed: ProjectSeed): Promise<void> {
  await saveAll();
  const { project, contents } = createProject(seed);
  await repository.save(project, contents);
  await show(project, contents);
}

export async function openProject(id: string): Promise<boolean> {
  if (get().project?.id === id && !get().readOnly) return true;
  await saveAll();
  const loaded = await repository.load(id);
  if (!loaded) return false;
  await show(loaded.project, loaded.contents);
  return true;
}

/** Refuses to change a project that another tab is editing, because that tab would overwrite the change. */
async function assertFree(id: string): Promise<void> {
  const { project, readOnly } = get();
  const free =
    project?.id === id
      ? !readOnly
      : !navigator.locks || (await navigator.locks.request(`codelab:project:${id}`, { ifAvailable: true }, (granted) => Promise.resolve(granted !== null)));
  if (!free) throw new VfsError(t.projects.busy);
}

/** Current state of a project, including text of the open one that is not saved yet. */
export async function readProject(id: string): Promise<{ project: Project; contents: FileContents }> {
  const { project, contents } = get();
  if (project?.id === id) return { project, contents };
  const loaded = await repository.load(id);
  if (!loaded) throw new VfsError(t.projects.missing);
  return loaded;
}

export async function renameProject(id: string, name: string): Promise<void> {
  const clean = name.trim().slice(0, 80) || t.projects.untitled;
  await assertFree(id);
  if (get().project?.id === id) return updateProject({ name: clean });
  const { project } = await readProject(id);
  await write(() => repository.save({ ...project, name: clean, updatedAt: Date.now() }));
}

export async function duplicateProject(id: string): Promise<void> {
  const source = await readProject(id);
  const { project, contents } = cloneProject(source.project, source.contents, t.projects.copyOf(source.project.name));
  await write(() => repository.save(project, contents));
}

/** Deletes a project. When it is the open one, another project takes its place first. */
export async function deleteProject(id: string, fallback: ProjectSeed): Promise<void> {
  await assertFree(id);
  if (get().project?.id === id) {
    // Unsaved text of a project about to disappear is not worth a write that could fail.
    set({ dirty: new Set(), saveState: 'saved' });
    const others = (await repository.list()).filter((project) => project.id !== id).sort((a, b) => b.openedAt - a.openedAt);
    if (!others[0] || !(await openProject(others[0].id))) await createAndOpen(fallback);
  }
  await write(() => repository.delete(id));
}

/** Opens the most recent project, or creates one the first time CodeLab runs. */
export async function openLastProject(fallback: ProjectSeed): Promise<void> {
  const projects = await repository.list();
  const [last] = projects.sort((a, b) => b.openedAt - a.openedAt);
  if (last && (await openProject(last.id))) return;
  await createAndOpen(fallback);
}

/** Saves the project's structure right away; file text follows the save settings. */
function updateProject(changes: Partial<Project>, options: { contents?: FileContents; removed?: string[]; touch?: boolean } = {}): void {
  const { project, readOnly } = get();
  if (!project) return;
  const next = { ...project, ...changes, ...(options.touch !== false && { updatedAt: Date.now() }) };
  if (options.contents) stored = { ...stored, ...options.contents };
  set((state) => ({
    project: next,
    contents: options.contents ? { ...state.contents, ...options.contents } : state.contents,
  }));
  if (readOnly) return;
  write(() => repository.save(next, options.contents, options.removed)).catch(() => set({ saveState: 'failed' }));
}

function editable(): Project {
  const { project, readOnly } = get();
  if (!project) throw new VfsError('No project is open.');
  if (readOnly) throw new VfsError('This project is open in another tab, so it is read-only here.');
  return project;
}

export function setContent(id: string, content: string): void {
  const { contents, dirty, readOnly } = get();
  if (contents[id] === content || readOnly) return;
  const isDirty = stored[id] !== content;
  let nextDirty = dirty;
  if (isDirty !== dirty.has(id)) {
    const copy = new Set(dirty);
    if (isDirty) copy.add(id);
    else copy.delete(id);
    nextDirty = copy;
  }
  set({ contents: { ...contents, [id]: content }, dirty: nextDirty, saveState: nextDirty.size ? 'unsaved' : 'saved' });
}

/** Writes every changed file. Resolves once the data is in the database. */
export async function saveAll(): Promise<void> {
  const { project, contents, dirty, readOnly } = get();
  if (!project || readOnly || !dirty.size) return saveQueue;
  const changed = Object.fromEntries([...dirty].map((id) => [id, contents[id] ?? '']));
  const total = listFiles(project.nodes).reduce((sum, file) => sum + byteLength(contents[file.id] ?? ''), 0);
  const tooBig = Object.entries(changed).find(([, content]) => byteLength(content) > LIMITS.fileBytes);
  if (tooBig || total > LIMITS.projectBytes) {
    set({ saveState: 'failed' });
    throw new VfsError(tooBig ? `"${project.nodes[tooBig[0]]?.name}" is larger than 1 MB and was not saved.` : 'The project is larger than 10 MB and was not saved.');
  }
  const next = { ...project, updatedAt: Date.now() };
  set({ project: next, saveState: 'saving' });
  try {
    await write(() => repository.save(next, changed));
  } catch (error) {
    set({ saveState: 'failed' });
    throw error;
  }
  if (get().project?.id !== project.id) return;
  stored = { ...stored, ...changed };
  // Files edited while saving stay unsaved.
  const remaining = new Set([...get().dirty].filter((id) => get().contents[id] !== stored[id]));
  set({ dirty: remaining, saveState: remaining.size ? 'unsaved' : 'saved' });
}

export function openFile(id: string): void {
  const { project } = get();
  if (!project || project.nodes[id]?.kind !== 'file') return;
  const openTabs = project.openTabs.includes(id) ? project.openTabs : [...project.openTabs, id];
  if (project.activeId === id && openTabs === project.openTabs) return;
  updateProject({ openTabs, activeId: id }, { touch: false });
}

export function closeTab(id: string): void {
  const { project } = get();
  if (!project) return;
  const index = project.openTabs.indexOf(id);
  const openTabs = project.openTabs.filter((tab) => tab !== id);
  const activeId = project.activeId === id ? (openTabs[Math.min(index, openTabs.length - 1)] ?? null) : project.activeId;
  updateProject({ openTabs, activeId }, { touch: false });
}

export function addNode(input: { parentId: string | null; name: string; kind: VfsNode['kind']; content?: string }): VfsNode {
  const project = editable();
  const { nodes, node } = createNode(project.nodes, input);
  updateProject({ nodes }, node.kind === 'file' ? { contents: { [node.id]: input.content ?? '' } } : {});
  if (node.kind === 'file') openFile(node.id);
  return node;
}

export function renameItem(id: string, name: string): void {
  updateProject({ nodes: renameNode(editable().nodes, id, name) });
}

/** The extension decides a file's language, so changing the language renames the file. */
export function changeLanguage(id: string, language: string): void {
  const project = editable();
  const node = project.nodes[id];
  const extension = languages().find((item) => item.id === language)?.extensions[0];
  if (!node || !extension) return;
  const nodes = renameNode(project.nodes, id, `${node.name.replace(/\.[^.]+$/, '')}.${extension}`);
  // A script project is named after the language of the file it starts from.
  const starts = project.mode !== 'web' && entryOf(project) === pathOf(project.nodes, id);
  updateProject({ nodes, ...(starts && (language === 'javascript' || language === 'typescript') && { mode: language }) });
}

export function moveItem(id: string, parentId: string | null, index: number): void {
  updateProject({ nodes: moveNode(editable().nodes, id, parentId, index) });
}

export function duplicateItem(id: string): void {
  const { nodes, node, copies } = duplicateNode(editable().nodes, id);
  const { contents } = get();
  updateProject({ nodes }, { contents: Object.fromEntries(Object.entries(copies).map(([from, to]) => [to, contents[from] ?? ''])) });
  if (node.kind === 'file') openFile(node.id);
}

export function removeItem(id: string): void {
  const project = editable();
  const { nodes, removed } = removeNode(project.nodes, id);
  const gone = new Set(removed);
  const openTabs = project.openTabs.filter((tab) => !gone.has(tab));
  const activeId = project.activeId && gone.has(project.activeId) ? (openTabs.at(-1) ?? null) : project.activeId;
  updateProject({ nodes, openTabs, activeId, entryId: project.entryId && gone.has(project.entryId) ? null : project.entryId }, { removed });
  set((state) => {
    const dirty = new Set([...state.dirty].filter((file) => !gone.has(file)));
    return { dirty, contents: Object.fromEntries(Object.entries(state.contents).filter(([file]) => !gone.has(file))), saveState: dirty.size ? 'unsaved' : 'saved' };
  });
}

export const setEntry = (id: string | null): void => updateProject({ entryId: id });
export const setAllowNetwork = (allowNetwork: boolean): void => updateProject({ allowNetwork });
