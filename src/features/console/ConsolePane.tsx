import { useVirtualizer } from '@tanstack/react-virtual';
import clsx from 'clsx';
import { Check, CircleX, Copy, Info, Maximize2, Minimize2, Search, Trash2, TriangleAlert, type LucideIcon } from 'lucide-react';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { LEVELS, type ConsoleLevel, type TableData } from '@/core/console/protocol';
import { goTo, getEngine } from '@/state/actions';
import { clearConsole, useConsole, type ConsoleEntry, type ConsoleFilter } from '@/state/console';
import { useLayout } from '@/state/layout';
import { notify } from '@/state/notices';
import { useRun } from '@/state/run';
import { useSettings } from '@/state/settings';
import { useEditorStatus } from '@/features/editor/EditorPane';
import { useWorkspace } from '@/state/workspace';
import { IconButton } from '@/ui/controls';
import { FileIcon } from '@/ui/FileIcon';
import { t } from '@/ui/strings';
import { entryText } from './text';
import { ValueView } from './ValueView';

const LEVEL_STYLE: Record<ConsoleLevel, { icon?: LucideIcon; className: string }> = {
  log: { className: '' },
  debug: { className: 'text-muted' },
  info: { icon: Info, className: '[&>svg]:text-info' },
  warn: { icon: TriangleAlert, className: 'bg-warn/8 [&>svg]:text-warn' },
  error: { icon: CircleX, className: 'bg-error/8 [&>svg]:text-error' },
};

export function ConsolePane() {
  const tab = useLayout((s) => s.consoleTab);
  const maximized = useLayout((s) => s.maximized === 'console');
  const hasTypeScript = useWorkspace((s) => Object.values(s.project?.nodes ?? {}).some((n) => n.name.endsWith('.ts')));
  const problems = useRun((s) => s.problems.length);
  const status = useRun((s) => s.status);
  const ms = useRun((s) => s.ms);
  const tabs = [
    { id: 'console', label: t.console.title },
    { id: 'problems', label: t.console.problems, count: problems },
    ...(hasTypeScript ? ([{ id: 'compiled', label: t.console.compiled }] as const) : []),
  ] as const;
  const current = tabs.some((item) => item.id === tab) ? tab : 'console';

  return (
    <section aria-label={t.console.title} className="flex h-full min-w-0 flex-col bg-bg">
      <header className="flex h-9 shrink-0 items-center border-b border-line bg-surface pr-1">
        <div role="tablist" aria-label="Results" className="flex h-full min-w-0">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={current === item.id}
              onClick={() => useLayout.getState().set({ consoleTab: item.id })}
              className={clsx('flex h-full items-center gap-1.5 px-3 whitespace-nowrap', current === item.id ? 'font-semibold text-text' : 'text-muted hover:text-text')}
            >
              {item.label}
              {'count' in item && item.count > 0 && <span className="text-xs tabular-nums text-warn">{item.count}</span>}
            </button>
          ))}
        </div>
        <span className="ml-auto truncate px-2 text-xs text-muted tabular-nums" role="status" data-testid="run-status" data-status={status}>
          {t.status[status]}
          {ms !== null && ` · ${ms < 1000 ? `${ms.toFixed(ms < 10 ? 1 : 0)} ms` : `${(ms / 1000).toFixed(2)} s`}`}
        </span>
        <IconButton className="max-md:hidden" icon={maximized ? Minimize2 : Maximize2} label={maximized ? t.layout.restore : t.layout.maximize('console')} onClick={() => useLayout.getState().toggleMaximized('console')} />
      </header>
      <div className="min-h-0 flex-1">
        {current === 'console' && <Output />}
        {current === 'problems' && <Problems />}
        {current === 'compiled' && <Compiled />}
      </div>
    </section>
  );
}

