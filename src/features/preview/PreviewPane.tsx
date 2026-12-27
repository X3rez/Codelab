import clsx from 'clsx';
import { AppWindow, Globe, GlobeLock, Maximize2, Minimize2, Monitor, MonitorSmartphone, MoveDiagonal2, PictureInPicture2, RotateCw, Scan, Smartphone, Tablet, type LucideIcon } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLayout, VIEWPORTS, type ViewportPreset } from '@/state/layout';
import { notify } from '@/state/notices';
import { run, setPreviewContainer, stop, useRun } from '@/state/run';
import { setAllowNetwork, useWorkspace } from '@/state/workspace';
import { Button, IconButton, MenuButton } from '@/ui/controls';
import { t } from '@/ui/strings';

const PRESETS: { id: ViewportPreset; icon: LucideIcon }[] = [
  { id: 'fit', icon: Scan },
  { id: 'desktop', icon: Monitor },
  { id: 'tablet', icon: Tablet },
  { id: 'mobile', icon: Smartphone },
  { id: 'custom', icon: MoveDiagonal2 },
];

export function PreviewPane() {
  const pane = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const [detached, setDetached] = useState<Window | null>(null);
  const [available, setAvailable] = useState({ width: 0, height: 0 });
  const { viewport, customViewport, maximized } = useLayout();
  const allowNetwork = useWorkspace((s) => s.project?.allowNetwork ?? false);
  const readOnly = useWorkspace((s) => s.readOnly);
  const status = useRun((s) => s.status);

  useLayoutEffect(() => {
    setPreviewContainer(() => frame.current);
    return () => setPreviewContainer(() => null);
  }, []);

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => entry && setAvailable({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // The separate window is a CodeLab page that only holds the same sandboxed iframe.
  useEffect(() => {
    if (!detached) return;
    setPreviewContainer(() => (detached.closed ? frame.current : detached.document.querySelector<HTMLElement>('#preview')));
    run();
    const watch = setInterval(() => detached.closed && setDetached(null), 300);
    return () => {
      clearInterval(watch);
      stop();
      setPreviewContainer(() => frame.current);
      if (!detached.closed) detached.close();
      if (frame.current) run();
    };
  }, [detached]);

  const detach = () => {
    const popup = window.open('/preview.html', 'codelab-preview', 'popup,width=1000,height=720');
    if (!popup) return notify(t.preview.popupBlocked, 'error');
    popup.addEventListener('load', () => popup.document.querySelector('#preview') && setDetached(popup), { once: true });
  };

  const size = viewport === 'fit' ? null : viewport === 'custom' ? customViewport : VIEWPORTS[viewport];
  const scale = size && available.width ? Math.min(1, available.width / size.width, available.height / size.height) : 1;
  const Current = PRESETS.find((preset) => preset.id === viewport)?.icon ?? Scan;
  const idle = status === 'idle' || status === 'stopped';

  return (
    <section ref={pane} aria-label={t.preview.title} className="flex h-full min-w-0 flex-col bg-bg">
      <header className="flex h-9 shrink-0 items-center gap-0.5 border-b border-line bg-surface pr-1 pl-3">
        <h2 className="mr-auto truncate text-sm font-semibold">{t.preview.title}</h2>
        {size && (
          <span className="flex items-center text-xs text-muted tabular-nums" data-testid="viewport-size">
            {viewport === 'custom' ? (
              <>
                <SizeInput label={t.preview.width} value={customViewport.width} onChange={(width) => useLayout.getState().set({ customViewport: { ...customViewport, width } })} />
                ×
                <SizeInput label={t.preview.height} value={customViewport.height} onChange={(height) => useLayout.getState().set({ customViewport: { ...customViewport, height } })} />
              </>
            ) : (
              `${size.width} × ${size.height}`
            )}
            {scale < 1 && <span className="px-1.5">{Math.round(scale * 100)}%</span>}
          </span>
        )}
        <MenuButton
          align="end"
          items={PRESETS.map(({ id, icon }) => ({ label: t.preview.viewports[id], icon, checked: id === viewport, onSelect: () => useLayout.getState().set({ viewport: id }) }))}
        >
          <button type="button" aria-label={t.preview.viewport} title={t.preview.viewports[viewport]} className="grid size-7 place-items-center rounded text-muted hover:bg-raised hover:text-text">
            {viewport === 'fit' ? <MonitorSmartphone size={15} strokeWidth={1.75} aria-hidden /> : <Current size={15} strokeWidth={1.75} aria-hidden />}
          </button>
        </MenuButton>
        <IconButton
          icon={allowNetwork ? Globe : GlobeLock}
          active={allowNetwork}
          label={allowNetwork ? t.preview.networkOn : t.preview.networkOff}
          disabled={readOnly}
          onClick={() => {
            setAllowNetwork(!allowNetwork);
            if (!idle) run();
          }}
        />
        <IconButton icon={RotateCw} label={t.preview.refresh} onClick={run} />
        <IconButton icon={PictureInPicture2} label={detached ? t.preview.attach : t.preview.detach} active={Boolean(detached)} onClick={() => (detached ? setDetached(null) : detach())} />
        <IconButton icon={AppWindow} label={t.preview.fullscreen} disabled={Boolean(detached)} onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : pane.current?.requestFullscreen())} />
        <IconButton
          className="max-md:hidden"
          icon={maximized === 'preview' ? Minimize2 : Maximize2}
          label={maximized === 'preview' ? t.layout.restore : t.layout.maximize('preview')}
          onClick={() => useLayout.getState().toggleMaximized('preview')}
        />
      </header>
      <div className={clsx('relative min-h-0 flex-1 overflow-hidden', size && 'p-3')}>
        <div ref={stage} className="relative h-full w-full overflow-hidden">
          <div
            ref={frame}
            data-testid="preview-frame"
            className={clsx('preview-frame absolute top-0', size ? 'left-1/2 origin-top outline outline-line' : 'inset-0', (idle || detached) && 'invisible')}
            style={size ? { width: size.width, height: size.height, transform: `translateX(-50%) scale(${scale})` } : undefined}
          />
        </div>
        {detached ? (
          <div className="absolute inset-0 grid place-content-center justify-items-center gap-3 p-6 text-center">
            <p className="text-muted">{t.preview.detached}</p>
            <Button onClick={() => setDetached(null)}>{t.preview.attach}</Button>
          </div>
        ) : (
          idle && <p className="absolute top-2.5 left-3 text-muted">{t.preview.empty}</p>
        )}
      </div>
    </section>
  );
}

function SizeInput({ label, value, onChange }: { label: string; value: number; onChange(value: number): void }) {
  const [draft, setDraft] = useState(String(value));
  const commit = () => {
    const number = Math.round(Math.min(3840, Math.max(200, Number(draft) || value)));
    setDraft(String(number));
    onChange(number);
  };
  return (
    <input
      aria-label={label}
      inputMode="numeric"
      value={draft}
      onChange={(event) => setDraft(event.target.value.replace(/\D/g, ''))}
      onBlur={commit}
      onKeyDown={(event) => event.key === 'Enter' && commit()}
      className="mx-0.5 h-5 w-11 rounded border border-line bg-bg text-center text-text"
    />
  );
}
