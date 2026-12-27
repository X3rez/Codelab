import { describe, expect, test } from 'vitest';
import { search } from '@/core/commands/match';
import { SHORTCUTS, shortcutFor } from '@/core/commands/shortcuts';
import { THEMES, type Theme } from '@/core/themes/themes';

describe('command search', () => {
  const items = [{ label: 'Clear console', keywords: 'output' }, { label: 'Import project', keywords: 'zip' }, { label: 'New project' }, { label: 'Project settings' }];
  const find = (query: string) => search(items, query).map((item) => item.label);

  test('puts the closest matches first and keeps the order otherwise', () => {
    expect(find('project')).toEqual(['Project settings', 'Import project', 'New project']);
    expect(find('  NEW  pro ')).toEqual(['New project']);
    expect(find('project new')).toEqual(['New project']);
    expect(find('zip')).toEqual(['Import project']);
    expect(find('ear cons')).toEqual(['Clear console']);
    expect(find('nothing')).toEqual([]);
    expect(find('')).toHaveLength(4);
  });
});

describe('shortcuts', () => {
  const press = (key: string, code: string, modifiers: Partial<KeyboardEvent> = {}) => ({ key, code, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...modifiers });

  test('are all different', () => {
    expect(new Set(Object.values(SHORTCUTS)).size).toBe(Object.keys(SHORTCUTS).length);
  });

  test('need exactly their modifiers', () => {
    expect(shortcutFor(press('k', 'KeyK', { ctrlKey: true }), false)).toBe('palette');
    expect(shortcutFor(press('K', 'KeyK', { ctrlKey: true }), false)).toBe('palette');
    expect(shortcutFor(press('K', 'KeyK', { ctrlKey: true, shiftKey: true }), false)).toBeUndefined();
    expect(shortcutFor(press('k', 'KeyK'), false)).toBeUndefined();
    expect(shortcutFor(press(',', 'Comma', { ctrlKey: true }), false)).toBe('settings');
    // AltGr arrives as Ctrl+Alt and must keep typing characters.
    expect(shortcutFor(press('ś', 'KeyS', { ctrlKey: true, altKey: true }), false)).toBeUndefined();
  });

  test('use Cmd on a Mac and work with other keyboards', () => {
    expect(shortcutFor(press('k', 'KeyK', { metaKey: true }), true)).toBe('palette');
    expect(shortcutFor(press('k', 'KeyK', { ctrlKey: true }), true)).toBeUndefined();
    expect(shortcutFor(press('Ï', 'KeyF', { shiftKey: true, altKey: true }), true)).toBe('format');
    expect(shortcutFor(press('ы', 'KeyS', { ctrlKey: true }), false)).toBe('save');
  });
});

describe('themes', () => {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => {
    const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
    return (light + 0.05) / (dark + 0.05);
  };

  test.each(THEMES)('$label is readable', ({ ui, syntax, highContrast }: Theme) => {
    const minimum = highContrast ? 7 : 4.5;
    const low: string[] = [];
    const check = (name: string, color: string, on: string) => contrast(color, on) < minimum && low.push(`${name} ${contrast(color, on).toFixed(2)}`);
    // The current line of the editor uses the surface color.
    for (const [name, color] of Object.entries(syntax)) for (const surface of ['bg', 'surface'] as const) check(`syntax.${name} on ${surface}`, color, ui[surface]);
    for (const surface of ['bg', 'surface', 'raised'] as const) {
      for (const name of ['text', 'muted', 'accent', 'error'] as const) check(`${name} on ${surface}`, ui[name], ui[surface]);
    }
    check('text on selection', ui.text, ui.selection);
    // Highlighted rows show their secondary text in the main color, so muted on selection never happens.
    check('button', ui.onAccent, ui.accent);
    expect(low).toEqual([]);
  });
});
