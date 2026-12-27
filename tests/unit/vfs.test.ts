import { describe, expect, test } from 'vitest';
import { childrenOf, createFileAtPath, createNode, duplicateNode, findByPath, LIMITS, listFiles, moveNode, nameProblem, pathOf, removeNode, renameNode, type VfsNodes } from '@/core/vfs/vfs';

const tree = (...paths: string[]): VfsNodes => paths.reduce<VfsNodes>((nodes, path) => createFileAtPath(nodes, path).nodes, {});
const paths = (nodes: VfsNodes) => listFiles(nodes).map((n) => pathOf(nodes, n.id));
const id = (nodes: VfsNodes, path: string) => findByPath(nodes, path)!.id;

describe('virtual file system', () => {
  test('creates files with their folders and keeps creation order', () => {
    const nodes = tree('main.js', 'lib/b.js', 'lib/a.js');
    expect(paths(nodes)).toEqual(['main.js', 'lib/b.js', 'lib/a.js']);
    expect(childrenOf(nodes, null).map((n) => n.kind)).toEqual(['file', 'folder']);
  });

  test('renaming a folder changes the paths of its files', () => {
    const nodes = tree('lib/deep/a.js');
    expect(paths(renameNode(nodes, id(nodes, 'lib'), 'src'))).toEqual(['src/deep/a.js']);
  });

  test('removes a folder with everything inside', () => {
    const nodes = tree('main.js', 'lib/a.js', 'lib/deep/b.js');
    const result = removeNode(nodes, id(nodes, 'lib'));
    expect(paths(result.nodes)).toEqual(['main.js']);
    expect(result.removed).toHaveLength(4);
  });

  test('duplicates files next to the original and folders with their content', () => {
    let nodes = tree('a.js', 'b.js');
    nodes = duplicateNode(nodes, id(nodes, 'a.js')).nodes;
    expect(paths(nodes)).toEqual(['a.js', 'a copy.js', 'b.js']);
    nodes = duplicateNode(nodes, id(nodes, 'a.js')).nodes;
    expect(paths(nodes)).toEqual(['a.js', 'a copy 2.js', 'a copy.js', 'b.js']);
    const folder = tree('lib/a.js', 'lib/x/b.js');
    const copy = duplicateNode(folder, id(folder, 'lib'));
    expect(paths(copy.nodes)).toEqual(['lib/a.js', 'lib/x/b.js', 'lib copy/a.js', 'lib copy/x/b.js']);
    expect(Object.keys(copy.copies)).toHaveLength(2);
  });

  test('moves nodes, but never a folder into itself', () => {
    const nodes = tree('a.js', 'b.js', 'lib/c.js');
    expect(paths(moveNode(nodes, id(nodes, 'b.js'), null, 0))).toEqual(['b.js', 'a.js', 'lib/c.js']);
    expect(paths(moveNode(nodes, id(nodes, 'a.js'), id(nodes, 'lib'), 0))).toEqual(['b.js', 'lib/a.js', 'lib/c.js']);
    const deep = tree('lib/x/c.js');
    expect(() => moveNode(deep, id(deep, 'lib'), id(deep, 'lib/x'), 0)).toThrow('into itself');
  });

  test('rejects names that are taken, invalid or unsupported', () => {
    const nodes = tree('main.js');
    expect(nameProblem(nodes, null, 'MAIN.js', 'file')).toContain('already exists');
    expect(nameProblem(nodes, null, 'main.js', 'file', id(nodes, 'main.js'))).toBeNull();
    for (const name of ['', ' a.js', '../a.js', 'a/b.js', '..', 'a.exe', 'noextension']) expect(nameProblem(nodes, null, name, 'file')).not.toBeNull();
    expect(nameProblem(nodes, null, 'folder', 'folder')).toBeNull();
  });

  test('limits the number of files', () => {
    let nodes: VfsNodes = {};
    for (let i = 0; i < LIMITS.files; i++) nodes = createNode(nodes, { parentId: null, name: `f${i}.js`, kind: 'file' }).nodes;
    expect(() => createNode(nodes, { parentId: null, name: 'extra.js', kind: 'file' })).toThrow('up to 200 files');
  });
});
