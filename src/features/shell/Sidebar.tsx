import { Explorer } from '@/features/explorer/Explorer';
import { SnippetsPanel } from '@/features/snippets/SnippetsPanel';
import { useLayout } from '@/state/layout';
import { TabList } from '@/ui/controls';
import { t } from '@/ui/strings';

export function Sidebar() {
  const view = useLayout((s) => s.sidebarView);
  const tabs = [
    { id: 'files', label: t.explorer.title },
    { id: 'snippets', label: t.snippets.title },
  ] as const;
  return (
    <aside className="flex h-full min-w-0 flex-col bg-surface">
      <TabList label={t.layout.sidebar} panel="sidebar-panel" tabs={tabs} current={view} onChange={(sidebarView) => useLayout.getState().set({ sidebarView })} className="h-9 shrink-0 border-b border-line px-1" tabClassName="px-2" />
      <div id="sidebar-panel" role="tabpanel" aria-label={tabs.find((tab) => tab.id === view)?.label} className="min-h-0 flex-1">{view === 'files' ? <Explorer /> : <SnippetsPanel />}</div>
    </aside>
  );
}
