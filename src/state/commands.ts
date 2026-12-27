import type { Searchable } from '@/core/commands/match';
import { SHORTCUTS } from '@/core/commands/shortcuts';
import { languageOf, languages } from '@/core/languages/registry';
import { STARTERS } from '@/core/projects/create';
import type { ProjectMode } from '@/core/toolchain/types';
import { fitsIn } from '@/core/snippets/types';
import { loadTemplate, TEMPLATES } from '@/core/templates/catalog';
import { THEMES } from '@/core/themes/themes';
import { listFiles, nameProblem, pathOf } from '@/core/vfs/vfs';
import { t } from '@/ui/strings';
import { getEngine } from './actions';
import { clearConsole } from './console';
import { openDialog, type PalettePage } from './dialogs';
import { useLayout, type PanelId } from './layout';
import { notify } from './notices';
import { isActive, run, stop, useRun } from './run';
import { useSettings } from './settings';
import { allSnippets, loadSnippets, useSnippets } from './snippets';
import { downloadProject, pickAndImport } from './transfer';
import { addNode, changeLanguage, closeTab, createAndOpen, openFile, openProject, renameProject, repository, saveAll, useWorkspace } from './workspace';

export interface Command extends Searchable {
  id: string;
  group?: string;
  keys?: string;
  hint?: string;
  checked?: boolean;
  /** Either does something or asks for a detail on another page. */
  action: (() => unknown) | PalettePage;
}

/** A page that asks for text instead of showing a list. */
export interface Prompt {
  label: string;
  initial: string;
  problem(value: string): string | null;
  submit(value: string): unknown;
}

const c = t.palette.commands;
const MODE_IDS: readonly ProjectMode[] = ['javascript', 'typescript', 'web'];

function activeNode() {
  const { project } = useWorkspace.getState();
  return project?.activeId ? project.nodes[project.activeId] : undefined;
}

/** Commands that make sense right now, so choosing one always does something. */
export function rootCommands(mobile: boolean): Command[] {
  const { project, readOnly } = useWorkspace.getState();
  if (!project) return [];
  const { sidebar, output, preview, maximized, focus, set, toggleMaximized, toggleFocus } = useLayout.getState();
  const web = project.mode === 'web';
  const node = activeNode();
  const canEdit = Boolean(node) && !readOnly;
  const g = t.palette.groups;
  const maximize = (panel: PanelId): Command => ({ id: `maximize-${panel}`, group: g.view, label: t.layout.maximize(panel), keywords: 'full size expand', action: () => toggleMaximized(panel) });
  const list: (Command | false)[] = [
    { id: 'run', group: g.run, label: c.run, keys: SHORTCUTS.run, keywords: 'execute start restart play', action: run },
    isActive(useRun.getState().status) && { id: 'stop', group: g.run, label: c.stop, keywords: 'cancel end kill', action: stop },
    { id: 'clear', group: g.run, label: c.clear, keywords: 'output log empty', action: clearConsole },

    canEdit && { id: 'format', group: g.edit, label: c.format, keys: SHORTCUTS.format, keywords: 'prettier indent tidy', action: () => getEngine()?.format() },
    canEdit && { id: 'snippet', group: g.edit, label: c.snippet, keywords: 'library code', action: 'snippet' },
    canEdit && { id: 'language', group: g.edit, label: c.language, keywords: 'javascript typescript html css json extension', action: 'language' },

    canEdit && { id: 'tab-focus', group: g.edit, label: c.tabFocus, hint: 'Ctrl M', keywords: 'keyboard accessibility leave move focus indent', action: () => getEngine()?.toggleTabFocus() },

    { id: 'go-to-file', group: g.files, label: c.goToFile, keywords: 'open switch tab', action: 'go-to-file' },
    !readOnly && { id: 'new-file', group: g.files, label: c.newFile, keywords: 'create add', action: 'new-file' },
    !readOnly && { id: 'new-folder', group: g.files, label: c.newFolder, keywords: 'create add directory', action: 'new-folder' },
    Boolean(node) && { id: 'close-file', group: g.files, label: c.closeFile, keywords: 'tab', action: () => node && closeTab(node.id) },
    !readOnly && { id: 'save', group: g.files, label: c.save, keys: SHORTCUTS.save, action: saveAll },

    { id: 'new-project', group: g.projects, label: c.newProject, keywords: 'create template playground javascript typescript web', action: 'new-project' },
    { id: 'open-project', group: g.projects, label: c.openProject, keywords: 'recent switch', action: 'open-project' },
    { id: 'manage-projects', group: g.projects, label: c.manageProjects, keywords: 'delete duplicate all list', action: () => openDialog('projects') },
    !readOnly && { id: 'rename-project', group: g.projects, label: c.renameProject, keywords: 'name title', action: 'rename-project' },
    { id: 'export', group: g.projects, label: c.exportProject, keywords: 'zip download backup', action: () => downloadProject(project.id) },
    { id: 'import', group: g.projects, label: c.importProject, keywords: 'zip upload open', action: pickAndImport },

    !mobile && { id: 'sidebar', group: g.view, label: t.layout.toggleSidebar, keys: SHORTCUTS.sidebar, keywords: 'hide show files explorer', action: () => set({ sidebar: !sidebar }) },
    !mobile && web && { id: 'preview', group: g.view, label: t.layout.togglePreview, keywords: 'hide show page', action: () => set({ preview: !preview }) },
    !mobile && { id: 'focus', group: g.view, label: focus ? t.layout.leaveFocus : t.layout.focus, keys: SHORTCUTS.focus, keywords: 'zen concentration distraction', action: toggleFocus },
    !mobile && {
      id: 'distribution',
      group: g.view,
      label: output === 'right' ? t.layout.outputBottom : t.layout.outputRight,
      keywords: 'layout distribution split position',
      action: () => set({ output: output === 'right' ? 'bottom' : 'right' }),
    },
    ...(mobile
      ? []
      : maximized
        ? [{ id: 'restore', group: g.view, label: t.layout.restore, keywords: 'minimize panels', action: () => set({ maximized: null }) }]
        : [maximize('editor'), maximize('console'), web && preview && maximize('preview')]),
    { id: 'theme', group: g.view, label: c.theme, keywords: 'color dark light appearance', action: 'theme' },
    { id: 'settings', group: g.view, label: c.settings, keys: SHORTCUTS.settings, keywords: 'preferences options font configuration', action: () => openDialog('settings') },
  ];
  return list.filter((item) => item !== false);
}

