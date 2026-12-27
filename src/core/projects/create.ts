import { isRunnable } from '../languages/registry';
import type { ProjectMode } from '../toolchain/types';
import { createFileAtPath, createFolderAtPath, createId, findByPath, listFiles, pathOf, type VfsNodes } from '../vfs/vfs';
import type { FileContents, Project, ProjectSeed } from './types';

export function createProject(seed: ProjectSeed, now = Date.now()): { project: Project; contents: FileContents } {
  let nodes: VfsNodes = {};
  const contents: FileContents = {};
  const texts = new Map(seed.files.map((file) => [file.path, file.content]));
  // Following the saved order recreates folders, even empty ones, where they were.
  const paths = new Set([...(seed.order ?? []).filter((path) => path.endsWith('/') || texts.has(path)), ...texts.keys()]);
  for (const path of paths) {
    if (path.endsWith('/')) {
      nodes = createFolderAtPath(nodes, path).nodes;
      continue;
    }
    const created = createFileAtPath(nodes, path);
    nodes = created.nodes;
    contents[created.node.id] = texts.get(path) ?? '';
  }
  const files = listFiles(nodes);
  const first = (seed.open ? findByPath(nodes, seed.open) : undefined) ?? files.find((f) => isRunnable(f.name)) ?? files[0];
  const openTabs = seed.mode === 'web' ? files.slice(0, 4).map((f) => f.id) : first ? [first.id] : [];
  if (first && !openTabs.includes(first.id)) openTabs.push(first.id);
  return {
    project: {
      id: createId(),
      name: seed.name,
      mode: seed.mode,
      createdAt: now,
      updatedAt: now,
      openedAt: now,
      allowNetwork: false,
      entryId: (seed.entry && findByPath(nodes, seed.entry)?.id) || null,
      openTabs,
      activeId: first?.id ?? null,
      nodes,
    },
    contents,
  };
}

/** Copies a project with new ids, so nothing is shared with the original, not even undo history. */
export function cloneProject(source: Project, contents: FileContents, name: string, now = Date.now()): { project: Project; contents: FileContents } {
  const ids = new Map(Object.keys(source.nodes).map((id) => [id, createId()]));
  const swap = (id: string | null) => (id && ids.get(id)) || null;
  const nodes = Object.fromEntries(Object.values(source.nodes).map((node) => [swap(node.id), { ...node, id: swap(node.id), parentId: swap(node.parentId) }])) as VfsNodes;
  return {
    project: {
      ...source,
      id: createId(),
      name,
      createdAt: now,
      updatedAt: now,
      openedAt: now,
      nodes,
      entryId: swap(source.entryId),
      activeId: swap(source.activeId),
      openTabs: source.openTabs.flatMap((id) => ids.get(id) ?? []),
    },
    contents: Object.fromEntries(Object.keys(contents).flatMap((id) => (ids.has(id) ? [[ids.get(id), contents[id]]] : []))) as FileContents,
  };
}

/** The file Run starts from: the page, the pinned entry, the file being edited or the first script. */
export function entryOf(project: Pick<Project, 'mode' | 'entryId' | 'activeId' | 'nodes'>): string | null {
  const files = listFiles(project.nodes);
  if (project.mode === 'web') {
    const page = findByPath(project.nodes, 'index.html') ?? files.find((f) => f.name.endsWith('.html'));
    return page ? pathOf(project.nodes, page.id) : null;
  }
  const runnable = (id: string | null) => files.find((f) => f.id === id && isRunnable(f.name));
  const entry = runnable(project.entryId) ?? runnable(project.activeId) ?? files.find((f) => isRunnable(f.name));
  return entry ? pathOf(project.nodes, entry.id) : null;
}

export const STARTERS: Record<ProjectMode, ProjectSeed> = {
  javascript: {
    name: 'JavaScript playground',
    mode: 'javascript',
    files: [
      {
        path: 'main.js',
        content: `const numbers = [1, 2, 3, 4, 5];

const doubled = numbers.map((number) => number * 2);

console.log(doubled);
`,
      },
    ],
  },
  typescript: {
    name: 'TypeScript playground',
    mode: 'typescript',
    files: [
      {
        path: 'main.ts',
        content: `interface User {
  name: string;
  age: number;
}

const user: User = {
  name: 'Christopher',
  age: 27,
};

console.log(user.name);
`,
      },
    ],
  },
  web: {
    name: 'Web playground',
    mode: 'web',
    open: 'index.html',
    files: [
      {
        path: 'index.html',
        content: `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>My page</title>
    <link rel="stylesheet" href="styles.css" />
  </head>
  <body>
    <main>
      <h1>Hello, web</h1>
      <p>Clicked <output id="count">0</output> times.</p>
      <button id="button" type="button">Click me</button>
    </main>
    <script src="script.js"></script>
  </body>
</html>
`,
      },
      {
        path: 'styles.css',
        content: `body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  font-family: system-ui, sans-serif;
  color: #1c2126;
  background: #f6f7f7;
}

button {
  padding: 0.6rem 1rem;
  font: inherit;
  color: white;
  background: #1c2126;
  border: 0;
  border-radius: 6px;
  cursor: pointer;
}
`,
      },
      {
        path: 'script.js',
        content: `const button = document.querySelector('#button');
const output = document.querySelector('#count');
let count = 0;

button.addEventListener('click', () => {
  count += 1;
  output.textContent = count;
  console.log('Clicked', count);
});
`,
      },
    ],
  },
};
