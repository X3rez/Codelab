import clsx from 'clsx';
import { Explorer } from '@/features/explorer/Explorer';
import { SnippetsPanel } from '@/features/snippets/SnippetsPanel';
import { useLayout } from '@/state/layout';
import { t } from '@/ui/strings';

export function Sidebar() {
  const view = useLayout((s) => s.sidebarView);
  const tabs = [
    { id: 'files', label: t.explorer.title },
    { id: 'snippets', label: t.snippets.title },
  ] as const;
  return (
    <aside className="flex h-full min-w-0 flex-col bg-surface">
      <div role="tablist" aria-label="Sidebar" className="flex h-9 shrink-0 border-b border-line px-1">
        {tabs.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={view === id}
            onClick={() => useLayout.getState().set({ sidebarView: id })}
            className={clsx('px-2', view === id ? 'font-semibold text-text' : 'text-muted hover:text-text')}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1">{view === 'files' ? <Explorer /> : <SnippetsPanel />}</div>
    </aside>
  );
}
