import clsx from 'clsx';
import { FileCode2, Files, MonitorPlay, SquareTerminal } from 'lucide-react';
import { Tooltip } from 'radix-ui';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Group, Panel, Separator, useGroupRef, usePanelRef, type Layout } from 'react-resizable-panels';
import { STARTERS } from '@/core/projects/create';
import { ConsolePane } from '@/features/console/ConsolePane';
import { EditorPane, useEditorStatus } from '@/features/editor/EditorPane';
import { PreviewPane } from '@/features/preview/PreviewPane';
import { startBackgroundWork } from '@/state/background';
import { useDialogs } from '@/state/dialogs';
import { useLayout, type MobileView, type PanelId } from '@/state/layout';
import { useNotices } from '@/state/notices';
import { useRun } from '@/state/run';
import { openLastProject, useWorkspace } from '@/state/workspace';
import { Button } from '@/ui/controls';
import { ErrorBoundary } from '@/ui/ErrorBoundary';
import { t } from '@/ui/strings';
import { Sidebar } from './Sidebar';
import { StatusBar } from './StatusBar';
import { TopBar } from './TopBar';
import { useMobile } from './useMobile';
import { useShortcuts } from './useShortcuts';

const Overlays = lazy(() => import('./Overlays'));

export function App() {
  const [failed, setFailed] = useState(false);
  const mode = useWorkspace((s) => s.project?.mode);
  const readOnly = useWorkspace((s) => s.readOnly);
  const mobile = useMobile();
  const focus = useLayout((s) => s.focus) && !mobile;
  useShortcuts();

  useEffect(() => startBackgroundWork(), []);
  useEffect(() => {
    openLastProject(STARTERS.javascript).catch(() => setFailed(true));
    void navigator.storage?.persist?.();
  }, []);

  return (
    <Tooltip.Provider delayDuration={500} skipDelayDuration={200}>
      <div className="flex h-dvh flex-col">
        {!focus && <TopBar />}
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
        {!focus && <StatusBar />}
      </div>
      <LazyOverlays />
    </Tooltip.Provider>
  );
}

/** Loads once the editor is ready, or earlier if something needs to be shown. */
function LazyOverlays() {
  const ready = useEditorStatus((state) => state.ready);
  const needed = useDialogs((state) => state.open !== null);
  const noticed = useNotices((state) => state.notices.length > 0);
  const [wanted, setWanted] = useState(false);
  useEffect(() => {
    if (ready || needed || noticed) setWanted(true);
  }, [ready, needed, noticed]);
  if (!wanted) return null;
  return (
    <ErrorBoundary
      fallback={
        <p role="alert" className="fixed right-3 bottom-9 z-50 w-80 rounded-md border border-error bg-raised px-3 py-2 max-md:bottom-17">
          {t.overlaysFailed}
        </p>
      }
    >
      <Suspense fallback={null}>
        <Overlays />
      </Suspense>
    </ErrorBoundary>
  );
}

/** Share of the first panel in each group, in percent. */
const FIRST_SIZES = { editor: { web: 46, script: 58 }, preview: 68 };
const SIDEBAR_PX = 240;

/**
 * All panels stay mounted in the same place at all times. Maximizing, hiding and the mobile views
 * only change CSS, because moving an iframe in the document would reload the previewed page.
 */
function Workbench({ web }: { web: boolean }) {
  const { sidebar, preview, output, maximized, mobileView, focus, resets, sizes, saveSizes } = useLayout();
  const mobile = useMobile();
  const status = useRun((s) => s.status);
  const direction = output === 'right' ? 'horizontal' : 'vertical';
  const showPreview = web && preview;
  const showSidebar = !mobile && sidebar && !maximized && !focus;
  const onSaved = (group: string) => (layout: Layout) => saveSizes(group, layout);
  const main = `main:${web ? 'web' : 'script'}`;
  const editorShare = FIRST_SIZES.editor[web ? 'web' : 'script'];
  const sidebarPanel = usePanelRef();
  const mainGroup = useGroupRef();
  const resultsGroup = useGroupRef();
  // Mounting the groups again would be simpler, but it would also reload the previewed page.
  useEffect(() => {
    if (!resets) return;
    sidebarPanel.current?.resize(SIDEBAR_PX);
    mainGroup.current?.setLayout({ editor: editorShare, results: 100 - editorShare });
    if (web) resultsGroup.current?.setLayout({ preview: FIRST_SIZES.preview, console: 100 - FIRST_SIZES.preview });
    // Only a restore should do this, not a change of project mode.
  }, [resets]);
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
          <Panel id="sidebar" panelRef={sidebarPanel} defaultSize={SIDEBAR_PX} minSize={180} maxSize={460} groupResizeBehavior="preserve-pixel-size">
            <Sidebar />
          </Panel>
        )}
        {showSidebar && <Separator aria-label={t.layout.resizeSidebar} className="w-px bg-line outline-none focus-visible:bg-accent" />}
        <Panel id="work" minSize="30%">
          <div className="relative h-full">
            <Group key={main} groupRef={mainGroup} orientation={direction} defaultLayout={sizes[main]} onLayoutChanged={onSaved(main)}>
              <Panel id="editor" defaultSize={`${editorShare}%`} minSize="15%">
                <div className={placement('editor')}>
                  <EditorPane />
                </div>
              </Panel>
              <Separator
                aria-label={t.layout.resizeResults}
                data-status={status}
                data-testid="run-rail"
                className={clsx('rail outline-none focus-visible:bg-accent', direction === 'horizontal' ? 'w-[2px]' : 'h-[2px]')}
              />
              <Panel id="results" minSize="15%">
                <Group groupRef={resultsGroup} orientation="vertical" defaultLayout={showPreview ? sizes.results : undefined} onLayoutChanged={showPreview ? onSaved('results') : undefined}>
                  {web && (
                    <Panel id="preview" defaultSize={`${FIRST_SIZES.preview}%`} minSize="15%" className={clsx(!showPreview && !mobile && 'hidden!')}>
                      <div className={placement('preview')}>
                        <PreviewPane />
                      </div>
                    </Panel>
                  )}
                  {web && <Separator aria-label={t.layout.resizeConsole} className={clsx('h-px bg-line outline-none focus-visible:bg-accent', !showPreview && 'hidden')} />}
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
    <nav aria-label={t.layout.panels} className="flex h-14 shrink-0 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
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