function Output() {
  const { entries, filter, search } = useConsole();
  const hasRun = useRun((s) => s.status === 'success' || s.status === 'live');
  const scroller = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const [copied, setCopied] = useState(false);

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (filter === 'all' && !query) return entries;
    return entries.filter((entry) => (filter === 'all' || entry.level === filter) && (!query || entryText(entry).toLowerCase().includes(query)));
  }, [entries, filter, search]);

  const virtualizer = useVirtualizer({
    count: visible.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => 27,
    getItemKey: (index) => visible[index]?.id ?? index,
    overscan: 12,
  });

  useEffect(() => {
    if (following.current && visible.length) virtualizer.scrollToIndex(visible.length - 1, { align: 'end' });
  }, [visible.length, virtualizer]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(visible.map(entryText).join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      notify(t.console.copyFailed, 'error');
    }
  };

  const filters: ConsoleFilter[] = ['all', ...LEVELS];
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-9 shrink-0 items-center gap-1 border-b border-line px-1.5">
        <select
          aria-label="Message type"
          value={filter}
          onChange={(event) => useConsole.setState({ filter: event.target.value as ConsoleFilter })}
          className="h-6 rounded bg-surface px-1 text-xs text-text"
        >
          {filters.map((id) => (
            <option key={id} value={id}>
              {t.console.filters[id]}
            </option>
          ))}
        </select>
        <label className="flex h-6 min-w-0 flex-1 items-center gap-1.5 rounded px-1.5 text-muted focus-within:bg-surface">
          <Search size={13} aria-hidden className="shrink-0" />
          <input
            type="search"
            aria-label={t.console.search}
            placeholder={t.console.search}
            value={search}
            onChange={(event) => useConsole.setState({ search: event.target.value })}
            className="min-w-0 flex-1 bg-transparent text-xs text-text outline-none placeholder:text-muted"
          />
        </label>
        <IconButton icon={copied ? Check : Copy} size={14} label={copied ? t.console.copied : t.console.copy} disabled={!visible.length} onClick={() => void copy()} />
        <IconButton icon={Trash2} size={14} label={t.clearOutput} disabled={!entries.length} onClick={clearConsole} />
      </div>
      <div
        ref={scroller}
        role="log"
        aria-label={t.console.title}
        tabIndex={0}
        className="min-h-0 flex-1 overflow-auto font-mono text-[12.5px] leading-5"
        onScroll={({ currentTarget: el }) => (following.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40)}
      >
        {!visible.length && <p className="px-3 py-2.5 font-sans text-sm text-muted">{entries.length ? t.console.noMatches : hasRun ? t.console.noOutput : t.console.empty}</p>}
        <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
          {virtualizer.getVirtualItems().map((item) => {
            const entry = visible[item.index];
            return (
              entry && (
                <div key={item.key} data-index={item.index} ref={virtualizer.measureElement} className="absolute top-0 left-0 w-full" style={{ transform: `translateY(${item.start}px)` }}>
                  <Entry entry={entry} />
                </div>
              )
            );
          })}
        </div>
      </div>
    </div>
  );
}

function Entry({ entry }: { entry: ConsoleEntry }) {
  const { content, level, location } = entry;
  const { icon: Icon, className } = LEVEL_STYLE[level];
  const depth = content.type === 'message' ? content.message.depth : 0;
  return (
    <div data-level={level} className={clsx('flex items-start gap-2 border-b border-line/50 py-[3px] pr-3', className)} style={{ paddingLeft: 12 + depth * 14 }}>
      {Icon ? <Icon size={13} className="mt-[3.5px] shrink-0" aria-label={level} /> : <span className="w-[13px] shrink-0" />}
      <div className="min-w-0 flex-1">
        <EntryBody entry={entry} />
      </div>
      {location && (
        <button type="button" onClick={() => goTo(location)} className="shrink-0 text-xs text-muted hover:text-text hover:underline">
          {location.path}:{location.line}
        </button>
      )}
    </div>
  );
}

