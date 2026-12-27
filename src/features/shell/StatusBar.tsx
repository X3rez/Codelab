import { CircleX, HardDrive } from 'lucide-react';
import { languageOf } from '@/core/languages/registry';
import { useEditorStatus } from '@/features/editor/EditorPane';
import { useLayout } from '@/state/layout';
import { useRun } from '@/state/run';
import { useSettings } from '@/state/settings';
import { useWorkspace } from '@/state/workspace';
import { Tip } from '@/ui/controls';
import { t } from '@/ui/strings';

export function StatusBar() {
  const { line, column, selected } = useEditorStatus();
  const active = useWorkspace((s) => (s.project?.activeId ? s.project.nodes[s.project.activeId] : undefined));
  const saveState = useWorkspace((s) => s.saveState);
  const tabSize = useSettings((s) => s.tabSize);
  const problems = useRun((s) => s.problems.length);
  return (
    <footer className="flex h-6 shrink-0 items-center gap-4 border-t border-line bg-surface px-3 text-2xs text-muted max-md:hidden">
      <Tip label={t.projects.local}>
        <span className="flex items-center gap-1.5" data-testid="save-state" tabIndex={0}>
          <HardDrive size={12} aria-hidden />
          <span className={saveState === 'failed' ? 'text-error' : undefined}>{t.status.save[saveState]}</span>
        </span>
      </Tip>
      {problems > 0 && (
        <button type="button" className="flex items-center gap-1.5 hover:text-text" onClick={() => useLayout.getState().set({ consoleTab: 'problems', maximized: null })}>
          <CircleX size={12} aria-hidden />
          {t.status.problems(problems)}
        </button>
      )}
      {active && (
        <div className="ml-auto flex items-center gap-4 tabular-nums">
          <span>
            {t.status.cursor(line, column)}
            {selected > 0 && ` (${t.status.selected(selected)})`}
          </span>
          <span>{t.status.spaces(tabSize)}</span>
          <span>{languageOf(active.name)?.label}</span>
        </div>
      )}
    </footer>
  );
}
