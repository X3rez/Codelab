import { applyTheme, themeById } from '@/core/themes/themes';
import { notify, errorMessage } from './notices';
import { isActive, resetRun, run, useRun, warmUp } from './run';
import { fontStack, useSettings } from './settings';
import { saveAll, useWorkspace } from './workspace';

const SAVE_DELAY_MS = 800;
const RUN_DELAY_MS = 600;
/** Late enough to let the editor load first. */
const WARM_DELAY_MS = 1500;

/** Work that follows the stores without belonging to any component. Returns a function that stops it. */
export function startBackgroundWork(): () => void {
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  let runTimer: ReturnType<typeof setTimeout> | undefined;
  let warmTimer: ReturnType<typeof setTimeout> | undefined;

  const autoSave = () => {
    clearTimeout(saveTimer);
    if (!useSettings.getState().autoSave) return;
    saveAll().catch((error: unknown) => notify(errorMessage(error), 'error'));
  };

  const stopWorkspace = useWorkspace.subscribe((state, previous) => {
    if (state.project?.id !== previous.project?.id) {
      clearTimeout(runTimer);
      resetRun();
      clearTimeout(warmTimer);
      warmTimer = setTimeout(warmUp, WARM_DELAY_MS);
      return;
    }
    if (state.contents === previous.contents) return;
    if (state.dirty.size && useSettings.getState().autoSave) {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(autoSave, SAVE_DELAY_MS);
    }
    if (state.project?.mode === 'web' && useSettings.getState().autoRun) {
      clearTimeout(runTimer);
      runTimer = setTimeout(run, RUN_DELAY_MS);
    }
  });

  const applySettings = () => {
    const { theme, fontFamily, animations } = useSettings.getState();
    applyTheme(themeById(theme));
    document.documentElement.style.setProperty('--code-font', fontStack(fontFamily));
    document.documentElement.dataset.animations = animations ? 'on' : 'off';
  };
  applySettings();
  const stopSettings = useSettings.subscribe(applySettings);

  // Browsers may close a hidden tab without warning, so hiding it is the last reliable moment to save.
  const onVisibility = () => document.visibilityState === 'hidden' && autoSave();
  const onLeave = (event: BeforeUnloadEvent) => {
    if (!useWorkspace.getState().dirty.size) return;
    autoSave();
    event.preventDefault();
  };
  document.addEventListener('visibilitychange', onVisibility);
  addEventListener('beforeunload', onLeave);

  return () => {
    clearTimeout(saveTimer);
    clearTimeout(runTimer);
    clearTimeout(warmTimer);
    stopWorkspace();
    stopSettings();
    document.removeEventListener('visibilitychange', onVisibility);
    removeEventListener('beforeunload', onLeave);
    if (isActive(useRun.getState().status)) resetRun();
  };
}
