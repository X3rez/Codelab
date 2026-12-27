export interface Theme {
  id: string;
  label: string;
  kind: 'dark' | 'light';
  highContrast?: boolean;
  ui: {
    bg: string;
    surface: string;
    raised: string;
    line: string;
    text: string;
    muted: string;
    accent: string;
    onAccent: string;
    error: string;
    warn: string;
    ok: string;
    info: string;
    selection: string;
  };
  syntax: { comment: string; keyword: string; string: string; number: string; type: string; function: string; variable: string; tag: string; attribute: string; punctuation: string };
}

/** One object drives both the interface (CSS variables) and the editor (Monaco theme). */
export const THEMES: readonly Theme[] = [
  {
    id: 'codelab-dark',
    label: 'CodeLab Dark',
    kind: 'dark',
    ui: { bg: '#14171a', surface: '#1a1e22', raised: '#22272c', line: '#2a3036', text: '#d9dee3', muted: '#8c959e', accent: '#e8a33d', onAccent: '#1a1204', error: '#f0776c', warn: '#e0b050', ok: '#7fbf8e', info: '#7eb0d9', selection: '#34414d' },
    syntax: { comment: '#7a848d', keyword: '#d9a5c7', string: '#a8c48a', number: '#e0a878', type: '#7fc4be', function: '#9bbbe3', variable: '#d9dee3', tag: '#d9a5c7', attribute: '#9bbbe3', punctuation: '#a3acb5' },
  },
  {
    id: 'codelab-light',
    label: 'CodeLab Light',
    kind: 'light',
    ui: { bg: '#f6f7f7', surface: '#eceeef', raised: '#ffffff', line: '#d5d9dc', text: '#1c2126', muted: '#5a646d', accent: '#9a5b00', onAccent: '#ffffff', error: '#b3261e', warn: '#855700', ok: '#2b6e3f', info: '#1f5f96', selection: '#cfdbe6' },
    syntax: { comment: '#626c75', keyword: '#8e2f6b', string: '#3d6b1c', number: '#9c4a12', type: '#0f6b66', function: '#27579a', variable: '#1c2126', tag: '#8e2f6b', attribute: '#27579a', punctuation: '#4b555e' },
  },
  {
    id: 'midnight',
    label: 'Midnight',
    kind: 'dark',
    ui: { bg: '#0b0e18', surface: '#111524', raised: '#191e30', line: '#232a40', text: '#d3d9ea', muted: '#8089a5', accent: '#8fa8ff', onAccent: '#0b0e18', error: '#ff7b86', warn: '#e6bb62', ok: '#74cfa0', info: '#74bdf2', selection: '#2b3763' },
    syntax: { comment: '#737c99', keyword: '#b79cff', string: '#8fd6a8', number: '#f2a97e', type: '#6fd0dc', function: '#8fb8ff', variable: '#d3d9ea', tag: '#b79cff', attribute: '#8fb8ff', punctuation: '#99a2bd' },
  },
  {
    id: 'nord',
    label: 'Nord-inspired',
    kind: 'dark',
    ui: { bg: '#2e3440', surface: '#343b49', raised: '#3d4555', line: '#465064', text: '#e2e7ef', muted: '#adb6c6', accent: '#88c0d0', onAccent: '#242933', error: '#efa0a6', warn: '#ebcb8b', ok: '#a9c796', info: '#9dbbdb', selection: '#4a566d' },
    syntax: { comment: '#a0aabb', keyword: '#9fbede', string: '#b1ce9d', number: '#d1abc9', type: '#93c5c3', function: '#8fc6d6', variable: '#e2e7ef', tag: '#9fbede', attribute: '#93c5c3', punctuation: '#c3cbd8' },
  },
  {
    id: 'high-contrast',
    label: 'High Contrast',
    kind: 'dark',
    highContrast: true,
    ui: { bg: '#000000', surface: '#000000', raised: '#141414', line: '#8a8a8a', text: '#ffffff', muted: '#d0d0d0', accent: '#ffd400', onAccent: '#000000', error: '#ff9d94', warn: '#ffd866', ok: '#8cf0a4', info: '#8fd0ff', selection: '#26507a' },
    syntax: { comment: '#b8c4b0', keyword: '#ffb3e6', string: '#b5f28c', number: '#ffc28a', type: '#80f2e6', function: '#a8d1ff', variable: '#ffffff', tag: '#ffb3e6', attribute: '#a8d1ff', punctuation: '#e6e6e6' },
  },
];

export const themeById = (id: string): Theme => THEMES.find((theme) => theme.id === id) ?? THEMES[0]!;

const kebab = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

export function themeVariables(theme: Theme): Record<string, string> {
  return Object.fromEntries([
    ...Object.entries(theme.ui).map(([name, value]) => [`--c-${kebab(name)}`, value]),
    ...Object.entries(theme.syntax).map(([name, value]) => [`--s-${name}`, value]),
  ]);
}

export function applyTheme(theme: Theme, root: HTMLElement = document.documentElement): void {
  root.dataset.theme = theme.id;
  root.style.colorScheme = theme.kind;
  for (const [name, value] of Object.entries(themeVariables(theme))) root.style.setProperty(name, value);
}