function EntryBody({ entry: { content } }: { entry: ConsoleEntry }) {
  if (content.type === 'system') return <span className="font-sans text-sm">{content.text}</span>;
  if (content.type === 'diagnostic') {
    const { code, message, path } = content.diagnostic;
    return (
      <span className="break-words whitespace-pre-wrap">
        {code && <span className="text-muted">{code} </span>}
        {message}
        {path && !content.diagnostic.line && <span className="text-muted"> ({path})</span>}
      </span>
    );
  }
  const { message, frames } = content;
  if (message.table) return <Table table={message.table} />;
  return (
    <>
      {message.uncaught && <span className="text-error">{t.console.uncaught[message.uncaught]} </span>}
      <span className={clsx(message.group && 'font-bold')}>
        {message.args.map((arg, index) => (
          <Fragment key={index}>
            {index > 0 && ' '}
            <ValueView value={arg} top />
          </Fragment>
        ))}
      </span>
      {frames.map((frame, index) => (
        <div key={index} className="pl-4 text-muted">
          at {frame.name && `${frame.name} `}
          <button type="button" className="hover:text-text hover:underline" onClick={() => goTo(frame)}>
            {frame.path}:{frame.line}:{frame.column}
          </button>
        </div>
      ))}
    </>
  );
}

function Table({ table }: { table: TableData }) {
  const cell = 'border border-line px-2 py-0.5 text-left align-top font-normal';
  return (
    <div className="overflow-x-auto py-1">
      <table className="border-collapse">
        <thead className="bg-surface">
          <tr>
            <th className={clsx(cell, 'text-muted')}>(index)</th>
            {table.columns.map((column) => (
              <th key={column} className={cell}>{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, index) => (
            <tr key={index}>
              <th className={clsx(cell, 'text-muted')}>{row.index}</th>
              {row.cells.map((value, column) => (
                <td key={column} className={cell}>{value && <ValueView value={value} />}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {table.more && <p className="pt-1 text-muted italic">{table.more} more rows not shown</p>}
    </div>
  );
}

function Problems() {
  const problems = useRun((s) => s.problems);
  if (!problems.length) return <p className="px-3 py-2.5 text-muted">{t.console.noProblems}</p>;
  return (
    <ul className="h-full overflow-y-auto py-1">
      {problems.map(({ path = '', line = 1, column = 1, message, severity, code }, index) => (
        <li key={index}>
          <button type="button" onClick={() => goTo({ path, line, column })} className="flex w-full items-start gap-2 px-3 py-1 text-left hover:bg-surface">
            {severity === 'error' ? <CircleX size={14} className="mt-[3px] shrink-0 text-error" aria-label="Error" /> : <TriangleAlert size={14} className="mt-[3px] shrink-0 text-warn" aria-label="Warning" />}
            <span className="min-w-0 flex-1 break-words whitespace-pre-wrap">
              {message} {code && <span className="text-muted">{/^\d+$/.test(code) ? `TS${code}` : code}</span>}
            </span>
            <span className="shrink-0 text-xs leading-5 text-muted">{path}:{line}:{column}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function Compiled() {
  const emitted = useRun((s) => s.emitted);
  const ready = useEditorStatus((s) => s.ready);
  const [path, setPath] = useState<string | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const update = useRef<(code: string) => void>(() => {});
  const file = emitted.find((item) => item.path === path) ?? emitted.at(-1);

  useEffect(() => {
    const engine = getEngine();
    if (!ready || !container.current || !engine) return;
    update.current = engine.mountCompiled(container.current, useSettings.getState());
    return () => engine.unmountCompiled();
  }, [ready]);
  useEffect(() => update.current(file?.code ?? ''), [file, ready]);

  return (
    <div className="flex h-full flex-col">
      {emitted.length > 1 && (
        <div className="flex h-8 shrink-0 items-center overflow-x-auto border-b border-line px-1.5">
          {emitted.map((item) => (
            <button key={item.path} type="button" aria-pressed={item === file} onClick={() => setPath(item.path)} className={clsx('flex items-center gap-1 rounded px-2 text-xs', item === file ? 'text-text' : 'text-muted hover:text-text')}>
              <FileIcon name="a.js" />
              {item.path.replace(/\.ts$/, '.js')}
            </button>
          ))}
        </div>
      )}
      <div className="relative min-h-0 flex-1">
        <div ref={container} className={clsx('absolute inset-0', !file && 'invisible')} data-testid="compiled" />
        {!file && <p className="px-3 py-2.5 text-muted">{t.console.noCompiled}</p>}
      </div>
    </div>
  );
}