/** Details that a search can reach directly, without choosing their command first. */
export function directCommands(): Command[] {
  const prefixed = (title: string, commands: Command[]) => commands.map((command) => ({ ...command, label: `${title}: ${command.label}` }));
  return [...prefixed(c.goToFile, fileCommands()), ...prefixed(c.theme, themeCommands())];
}

const themeCommands = (): Command[] =>
  THEMES.map(({ id, label }) => ({ id: `theme:${id}`, label, checked: id === useSettings.getState().theme, action: () => useSettings.getState().update({ theme: id }) }));

function fileCommands(): Command[] {
  const { project } = useWorkspace.getState();
  if (!project) return [];
  return listFiles(project.nodes).map(({ id }) => ({
    id: `file:${id}`,
    label: pathOf(project.nodes, id),
    checked: id === project.activeId,
    action: () => {
      useLayout.getState().set({ mobileView: 'editor' });
      openFile(id);
      getEngine()?.focus();
    },
  }));
}

function languageCommands(): Command[] {
  const node = activeNode();
  if (!node) return [];
  const current = languageOf(node.name)?.id;
  return languages().map(({ id, label, extensions }) => ({
    id: `language:${id}`,
    label,
    hint: `.${extensions[0]}`,
    checked: id === current,
    action: () => id !== current && changeLanguage(node.id, id),
  }));
}

async function openCommands(): Promise<Command[]> {
  const current = useWorkspace.getState().project?.id;
  const projects = (await repository.list()).sort((a, b) => b.openedAt - a.openedAt);
  return projects.map(({ id, name, mode }) => ({
    id: `project:${id}`,
    label: name,
    hint: t.projects.modes[mode],
    checked: id === current,
    action: async () => {
      if (!(await openProject(id))) throw new Error(t.projects.missing);
    },
  }));
}

const newProjectCommands = (): Command[] => [
  ...MODE_IDS.map((mode) => ({ id: `blank:${mode}`, group: t.palette.groups.blank, label: t.projects.modes[mode], keywords: 'blank empty', action: () => createAndOpen(STARTERS[mode]) })),
  ...TEMPLATES.map((template) => ({
    id: `template:${template.id}`,
    group: t.palette.groups.templates,
    label: template.name,
    hint: t.projects.modes[template.mode],
    keywords: `${template.description} ${t.projects.modes[template.mode]}`,
    action: async () => {
      const seed = await loadTemplate(template).catch(() => {
        throw new Error(t.templates.failed);
      });
      await createAndOpen(seed);
    },
  })),
];

async function snippetCommands(): Promise<Command[]> {
  // The built-in snippets still work if the user's own cannot be read.
  await loadSnippets().catch(() => {});
  const node = activeNode();
  const language = node && languageOf(node.name)?.id;
  const { custom, favorites } = useSnippets.getState();
  return allSnippets(custom)
    .filter((snippet) => fitsIn(snippet.language, language))
    .sort((a, b) => Number(favorites.includes(b.id)) - Number(favorites.includes(a.id)))
    .map(({ id, name, description, category, code }) => ({
      id: `snippet:${id}`,
      label: name,
      hint: category,
      keywords: `${description} ${category}`,
      action: () => {
        useLayout.getState().set({ mobileView: 'editor' });
        if (getEngine()?.insert(code)) notify(t.snippets.inserted(name));
      },
    }));
}

export function listFor(page: PalettePage, mobile: boolean): Command[] | Promise<Command[]> {
  switch (page) {
    case 'new-project':
      return newProjectCommands();
    case 'open-project':
      return openCommands();
    case 'go-to-file':
      return fileCommands();
    case 'theme':
      return themeCommands();
    case 'language':
      return languageCommands();
    case 'snippet':
      return snippetCommands();
    default:
      return rootCommands(mobile);
  }
}

export function promptFor(page: PalettePage): Prompt | null {
  const { project } = useWorkspace.getState();
  if (!project) return null;
  if (page === 'rename-project') {
    return { label: t.projects.rename, initial: project.name, problem: (value) => (value.trim() ? null : t.palette.nameRequired), submit: (value) => renameProject(project.id, value) };
  }
  if (page !== 'new-file' && page !== 'new-folder') return null;
  const kind = page === 'new-file' ? 'file' : 'folder';
  // Next to the file being edited, like the explorer does.
  const parentId = activeNode()?.parentId ?? null;
  return {
    label: kind === 'file' ? t.newFile : t.newFolder,
    initial: '',
    problem: (value) => nameProblem(project.nodes, parentId, value, kind),
    submit: (value) => {
      addNode({ parentId, name: value, kind });
      if (kind === 'file') useLayout.getState().set({ mobileView: 'editor' });
    },
  };
}
