import clsx from 'clsx';
import { FileCode2, Files, MonitorPlay, SquareTerminal, X } from 'lucide-react';
import { Tooltip } from 'radix-ui';
import { useEffect, useState } from 'react';
import { Group, Panel, Separator, type Layout } from 'react-resizable-panels';
import { STARTERS } from '@/core/projects/create';
import { ConsolePane } from '@/features/console/ConsolePane';
import { EditorPane } from '@/features/editor/EditorPane';
import { ProjectsDialog } from '@/features/projects/ProjectsDialog';
import { TemplatesDialog } from '@/features/projects/TemplatesDialog';
import { PreviewPane } from '@/features/preview/PreviewPane';
import { startBackgroundWork } from '@/state/background';
import { useLayout, type MobileView, type PanelId } from '@/state/layout';
import { useNotices } from '@/state/notices';
import { useRun } from '@/state/run';
import { openLastProject, useWorkspace } from '@/state/workspace';
import { Button } from '@/ui/controls';
import { t } from '@/ui/strings';
import { Sidebar } from './Sidebar';
import { StatusBar } from './StatusBar';
import { TopBar } from './TopBar';
import { useMobile } from './useMobile';
import { useShortcuts } from './useShortcuts';

export function App() {
  const [failed, setFailed] = useState(false);
  const mode = useWorkspace((s) => s.project?.mode);
  const readOnly = useWorkspace((s) => s.readOnly);
  useShortcuts();

  useEffect(() => startBackgroundWork(), []);
  useEffect(() => {
    openLastProject(STARTERS.javascript).catch(() => setFailed(true));
    void navigator.storage?.persist?.();
  }, []);

  return (
    <Tooltip.Provider delayDuration={500} skipDelayDuration={200}>
      <div className="flex h-dvh flex-col">
        <TopBar />
        {readOnly && (
          <p role="status" className="shrink-0 border-b border-line bg-raised px-3 py-1.5 text-warn">
            {t.projects.readOnly}
          </p>
        )}
        <main className="relative flex min-h-0 flex-1">
          {failed && (
            <div className="grid flex-1 place-content-center justify-items-center gap-3 p-6 text-center">
              <p className="max-w-sm text-muted">{t.storageFailed}</p>
              <Button onClick={() => location.reload()}>{t.retry}</Button>
            </div>
          )}
          {mode && <Workbench web={mode === 'web'} />}
        </main>
        <MobileNav web={mode === 'web'} />
        <StatusBar />
      </div>
      <ProjectsDialog />
      <TemplatesDialog />
      <Notices />
    </Tooltip.Provider>
  );
}

/**
 * All panels stay mounted in the same place at all times. Maximizing, hiding and the mobile views
 * only change CSS, because moving an iframe in the document would reload the previewed page.
 */
