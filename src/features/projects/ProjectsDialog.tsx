import { Copy, Download, Ellipsis, Pencil, Trash2, Upload } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { STARTERS } from '@/core/projects/create';
import type { Project } from '@/core/projects/types';
import { openDialog, useDialogs } from '@/state/dialogs';
import { errorMessage, notify } from '@/state/notices';
import { downloadProject, pickAndImport } from '@/state/transfer';
import { deleteProject, duplicateProject, openProject, renameProject, repository, useWorkspace } from '@/state/workspace';
import { Button, ConfirmDialog, FIELD, MenuButton, SearchField } from '@/ui/controls';
import { Modal } from '@/ui/Modal';
import { t } from '@/ui/strings';
import { when } from '@/ui/time';
import { modeIcon } from './modes';

type Sort = keyof typeof t.projects.sorts;

export function ProjectsDialog() {
  const open = useDialogs((s) => s.open === 'projects');
  return (
    <Modal open={open} onClose={() => openDialog(null)} title={t.projects.title} description={t.projects.local} wide>
      <ProjectList />
    </Modal>
  );
}

function ProjectList() {
  const current = useWorkspace((s) => s.project);
  const [stored, setStored] = useState<Project[] | null>(null);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<Sort>('updatedAt');
  const [renaming, setRenaming] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Project | null>(null);

  const refresh = useCallback(async () => setStored(await repository.list()), []);
  const attempt = useCallback(
    (action: () => Promise<unknown>) =>
      action()
        .then(refresh)
        .catch((error: unknown) => notify(errorMessage(error), 'error')),
    [refresh],
  );
  useEffect(() => void attempt(async () => {}), [attempt]);

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (stored ?? [])
      .map((project) => (project.id === current?.id ? current : project))
      .filter((project) => project.name.toLowerCase().includes(query))
      .sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : b[sort] - a[sort]));
  }, [stored, search, sort, current]);

  const open = (project: Project) =>
    attempt(async () => {
      if (!(await openProject(project.id))) throw new Error(t.projects.missing);
      openDialog(null);
    });

  return (
    <>
      <div className="flex flex-wrap gap-2 px-5 pb-3">
        <SearchField label={t.projects.search} value={search} onChange={setSearch} className="min-w-40 flex-1" autoFocus />
        <select aria-label={t.projects.sort} value={sort} onChange={(event) => setSort(event.target.value as Sort)} className={FIELD}>
          {Object.entries(t.projects.sorts).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        <Button
          className="h-8!"
          onClick={() =>
            void attempt(async () => {
              const before = useWorkspace.getState().project?.id;
              await pickAndImport();
              if (useWorkspace.getState().project?.id !== before) openDialog(null);
            })
          }
        >
          <Upload size={14} aria-hidden />
          {t.projects.import}
        </Button>
      </div>
      <ul className="min-h-24 overflow-y-auto border-t border-line px-3 py-2" aria-label={t.projects.title}>
        {stored && !visible.length && <li className="px-2 py-2 text-muted">{t.projects.noMatches}</li>}
        {visible.map((project) => {
          const Icon = modeIcon(project.mode);
          const files = Object.values(project.nodes).filter((node) => node.kind === 'file').length;
          return (
            <li key={project.id} className="group flex items-center gap-2 rounded px-2 focus-within:bg-selection/50 focus-within:[--c-muted:var(--c-text)] hover:bg-selection/50 hover:[--c-muted:var(--c-text)]">
              <Icon size={16} strokeWidth={1.75} aria-hidden className="shrink-0 text-muted" />
              {renaming === project.id ? (
                <input
                  autoFocus
                  data-own-escape
                  aria-label={t.projects.rename}
                  defaultValue={project.name}
                  maxLength={80}
                  className={`${FIELD} my-2 flex-1`}
                  onFocus={(event) => event.target.select()}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') event.currentTarget.value = project.name;
                    if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur();
                  }}
                  onBlur={({ target }) => {
                    setRenaming(null);
                    if (target.value !== project.name) void attempt(() => renameProject(project.id, target.value));
                  }}
                />
              ) : (
                <button type="button" onClick={() => void open(project)} className="min-w-0 flex-1 py-2 text-left">
                  <span className="flex items-baseline gap-2">
                    <span className="truncate font-medium">{project.name}</span>
                    {project.id === current?.id && <span className="shrink-0 text-xs text-accent">{t.projects.current}</span>}
                  </span>
                  <span className="block text-xs text-muted">
                    {t.projects.modes[project.mode]}, {t.projects.files(files)}. {sort === 'createdAt' ? t.projects.created(when(project.createdAt)) : t.projects.modified(when(project.updatedAt))}
                  </span>
                </button>
              )}
              <MenuButton
                align="end"
                items={[
                  { label: t.projects.renameShort, icon: Pencil, onSelect: () => setTimeout(() => setRenaming(project.id)) },
                  { label: t.projects.duplicate, icon: Copy, onSelect: () => void attempt(() => duplicateProject(project.id)) },
                  { label: t.projects.export, icon: Download, onSelect: () => void attempt(() => downloadProject(project.id)) },
                  null,
                  { label: t.projects.delete, icon: Trash2, danger: true, onSelect: () => setDeleting(project) },
                ]}
              >
                <button type="button" aria-label={t.projects.actions(project.name)} className="grid size-7 shrink-0 place-items-center rounded text-muted hover:bg-raised hover:text-text pointer-coarse:size-10">
                  <Ellipsis size={16} aria-hidden />
                </button>
              </MenuButton>
            </li>
          );
        })}
      </ul>
      <ConfirmDialog
        open={deleting !== null}
        title={t.projects.deleteTitle(deleting?.name ?? '')}
        description={t.projects.deleteText}
        action={t.projects.delete}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && void attempt(() => deleteProject(deleting.id, STARTERS.javascript))}
      />
    </>
  );
}
