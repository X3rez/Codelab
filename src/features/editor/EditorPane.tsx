import { Maximize2, Minimize2, Play, Shrink, WandSparkles, X } from 'lucide-react';
import clsx from 'clsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { SHORTCUTS } from '@/core/commands/shortcuts';
import { useMobile } from '@/features/shell/useMobile';
import type { EditorEngine } from '@/editor/engine';
import { listFiles, pathOf } from '@/core/vfs/vfs';
import { getEngine, setEngine } from '@/state/actions';
import { create } from 'zustand';
import { useLayout } from '@/state/layout';
import { notify } from '@/state/notices';
import { run, useRun } from '@/state/run';
import { useSettings } from '@/state/settings';
import { closeTab, openFile, setContent, useWorkspace } from '@/state/workspace';
import { Button, IconButton } from '@/ui/controls';
import { FileIcon } from '@/ui/FileIcon';
import { t } from '@/ui/strings';

export const useEditorStatus = create<{ ready: boolean; line: number; column: number; selected: number }>()(() => ({ ready: false, line: 1, column: 1, selected: 0 }));

let loading: Promise<EditorEngine> | null = null;

/** Monaco loads once per session, after the interface is on screen. */
function loadEngine(): Promise<EditorEngine> {
  loading ??= import('@/editor/engine').then(({ EditorEngine: Engine }) => {
    const engine = new Engine({
      onChange: setContent,
      onCursor: (position) => useEditorStatus.setState(position),
      onProblems: (problems) => useRun.setState({ problems }),
      onFormatError: (reason) => notify(t.formatFailed(reason), 'error'),
    });
    setEngine(engine);
    return engine;
  });
  loading.catch(() => (loading = null));
  return loading;
}

/** Keeps the engine's models, active file and options in step with the stores. */
function connect(engine: EditorEngine): () => void {
  const syncFiles = () => {
    const { project, contents, readOnly } = useWorkspace.getState();
    if (!project) return;
    const files = listFiles(project.nodes).map((node) => ({ id: node.id, path: pathOf(project.nodes, node.id), content: contents[node.id] ?? '' }));
    engine.sync(files, project.mode);
    engine.open(project.activeId);
    engine.configure(useSettings.getState(), readOnly);
  };
  syncFiles();
  const stopWorkspace = useWorkspace.subscribe((state, previous) => {
    const { project } = state;
    if (project?.nodes !== previous.project?.nodes || project?.id !== previous.project?.id || state.readOnly !== previous.readOnly) syncFiles();
    else if (project?.activeId !== previous.project?.activeId) {
      engine.open(project?.activeId ?? null);
      engine.focus();
    }
  });
  const stopSettings = useSettings.subscribe((settings) => engine.configure(settings, useWorkspace.getState().readOnly));
  return () => {
    stopWorkspace();
    stopSettings();
  };
}

export function EditorPane() {
  const container = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [tries, setTries] = useState(0);
  const activeId = useWorkspace((s) => s.project?.activeId ?? null);

  useEffect(() => {
    let cancelled = false;
    let disconnect = () => {};
    loadEngine().then(
      (engine) => {
        if (cancelled || !container.current) return;
        engine.mount(container.current, useSettings.getState());
        disconnect = connect(engine);
        engine.focus();
        setState('ready');
        useEditorStatus.setState({ ready: true });
      },
      () => !cancelled && setState('failed'),
    );
    return () => {
      cancelled = true;
      disconnect();
      getEngine()?.unmount();
    };
  }, [tries]);

  return (
    <section aria-label={t.editor} className="flex h-full min-w-0 flex-col bg-bg">
      <Tabs />
      <div id="editor-panel" className="relative min-h-0 flex-1">
        <div ref={container} className={clsx('absolute inset-0', (!activeId || state !== 'ready') && 'invisible')} />
        {state === 'loading' && <p className="absolute top-3 left-5 text-muted" role="status">{t.loadingEditor}</p>}
        {state === 'failed' && (
          <div className="absolute inset-0 grid place-content-center justify-items-center gap-3 p-6 text-center">
            <p className="text-muted">{t.editorFailed}</p>
            <Button
              onClick={() => {
                setState('loading');
                setTries((n) => n + 1);
              }}
            >
              {t.retry}
            </Button>
          </div>
        )}
        {state === 'ready' && !activeId && (
          <div className="absolute inset-0 grid place-content-center gap-1 p-6 text-center">
            <p className="font-medium">{t.noFile}</p>
            <p className="text-muted">{t.noFileHint}</p>
          </div>
        )}
      </div>
    </section>
  );
}