function Workbench({ web }: { web: boolean }) {
  const { sidebar, preview, output, maximized, mobileView, sizes, saveSizes } = useLayout();
  const mobile = useMobile();
  const status = useRun((s) => s.status);
  const direction = output === 'right' ? 'horizontal' : 'vertical';
  const showPreview = web && preview;
  const showSidebar = !mobile && sidebar && !maximized;
  const onSaved = (group: string) => (layout: Layout) => saveSizes(group, layout);
  const main = `main:${web ? 'web' : 'script'}`;
  /** A maximized panel covers the whole work area; the others stay in place, but hidden. */
  const placement = (id: PanelId) => {
    const shown = mobile ? mobileView === id : maximized === id;
    const hidden = mobile ? !shown : maximized !== null && !shown;
    return clsx(
      shown ? 'absolute inset-0 z-10' : 'h-full',
      // Monaco forces its scrollbars visible, so opacity hides what visibility cannot.
      hidden && 'pointer-events-none invisible opacity-0',
    );
  };

  return (
    <>
      {mobile && mobileView === 'files' && (
        <div className="w-full">
          <Sidebar />
        </div>
      )}
      <Group
        className={clsx('min-w-0 flex-1', mobile && mobileView === 'files' && 'hidden!')}
        defaultLayout={showSidebar ? sizes.shell : undefined}
        onLayoutChanged={(layout) => layout.sidebar && saveSizes('shell', layout)}
      >
        {showSidebar && (
          <Panel id="sidebar" defaultSize={240} minSize={180} maxSize={460} groupResizeBehavior="preserve-pixel-size">
            <Sidebar />
          </Panel>
        )}
        {showSidebar && <Separator aria-label="Resize sidebar" className="w-px bg-line outline-none focus-visible:bg-accent" />}
        <Panel id="work" minSize="30%">
          <div className="relative h-full">
            <Group key={main} orientation={direction} defaultLayout={sizes[main]} onLayoutChanged={onSaved(main)}>
              <Panel id="editor" defaultSize={web ? '46%' : '58%'} minSize="15%">
                <div className={placement('editor')}>
                  <EditorPane />
                </div>
              </Panel>
              <Separator
                aria-label="Resize results"
                data-status={status}
                data-testid="run-rail"
                className={clsx('rail outline-none focus-visible:bg-accent', direction === 'horizontal' ? 'w-[2px]' : 'h-[2px]')}
              />
              <Panel id="results" minSize="15%">
                <Group orientation="vertical" defaultLayout={showPreview ? sizes.results : undefined} onLayoutChanged={showPreview ? onSaved('results') : undefined}>
                  {web && (
                    <Panel id="preview" defaultSize="68%" minSize="15%" className={clsx(!showPreview && !mobile && 'hidden!')}>
                      <div className={placement('preview')}>
                        <PreviewPane />
                      </div>
                    </Panel>
                  )}
                  {web && <Separator aria-label="Resize console" className={clsx('h-px bg-line outline-none focus-visible:bg-accent', !showPreview && 'hidden')} />}
                  <Panel id="console" minSize="10%">
                    <div className={placement('console')}>
                      <ConsolePane />
                    </div>
                  </Panel>
                </Group>
              </Panel>
            </Group>
          </div>
        </Panel>
      </Group>
    </>
  );
}

function MobileNav({ web }: { web: boolean }) {
  const { mobileView, set } = useLayout();
  const items: { id: MobileView; icon: typeof Files }[] = [
    { id: 'files', icon: Files },
    { id: 'editor', icon: FileCode2 },
    ...(web ? [{ id: 'preview' as const, icon: MonitorPlay }] : []),
    { id: 'console', icon: SquareTerminal },
  ];
  return (
    <nav aria-label="Panels" className="flex h-14 shrink-0 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
      {items.map(({ id, icon: Icon }) => (
        <button
          key={id}
          type="button"
          aria-pressed={mobileView === id}
          onClick={() => set({ mobileView: id })}
          className={clsx('flex flex-1 flex-col items-center justify-center gap-0.5 text-2xs', mobileView === id ? 'text-accent' : 'text-muted')}
        >
          <Icon size={18} strokeWidth={1.75} aria-hidden />
          {t.mobile[id]}
        </button>
      ))}
    </nav>
  );
}

function Notices() {
  const { notices, dismiss } = useNotices();
  return (
    <div aria-live="polite" className="fixed right-3 bottom-9 z-50 flex w-80 max-w-[calc(100vw-1.5rem)] flex-col gap-2 max-md:bottom-17">
      {notices.map(({ id, kind, message }) => (
        <div
          key={id}
          role={kind === 'error' ? 'alert' : 'status'}
          className={clsx('flex items-start gap-2 rounded-md border bg-raised py-2 pr-1.5 pl-3', kind === 'error' ? 'border-error' : 'border-line')}
        >
          <p className="min-w-0 flex-1 break-words">{message}</p>
          <button type="button" aria-label={t.close} className="rounded p-1 text-muted hover:text-text" onClick={() => dismiss(id)}>
            <X size={13} aria-hidden />
          </button>
        </div>
      ))}
    </div>
  );
}
