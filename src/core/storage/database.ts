import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { FileContents, Project } from '../projects/types';

interface CodeLabSchema extends DBSchema {
  projects: { key: string; value: Project };
  files: { key: [projectId: string, fileId: string]; value: { projectId: string; fileId: string; content: string }; indexes: { byProject: string } };
}

export type Database = IDBPDatabase<CodeLabSchema>;

export function openDatabase(name = 'codelab'): Promise<Database> {
  return openDB<CodeLabSchema>(name, 1, {
    // Each version adds a step here; `oldVersion` tells which ones a browser still needs.
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        db.createObjectStore('projects', { keyPath: 'id' });
        db.createObjectStore('files', { keyPath: ['projectId', 'fileId'] }).createIndex('byProject', 'projectId');
      }
    },
  });
}

/** Reads and writes projects. Every write that touches several records is one transaction. */
export class ProjectRepository {
  constructor(private readonly database: Promise<Database>) {}

  async list(): Promise<Project[]> {
    return (await this.database).getAll('projects');
  }

  async load(id: string): Promise<{ project: Project; contents: FileContents } | null> {
    const transaction = (await this.database).transaction(['projects', 'files']);
    const [project, files] = await Promise.all([transaction.objectStore('projects').get(id), transaction.objectStore('files').index('byProject').getAll(id)]);
    if (!project) return null;
    return { project, contents: Object.fromEntries(files.map((file) => [file.fileId, file.content])) };
  }

  /** Saves the project and only the files that changed. */
  async save(project: Project, changed: FileContents = {}, removed: readonly string[] = []): Promise<void> {
    const transaction = (await this.database).transaction(['projects', 'files'], 'readwrite');
    const files = transaction.objectStore('files');
    await Promise.all([
      transaction.objectStore('projects').put(project),
      ...Object.entries(changed).map(([fileId, content]) => files.put({ projectId: project.id, fileId, content })),
      ...removed.map((fileId) => files.delete([project.id, fileId])),
      transaction.done,
    ]);
  }

  async delete(id: string): Promise<void> {
    const transaction = (await this.database).transaction(['projects', 'files'], 'readwrite');
    const files = transaction.objectStore('files');
    const keys = await files.index('byProject').getAllKeys(id);
    await Promise.all([transaction.objectStore('projects').delete(id), ...keys.map((key) => files.delete(key)), transaction.done]);
  }
}
