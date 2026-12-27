import type { ProjectSeed } from '../projects/types';
import type { Template } from './names';

export { TEMPLATES, type Template } from './names';

/** Template files are real files in `/templates`, each loaded only when its template is chosen. */
const sources = import.meta.glob<string>('/templates/**/*', { query: '?raw', import: 'default' });

const FIRST = ['index.html', 'main.js', 'main.ts'];
const rank = (path: string) => (FIRST.includes(path) ? 0 : path.endsWith('.css') ? 1 : 2);

export async function loadTemplate({ id, mode, name }: Template): Promise<ProjectSeed> {
  const prefix = `/templates/${id}/`;
  const files = await Promise.all(
    Object.entries(sources)
      .filter(([path]) => path.startsWith(prefix))
      .map(async ([path, load]) => ({ path: path.slice(prefix.length), content: (await load()).replace(/\r\n/g, '\n') })),
  );
  if (!files.length) throw new Error(`The template "${name}" has no files.`);
  files.sort((a, b) => rank(a.path) - rank(b.path) || a.path.localeCompare(b.path));
  return { name, mode, files, open: files[0]?.path };
}
