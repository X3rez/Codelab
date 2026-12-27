import { t } from '@/ui/strings';
import { notify } from './notices';
import { createAndOpen, readProject } from './workspace';

/** ZIP support loads the first time it is used. */
const loadArchive = () => import('@/core/projects/archive');

export async function downloadProject(id: string): Promise<void> {
  const { project, contents } = await readProject(id);
  const { archiveName, exportProject } = await loadArchive();
  const url = URL.createObjectURL(new Blob([exportProject(project, contents)], { type: 'application/zip' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = archiveName(project.name);
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Imports a ZIP as a new project, so it can never overwrite an existing one. */
export async function importFile(file: File): Promise<void> {
  const { importProject, MAX_ZIP_BYTES } = await loadArchive();
  if (file.size > MAX_ZIP_BYTES) throw new Error(t.projects.tooLarge);
  const { seed, skipped } = importProject(new Uint8Array(await file.arrayBuffer()), file.name.replace(/\.zip$/i, '') || t.projects.untitled);
  await createAndOpen(seed);
  notify(skipped.length ? t.projects.importedPartly(seed.name, skipped.length) : t.projects.imported(seed.name));
}

/** Opens the file picker and imports the chosen ZIP. Resolves without doing anything if it is cancelled. */
export function pickAndImport(): Promise<void> {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.zip,application/zip';
  return new Promise((resolve, reject) => {
    input.onchange = () => {
      const [file] = input.files ?? [];
      if (file) importFile(file).then(resolve, reject);
      else resolve();
    };
    input.oncancel = () => resolve();
    input.click();
  });
}
