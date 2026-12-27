import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, test } from 'vitest';
import { createProject, entryOf, STARTERS } from '@/core/projects/create';
import { openDatabase, ProjectRepository } from '@/core/storage/database';
import { findByPath } from '@/core/vfs/vfs';

let repository: ProjectRepository;
let count = 0;
beforeEach(() => {
  repository = new ProjectRepository(openDatabase(`test-${count++}`));
});

describe('project repository', () => {
  test('saves and loads a project with its files', async () => {
    const { project, contents } = createProject(STARTERS.web);
    await repository.save(project, contents);
    expect(await repository.load(project.id)).toEqual({ project, contents });
    expect(await repository.load('missing')).toBeNull();
  });

  test('writes only changed files and removes deleted ones', async () => {
    const { project, contents } = createProject(STARTERS.web);
    await repository.save(project, contents);
    const [first, second, third] = Object.keys(contents) as [string, string, string];
    await repository.save(project, { [first]: 'changed' }, [second]);
    expect((await repository.load(project.id))?.contents).toEqual({ [first]: 'changed', [third]: contents[third] });
  });

  test('deleting a project leaves the others intact', async () => {
    const a = createProject(STARTERS.javascript);
    const b = createProject(STARTERS.typescript);
    await repository.save(a.project, a.contents);
    await repository.save(b.project, b.contents);
    await repository.delete(a.project.id);
    expect((await repository.list()).map((p) => p.id)).toEqual([b.project.id]);
    expect((await repository.load(b.project.id))?.contents).toEqual(b.contents);
  });
});

describe('entry file', () => {
  test('prefers the pinned file, then the open one, then the first script', () => {
    const { project } = createProject({ name: 'x', mode: 'javascript', files: [{ path: 'a.js', content: '' }, { path: 'lib/b.js', content: '' }, { path: 'notes.md', content: '' }] });
    const id = (path: string) => findByPath(project.nodes, path)!.id;
    expect(entryOf(project)).toBe('a.js');
    expect(entryOf({ ...project, activeId: id('lib/b.js') })).toBe('lib/b.js');
    expect(entryOf({ ...project, activeId: id('notes.md') })).toBe('a.js');
    expect(entryOf({ ...project, activeId: id('a.js'), entryId: id('lib/b.js') })).toBe('lib/b.js');
    expect(entryOf(createProject(STARTERS.web).project)).toBe('index.html');
    expect(entryOf({ ...project, nodes: {} })).toBeNull();
  });
});
