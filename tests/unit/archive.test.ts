import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { openDB } from 'idb';
import 'fake-indexeddb/auto';
import { describe, expect, test } from 'vitest';
import { archiveName, exportProject, importProject } from '@/core/projects/archive';
import { cloneProject, createProject, STARTERS } from '@/core/projects/create';
import { openDatabase, ProjectRepository, SnippetRepository } from '@/core/storage/database';
import { findByPath, listFiles, pathOf } from '@/core/vfs/vfs';
import { when } from '@/ui/time';

const zip = (files: Record<string, string | Uint8Array>) => zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, typeof v === 'string' ? strToU8(v) : v])));
const paths = (files: { path: string }[]) => files.map((f) => f.path);

describe('ZIP export and import', () => {
  test('a round trip keeps files, order, empty folders, mode and entry', () => {
    const original = createProject({
      name: 'Kata: ñ',
      mode: 'javascript',
      files: [{ path: 'z.js', content: 'ñ → 🎉' }, { path: 'lib/b.js', content: '' }, { path: 'a.js', content: '1' }],
      order: ['z.js', 'empty/', 'lib/', 'lib/b.js', 'a.js'],
      entry: 'a.js',
    });
    const { seed, skipped } = importProject(exportProject(original.project, original.contents), 'x');
    const copy = createProject(seed);
    expect(skipped).toEqual([]);
    expect(copy.project).toMatchObject({ name: 'Kata: ñ', mode: 'javascript', allowNetwork: false });
    expect(Object.values(copy.project.nodes).map((n) => `${n.order} ${pathOf(copy.project.nodes, n.id)}`)).toEqual(['0 z.js', '1 empty', '2 lib', '0 lib/b.js', '3 a.js']);
    expect(copy.contents[findByPath(copy.project.nodes, 'z.js')!.id]).toBe('ñ → 🎉');
    expect(copy.project.entryId).toBe(findByPath(copy.project.nodes, 'a.js')!.id);
  });

  test('the ZIP holds plain files any tool can read', () => {
    const { project, contents } = createProject(STARTERS.web);
    const files = unzipSync(exportProject(project, contents));
    expect(Object.keys(files).sort()).toEqual(['.codelab.json', 'index.html', 'script.js', 'styles.css']);
    expect(strFromU8(files['script.js']!)).toBe(STARTERS.web.files[2]!.content);
    expect(archiveName('a/b: "c"')).toBe('a-b- -c-.zip');
  });

  test('imports ZIPs from other tools: unwraps the folder, guesses the mode, skips the rest', () => {
    const { seed, skipped } = importProject(zip({ 'site-main/index.html': '<p>', 'site-main/js/app.js': '', 'site-main/logo.png': 'x', 'site-main/.git/config': 'x', 'site-main/node_modules/a/i.js': '' }), 'site-main');
    expect(seed).toMatchObject({ name: 'site-main', mode: 'web' });
    expect(paths(seed.files)).toEqual(['index.html', 'js/app.js']);
    expect(skipped).toEqual(['site-main/logo.png']);
    expect(importProject(zip({ 'a.ts': '' }), 'x').seed.mode).toBe('typescript');
  });

  test('rejects dangerous, oversized and invalid ZIPs', () => {
    const { seed, skipped } = importProject(zip({ 'ok.js': '', '../evil.js': '', '/abs.js': '', 'C:/x.js': '', 'a/../../b.js': '', 'x\\..\\y.js': '', 'bin.js': new Uint8Array([0xff, 0xfe, 0x00]), 'OK.js': '' }), 'x');
    expect(paths(seed.files)).toHaveLength(1);
    expect(skipped).toHaveLength(7);
    expect(importProject(zip({ 'big.js': new Uint8Array(1024 * 1024 + 1), 'a.js': '' }), 'x').skipped).toEqual(['big.js']);
    const bomb = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`${i}.js`, new Uint8Array(1024 * 1024)]));
    expect(() => importProject(zip(bomb), 'x')).toThrow('larger than 10 MB');
    expect(() => importProject(zip(Object.fromEntries(Array.from({ length: 202 }, (_, i) => [`${i}.js`, '']))), 'x')).toThrow('more than 200 files');
    expect(() => importProject(strToU8('not a zip'), 'x')).toThrow('not a valid ZIP');
    expect(() => importProject(zip({ 'a.png': '' }), 'x')).toThrow('no files CodeLab can open');
  });

  test('ignores a damaged or hostile manifest', () => {
    expect(importProject(zip({ 'a.js': '', '.codelab.json': '{ oops' }), 'fallback').seed.name).toBe('fallback');
    const { seed } = importProject(zip({ 'a.js': '1', '.codelab.json': JSON.stringify({ format: 1, name: 'x', mode: 'javascript', order: ['../up/', 5, 'ghost.js', 'a.js'], entry: 'ghost.js' }) }), 'f');
    const { project } = createProject(seed);
    expect(listFiles(project.nodes).map((n) => n.name)).toEqual(['a.js']);
    expect(Object.keys(project.nodes)).toHaveLength(1);
    expect(project.entryId).toBeNull();
  });
});

test('a cloned project shares no ids with its source', () => {
  const source = createProject({ name: 'a', mode: 'javascript', files: [{ path: 'lib/a.js', content: 'x' }], entry: 'lib/a.js' });
  const copy = cloneProject(source.project, source.contents, 'b');
  const file = findByPath(copy.project.nodes, 'lib/a.js')!;
  expect(copy.contents).toEqual({ [file.id]: 'x' });
  expect(copy.project).toMatchObject({ name: 'b', entryId: file.id, activeId: file.id, openTabs: [file.id] });
  expect(Object.keys(copy.project.nodes).some((id) => id in source.project.nodes)).toBe(false);
});

test('updating the database from version 1 keeps existing projects', async () => {
  const { project, contents } = createProject(STARTERS.javascript);
  const old = await openDB('migrate', 1, {
    upgrade(db) {
      db.createObjectStore('projects', { keyPath: 'id' });
      db.createObjectStore('files', { keyPath: ['projectId', 'fileId'] }).createIndex('byProject', 'projectId');
    },
  });
  await old.put('projects', project);
  for (const [fileId, content] of Object.entries(contents)) await old.put('files', { projectId: project.id, fileId, content });
  old.close();
  const database = openDatabase('migrate');
  expect(await new ProjectRepository(database).load(project.id)).toEqual({ project, contents });
  const snippets = new SnippetRepository(database);
  const snippet = { id: '1', name: 'n', description: '', code: 'c', language: 'css', category: 'CSS' } as const;
  await snippets.save(snippet);
  expect(await snippets.list()).toEqual([snippet]);
  await snippets.delete('1');
  expect(await snippets.list()).toEqual([]);
});

test('describes moments relative to now', () => {
  const now = Date.UTC(2026, 5, 20, 12);
  expect([10_000, 5 * 60_000, 3 * 3_600_000, 86_400_000].map((ago) => when(now - ago, now))).toEqual(['just now', '5 minutes ago', '3 hours ago', 'yesterday']);
  expect(when(now - 30 * 86_400_000, now)).toBe('May 21, 2026');
});
