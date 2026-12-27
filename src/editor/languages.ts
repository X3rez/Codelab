import { formatCode } from '@/core/format/client';
import { languageOf } from '@/core/languages/registry';
import type { Theme } from '@/core/themes/themes';
import type { ProjectMode } from '@/core/toolchain/types';
import { css, html, json, monaco, typescript } from './monaco';

const FORMATTED = ['javascript', 'typescript', 'html', 'css', 'json', 'markdown'];

/** One-time language setup: Prettier replaces every built-in formatter so results are consistent. */
export function setUpLanguages(onFormatError: (message: string) => void): void {
  css.cssDefaults.setModeConfiguration({ ...css.cssDefaults.modeConfiguration, documentFormattingEdits: false, documentRangeFormattingEdits: false });
  html.htmlDefaults.setModeConfiguration({ ...html.htmlDefaults.modeConfiguration, links: false, documentFormattingEdits: false, documentRangeFormattingEdits: false });
  json.jsonDefaults.setModeConfiguration({ ...json.jsonDefaults.modeConfiguration, documentFormattingEdits: false, documentRangeFormattingEdits: false });
  for (const defaults of [typescript.javascriptDefaults, typescript.typescriptDefaults]) {
    defaults.setModeConfiguration({ ...defaults.modeConfiguration, documentRangeFormattingEdits: false, onTypeFormattingEdits: false });
    defaults.setEagerModelSync(true);
  }

  monaco.languages.registerDocumentFormattingEditProvider(FORMATTED, {
    displayName: 'Prettier',
    async provideDocumentFormattingEdits(model, options) {
      const parser = languageOf(model.uri.path)?.prettierParser;
      if (!parser) return [];
      const version = model.getVersionId();
      try {
        const text = await formatCode(model.getValue(), parser, options.tabSize);
        return model.isDisposed() || model.getVersionId() !== version ? [] : [{ range: model.getFullModelRange(), text }];
      } catch (error) {
        onFormatError(error instanceof Error ? error.message : String(error));
        return [];
      }
    },
  });
}

/** Same compiler options as the toolchain, so the editor and Run report the same errors. */
export function setProjectMode(mode: ProjectMode): void {
  const options = {
    // 9 is "ES2022", newer than Monaco's own enum.
    target: 9 as typescript.ScriptTarget,
    module: typescript.ModuleKind.ESNext,
    // 100 is "Bundler", which Monaco's own enum does not list.
    moduleResolution: 100 as typescript.ModuleResolutionKind,
    // 3 is "force": every file is a module, so names never clash between files.
    moduleDetection: 3,
    lib: mode === 'web' ? ['lib.esnext.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'] : ['lib.esnext.d.ts', 'lib.webworker.d.ts'],
    types: [],
    strict: true,
    allowJs: true,
    checkJs: false,
    resolveJsonModule: true,
    allowImportingTsExtensions: true,
    allowNonTsExtensions: true,
    esModuleInterop: true,
    noEmit: true,
  };
  typescript.typescriptDefaults.setCompilerOptions(options);
  typescript.javascriptDefaults.setCompilerOptions(options);
}

/** JSON files are not TypeScript models, so their text is shared to make `import data` type check. */
export function shareJson(files: { path: string; content: string }[]): void {
  const libs = files.map(({ path, content }) => ({ filePath: `file:///${path}`, content }));
  typescript.typescriptDefaults.setExtraLibs(libs);
  typescript.javascriptDefaults.setExtraLibs(libs);
}

export function defineTheme({ id, kind, highContrast, ui, syntax }: Theme): void {
  const rule = (token: string, color: string, fontStyle?: string) => ({ token, foreground: color.slice(1), ...(fontStyle && { fontStyle }) });
  monaco.editor.defineTheme(id, {
    base: highContrast ? 'hc-black' : kind === 'dark' ? 'vs-dark' : 'vs',
    inherit: true,
    rules: [
      rule('', ui.text),
      rule('comment', syntax.comment, 'italic'),
      rule('keyword', syntax.keyword),
      rule('string', syntax.string),
      rule('regexp', syntax.string),
      rule('number', syntax.number),
      rule('type', syntax.type),
      rule('identifier', syntax.variable),
      rule('delimiter', syntax.punctuation),
      // Monaco's own themes set these longer names, which would win over the shorter ones here.
      rule('delimiter.html', syntax.punctuation),
      rule('attribute.value.html', syntax.string),
      rule('string.html', syntax.string),
      rule('attribute.value.hex.css', syntax.number),
      rule('attribute.value.number.css', syntax.number),
      rule('attribute.value.unit.css', syntax.number),
      rule('keyword.json', syntax.keyword),
      rule('tag', syntax.tag),
      rule('metatag', syntax.tag),
      rule('metatag.html', syntax.comment),
      rule('metatag.content.html', syntax.comment),
      rule('attribute.name', syntax.attribute),
      rule('attribute.value', syntax.string),
      rule('attribute.value.number', syntax.number),
      rule('attribute.value.unit', syntax.number),
      rule('string.key.json', syntax.attribute),
      rule('string.value.json', syntax.string),
      rule('keyword.md', syntax.keyword),
      rule('string.link.md', syntax.function),
      rule('variable', syntax.variable),
    ],
    colors: {
      'editor.background': ui.bg,
      'editor.foreground': ui.text,
      'editorLineNumber.foreground': ui.muted,
      'editorLineNumber.activeForeground': ui.text,
      'editor.lineHighlightBackground': highContrast ? '#1c1c1c' : ui.surface,
      'editor.lineHighlightBorder': '#00000000',
      'editor.selectionBackground': ui.selection,
      'editor.inactiveSelectionBackground': `${ui.selection}aa`,
      'editorCursor.foreground': ui.accent,
      'editorIndentGuide.background1': ui.line,
      'editorIndentGuide.activeBackground1': ui.muted,
      'editorWidget.background': ui.raised,
      'editorWidget.border': ui.line,
      'editorSuggestWidget.background': ui.raised,
      'editorSuggestWidget.border': ui.line,
      'editorSuggestWidget.selectedBackground': ui.selection,
      'editorSuggestWidget.selectedForeground': ui.text,
      'editorSuggestWidget.highlightForeground': ui.accent,
      'editorHoverWidget.background': ui.raised,
      'editorHoverWidget.border': ui.line,
      'editorError.foreground': ui.error,
      'editorWarning.foreground': ui.warn,
      'editorInfo.foreground': ui.info,
      'editorBracketHighlight.foreground1': syntax.punctuation,
      'editorBracketHighlight.foreground2': syntax.type,
      'editorBracketHighlight.foreground3': syntax.function,
      'input.background': ui.bg,
      'input.border': ui.line,
      'menu.background': ui.raised,
      'menu.foreground': ui.text,
      'menu.selectionBackground': ui.selection,
      'menu.selectionForeground': ui.text,
      focusBorder: ui.accent,
      'widget.shadow': '#00000040',
      'scrollbar.shadow': '#00000000',
      'minimap.background': ui.bg,
    },
  });
}