function Tabs() {
  const project = useWorkspace((s) => s.project);
  const dirty = useWorkspace((s) => s.dirty);
  const maximized = useLayout((s) => s.maximized);
  const mobile = useMobile();
  const focus = useLayout((s) => s.focus) && !mobile;
  const list = useRef<HTMLDivElement>(null);
  const tabs = useMemo(() => (project?.openTabs ?? []).flatMap((id) => project?.nodes[id] ?? []), [project?.openTabs, project?.nodes]);
  const activeId = project?.activeId;

  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeId]);

  return (
    <div className="flex h-9 shrink-0 items-stretch border-b border-line bg-surface">
      <div
        ref={list}
        role="tablist"
        aria-label={t.openFiles}
        className="flex min-w-0 flex-1 overflow-x-auto [scrollbar-width:none]"
        onKeyDown={(event) => {
          if (event.key === 'Delete' && activeId) {
            closeTab(activeId);
            requestAnimationFrame(() => list.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus());
            return;
          }
          const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
          const next = step && tabs[tabs.findIndex((tab) => tab.id === activeId) + step];
          if (!next) return;
          openFile(next.id);
          list.current?.querySelector<HTMLElement>(`[data-tab="${next.id}"]`)?.focus();
        }}
      >
        {tabs.map((tab) => {
          const active = tab.id === activeId;
          const path = project ? pathOf(project.nodes, tab.id) : tab.name;
          return (
            <div
              key={tab.id}
              role="presentation"
              className={clsx('group flex shrink-0 items-center border-r border-line', active ? 'bg-bg text-text shadow-[inset_0_2px_0_var(--c-accent)]' : 'text-muted hover:text-text')}
              onAuxClick={(event) => event.button === 1 && closeTab(tab.id)}
            >
              <button
                type="button"
                role="tab"
                data-tab={tab.id}
                aria-selected={active}
                aria-controls="editor-panel"
                aria-keyshortcuts="Delete"
                tabIndex={active ? 0 : -1}
                title={path}
                className="flex h-full items-center gap-2 pr-1 pl-3 text-sm"
                onClick={() => openFile(tab.id)}
              >
                <FileIcon name={tab.name} />
                {tab.name}
                {dirty.has(tab.id) && <span className="sr-only">, {t.explorer.unsaved}</span>}
              </button>
              {/* Tab lists may only hold tabs, so this is for pointers. The Delete key and the palette do the same. */}
              <button type="button" aria-hidden tabIndex={-1} title={`${t.close} ${tab.name}`} className="relative mr-1.5 grid size-5 place-items-center rounded hover:bg-raised" onClick={() => closeTab(tab.id)}>
                {dirty.has(tab.id) && <span className="size-2 rounded-full bg-accent group-hover:hidden" />}
                <X
                  size={13}
                  aria-hidden
                  className={clsx(dirty.has(tab.id) ? 'hidden group-hover:block' : !active && 'opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100')}
                />
              </button>
            </div>
          );
        })}
      </div>
      <div className="flex items-center px-1">
        {/* Focus mode hides the top bar, so its two essential actions move here. */}
        {focus && <IconButton icon={Play} label={t.run} keys={SHORTCUTS.run} className="text-accent!" onClick={run} />}
        {focus && <IconButton icon={Shrink} label={t.layout.leaveFocus} keys={SHORTCUTS.focus} onClick={() => useLayout.getState().toggleFocus()} />}
        <IconButton icon={WandSparkles} label={t.format} keys={SHORTCUTS.format} disabled={!activeId} onClick={() => void getEngine()?.format()} />
        <IconButton
          className="max-md:hidden"
          icon={maximized === 'editor' ? Minimize2 : Maximize2}
          label={maximized === 'editor' ? t.layout.restore : t.layout.maximize('editor')}
          onClick={() => useLayout.getState().toggleMaximized('editor')}
        />
      </div>
    </div>
  );
}
