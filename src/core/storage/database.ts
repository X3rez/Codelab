import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { FileContents, Project } from '../projects/types';
import type { Snippet } from '../snippets/types';

interface CodeLabSchema extends DBSchema {
  projects: { key: string; value: Project };
  files: { key: [projectId: string, fileId: string]; value: { projectId: string; fileId: string; content: string }; indexes: { byProject: string } };
  snippets: { key: string; value: Snippet };
}

export type Database = IDBPDatabase<CodeLabSchema>;

export interface DatabaseEvents {
  /** An older version of CodeLab in another tab prevents the update. */
  onBlocked?(): void;
  /** Another tab needs to update the database, so this one can no longer save. */
  onOutdated?(): void;
}

export function openDatabase(name = 'codelab', events: DatabaseEvents = {}): Promise<Database> {
  return openDB<CodeLabSchema>(name, 2, {
    blocked: () => events.onBlocked?.(),
    blocking(_current, _next, event) {
      (event.target as IDBDatabase).close();
      events.onOutdated?.();
    },
    // Each version adds a step here; `oldVersion` tells which ones a browser still needs.
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        db.createObjectStore('projects', { keyPath: 'id' });
        db.createObjectStore('files', { keyPath: ['projectId', 'fileId'] }).createIndex('byProject', 'projectId');
      }
      if (oldVersion < 2) db.createObjectStore('snippets', { keyPath: 'id' });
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

/** Snippets written by the user. The built-in ones are part of the app and never stored. */
export class SnippetRepository {
  constructor(private readonly database: Promise<Database>) {}

  async list(): Promise<Snippet[]> {
    return (await this.database).getAll('snippets');
  }

  async save(snippet: Snippet): Promise<void> {
    await (await this.database).put('snippets', snippet);
  }

  async delete(id: string): Promise<void> {
    await (await this.database).delete('snippets', id);
  }
}
