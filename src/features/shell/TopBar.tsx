import { ChevronDown, Columns2, Download, Focus, FolderOpen, LayoutTemplate, PanelLeft, PanelsTopLeft, Palette, Pencil, Play, RotateCcw, Rows2, Search, Settings, Square, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { SHORTCUTS } from '@/core/commands/shortcuts';
import { entryOf, STARTERS } from '@/core/projects/create';
import type { Project } from '@/core/projects/types';
import { THEMES } from '@/core/themes/themes';
import { MODES } from '@/features/projects/modes';
import { openDialog, openPalette } from '@/state/dialogs';
import { useLayout } from '@/state/layout';
import { attemptAsync, notify } from '@/state/notices';
import { isActive, run, stop, useRun } from '@/state/run';
import { useSettings } from '@/state/settings';
import { downloadProject, pickAndImport } from '@/state/transfer';
import { createAndOpen, openProject, renameProject, repository, useWorkspace } from '@/state/workspace';
import { Button, IconButton, MenuButton, shortcut, Tip } from '@/ui/controls';
import { t } from '@/ui/strings';

export function TopBar() {
  const project = useWorkspace((s) => s.project);
  const status = useRun((s) => s.status);
  const count = useRun((s) => s.count);
  const theme = useSettings((s) => s.theme);
  const { sidebar, output, preview, set, toggleFocus } = useLayout();
  const entry = project ? entryOf(project) : null;
  const active = isActive(status);

  return (
    <header className="flex h-11 shrink-0 items-center gap-1 border-b border-line bg-surface px-2">
      <IconButton className="max-md:hidden" icon={PanelLeft} label={t.layout.toggleSidebar} keys={SHORTCUTS.sidebar} active={sidebar} onClick={() => set({ sidebar: !sidebar })} />
      <h1 className="px-1.5 text-sm font-semibold tracking-tight max-sm:sr-only">CodeLab</h1>
      <span aria-hidden className="h-4 w-px bg-line max-sm:hidden" />
      <ProjectMenu />
      <div className="ml-auto flex items-center gap-1">
        <Tip label={t.palette.open} keys={SHORTCUTS.palette}>
          <button
            type="button"
            aria-label={t.palette.open}
            onClick={() => openPalette()}
            className="mr-1 flex h-7 items-center gap-2 rounded px-1.5 text-muted transition-colors duration-100 hover:bg-raised hover:text-text lg:border lg:border-line lg:pr-2 lg:pl-2.5 pointer-coarse:h-9 pointer-coarse:px-2.5"
          >
            <Search size={14} strokeWidth={1.75} aria-hidden />
            <span className="max-lg:hidden">{t.palette.open}</span>
            <kbd className="pl-3 font-sans text-xs max-lg:hidden">{shortcut(SHORTCUTS.palette)}</kbd>
          </button>
        </Tip>
        <IconButton className="max-sm:hidden" icon={RotateCcw} label={t.restart} disabled={!count} onClick={run} />
        <IconButton icon={Square} size={14} label={t.stop} disabled={!active} onClick={stop} />
        <Tip label={entry ? t.runEntry(entry) : t.run} keys={SHORTCUTS.run}>
          <Button variant="primary" className="min-w-19 px-3" disabled={!project} onClick={run}>
            <Play size={13} fill="currentColor" strokeWidth={0} aria-hidden />
            {t.run}
          </Button>
        </Tip>
        <span aria-hidden className="mx-1 h-4 w-px bg-line max-md:hidden" />
        <div className="flex max-md:hidden">
          {project?.mode === 'web' && <IconButton icon={PanelsTopLeft} label={t.layout.togglePreview} active={preview} onClick={() => set({ preview: !preview })} />}
          <IconButton icon={output === 'right' ? Rows2 : Columns2} label={output === 'right' ? t.layout.outputBottom : t.layout.outputRight} onClick={() => set({ output: output === 'right' ? 'bottom' : 'right' })} />
          <IconButton icon={Focus} label={t.layout.focus} keys={SHORTCUTS.focus} onClick={toggleFocus} />
        </div>
        <MenuButton align="end" items={THEMES.map(({ id, label }) => ({ label, checked: id === theme, onSelect: () => useSettings.getState().update({ theme: id }) }))}>
          <button type="button" aria-label={t.layout.theme} title={t.layout.theme} className="grid max-md:hidden size-7 place-items-center rounded text-muted hover:bg-raised hover:text-text">
            <Palette size={15} strokeWidth={1.75} aria-hidden />
          </button>
        </MenuButton>
        <IconButton icon={Settings} label={t.settings.title} keys={SHORTCUTS.settings} onClick={() => openDialog('settings')} />
      </div>
    </header>
  );
}

function ProjectMenu() {
  const project = useWorkspace((s) => s.project);
  const [recent, setRecent] = useState<Project[]>([]);
  const [renaming, setRenaming] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void repository.list().then((projects) => !cancelled && setRecent(projects.sort((a, b) => b.openedAt - a.openedAt).slice(0, 5)), () => {});
    return () => {
      cancelled = true;
    };
  }, [project?.id, project?.name, project?.mode]);

  if (!project) return null;
  if (renaming) {
    return (
      <input
        autoFocus
        aria-label={t.projects.rename}
        defaultValue={project.name}
        maxLength={80}
        onFocus={(event) => event.target.select()}
        onBlur={(event) => {
          if (event.target.value !== project.name) attemptAsync(() => renameProject(project.id, event.target.value));
          setRenaming(false);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') event.currentTarget.value = project.name;
          if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur();
        }}
        className="h-7 min-w-0 rounded border border-accent bg-bg px-2 outline-none"
      />
    );
  }
  return (
    <MenuButton
      footer={t.projects.local}
      items={[
        t.projects.new,
        ...MODES.map(({ id, icon }) => ({ label: t.projects.modes[id], icon, onSelect: () => attemptAsync(() => createAndOpen(STARTERS[id])) })),
        { label: t.projects.fromTemplate, icon: LayoutTemplate, onSelect: () => openDialog('templates') },
        null,
        t.projects.recent,
        ...recent.map((item) => ({
          label: item.name,
          hint: t.projects.modes[item.mode],
          checked: item.id === project.id,
          onSelect: () => attemptAsync(() => openProject(item.id).then((found) => found || notify(t.projects.missing, 'error'))),
        })),
        { label: t.projects.all, icon: FolderOpen, onSelect: () => openDialog('projects') },
        null,
        { label: t.projects.rename, icon: Pencil, onSelect: () => setTimeout(() => setRenaming(true)) },
        { label: t.projects.export, icon: Download, onSelect: () => attemptAsync(() => downloadProject(project.id)) },
        { label: t.projects.import, icon: Upload, onSelect: () => attemptAsync(() => pickAndImport()) },
      ]}
    >
      <button type="button" aria-label={`${t.projects.menu}: ${project.name}`} className="flex h-7 min-w-0 items-center gap-1.5 rounded px-2 hover:bg-raised">
        <span className="truncate">{project.name}</span>
        <ChevronDown size={13} className="shrink-0 text-muted" aria-hidden />
      </button>
    </MenuButton>
  );
}
