import { useEffect } from 'react';
import { getEngine, save } from '@/state/actions';
import { run } from '@/state/run';

/** Listens before Monaco does, because it uses some of these keys for its own commands. */
export function useShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      let action: (() => void) | undefined;
      if (mod && !event.altKey && !event.shiftKey && event.key === 'Enter') action = run;
      else if (mod && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 's') action = save;
      else if (event.shiftKey && event.altKey && !mod && event.code === 'KeyF') action = () => void getEngine()?.format();
      if (!action) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) action();
    };
    addEventListener('keydown', onKeyDown, true);
    return () => removeEventListener('keydown', onKeyDown, true);
  }, []);
}
