/** `Mod` is Cmd on Apple devices and Ctrl everywhere else. */
export const SHORTCUTS = {
  run: 'Mod+Enter',
  save: 'Mod+S',
  palette: 'Mod+K',
  sidebar: 'Mod+B',
  settings: 'Mod+,',
  format: 'Shift+Alt+F',
  focus: 'Shift+Alt+Z',
} as const;

export type ShortcutId = keyof typeof SHORTCUTS;

type Keys = Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey'>;

export function matches(event: Keys, keys: string, mac: boolean): boolean {
  const parts = keys.split('+');
  const key = parts.pop() ?? '';
  const mod = parts.includes('Mod');
  if (event.shiftKey !== parts.includes('Shift') || event.altKey !== parts.includes('Alt')) return false;
  if (event.metaKey !== (mod && mac) || event.ctrlKey !== (mod && !mac)) return false;
  if (event.key.toLowerCase() === key.toLowerCase()) return true;
  // Alt on a Mac and non-Latin keyboards type another character, but the physical key is the same.
  return (event.altKey || event.key.charCodeAt(0) > 127) && event.code === `Key${key}`;
}

export function shortcutFor(event: Keys, mac: boolean): ShortcutId | undefined {
  return (Object.keys(SHORTCUTS) as ShortcutId[]).find((id) => matches(event, SHORTCUTS[id], mac));
}
