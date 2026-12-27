import { useEffect } from 'react';
import { shortcutFor, type ShortcutId } from '@/core/commands/shortcuts';
import { getEngine, save } from '@/state/actions';
import { openDialog, openPalette, useDialogs } from '@/state/dialogs';
import { useLayout } from '@/state/layout';
import { run } from '@/state/run';
import { isMac } from '@/ui/platform';

const actions: Record<ShortcutId, () => void> = {
  run,
  save,
  palette: () => openPalette(),
  settings: () => openDialog('settings'),
  sidebar: () => useLayout.setState(({ sidebar }) => ({ sidebar: !sidebar })),
  format: () => void getEngine()?.format(),
  focus: () => useLayout.getState().toggleFocus(),
};

/** Listens before Monaco does, because it uses some of these keys for its own commands. */
export function useShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const id = shortcutFor(event, isMac);
      if (!id) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat) return;
      if (id === 'palette' && useDialogs.getState().open === 'palette') return openDialog(null);
      // A window on top asks for an answer first; the code behind it should not change meanwhile.
      if (!document.querySelector('[role="dialog"], [role="alertdialog"]')) actions[id]();
    };
    addEventListener('keydown', onKeyDown, true);
    return () => removeEventListener('keydown', onKeyDown, true);
  }, []);
}
