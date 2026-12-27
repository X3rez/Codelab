import type { SourceLocation } from '@/core/execution/stack';
import { languageOf } from '@/core/languages/registry';
import { THEMES } from '@/core/themes/themes';
import type { Diagnostic, ProjectMode } from '@/core/toolchain/types';
import { fontStack, type Settings } from '@/state/settings';
import { defineTheme, setProjectMode, setUpLanguages, shareJson } from './languages';
import { monaco } from './monaco';

export interface EditorFile {
  id: string;
  path: string;
  content: string;
}

export interface EditorEvents {
  onChange(id: string, content: string): void;
  onCursor(position: { line: number; column: number; selected: number }): void;
  onProblems(problems: Diagnostic[]): void;
  onFormatError(message: string): void;
}

type CodeEditor = monaco.editor.IStandaloneCodeEditor;
type Model = monaco.editor.ITextModel;

const uriOf = (path: string) => monaco.Uri.file(`/${path}`);

/**
 * Owns Monaco. Every project file has one model that lives as long as the file does, so undo
 * history, folding and cursor position survive switching tabs.
 */
export class EditorEngine {
  private models = new Map<string, { path: string; model: Model; known: string }>();
  private viewStates = new Map<string, monaco.editor.ICodeEditorViewState | null>();
  private editor: CodeEditor | null = null;
  private compiled: CodeEditor | null = null;
  private activeId: string | null = null;
  private applying = false;
  private jsonKey = '';
  private readonly markers: monaco.IDisposable;

  constructor(private readonly events: EditorEvents) {
    setUpLanguages(events.onFormatError);
    THEMES.forEach(defineTheme);
    this.markers = monaco.editor.onDidChangeMarkers(() => events.onProblems(this.problems()));
  }

  mount(container: HTMLElement, settings: Settings): void {
    this.editor = monaco.editor.create(container, {
      ...this.options(settings),
      model: null,
      automaticLayout: true,
      ariaLabel: 'Code editor',
    });
    this.editor.onDidChangeCursorSelection(({ selection }) => {
      const model = this.editor?.getModel();
      this.events.onCursor({ line: selection.positionLineNumber, column: selection.positionColumn, selected: model ? model.getValueInRange(selection).length : 0 });
    });
    this.open(this.activeId);
  }

  unmount(): void {
    this.rememberView();
    this.editor?.dispose();
    this.editor = null;
  }

  /** Read-only view of the JavaScript generated from TypeScript. */
  mountCompiled(container: HTMLElement, settings: Settings): (code: string) => void {
    const editor = monaco.editor.create(container, { ...this.options(settings), value: '', language: 'javascript', readOnly: true, automaticLayout: true, minimap: { enabled: false }, ariaLabel: 'Compiled JavaScript' });
    // This text is output, not a project file, so it must not add problems of its own.
    this.compiled = editor;
    return (code) => editor.getModel()?.setValue(code);
  }

  unmountCompiled(): void {
    this.compiled?.getModel()?.dispose();
    this.compiled?.dispose();
    this.compiled = null;
  }

  /** Makes the models match the project's files: creates, renames, updates and disposes as needed. */
  sync(files: readonly EditorFile[], mode: ProjectMode): void {
    setProjectMode(mode);
    const wanted = new Map(files.map((file) => [file.id, file]));
    for (const [id, entry] of this.models) {
      if (wanted.get(id)?.path === entry.path) continue;
      if (id === this.activeId) this.rememberView();
      entry.model.dispose();
      this.models.delete(id);
      if (!wanted.has(id)) this.viewStates.delete(id);
    }
    for (const { id, path, content } of files) {
      const entry = this.models.get(id);
      if (!entry) {
        const model = monaco.editor.createModel(content, languageOf(path)?.monacoId ?? 'plaintext', uriOf(path));
        const created = { path, model, known: content };
        model.onDidChangeContent(() => {
          if (this.applying) return;
          created.known = model.getValue();
          this.events.onChange(id, created.known);
        });
        this.models.set(id, created);
      } else if (entry.known !== content) {
        entry.known = content;
        this.applying = true;
        entry.model.pushEditOperations([], [{ range: entry.model.getFullModelRange(), text: content }], () => null);
        this.applying = false;
      }
    }
    const jsonFiles = files.filter((file) => file.path.endsWith('.json'));
    const jsonKey = JSON.stringify(jsonFiles);
    if (jsonKey !== this.jsonKey) {
      this.jsonKey = jsonKey;
      shareJson(jsonFiles);
    }
    if (this.activeId && this.editor?.getModel() !== this.models.get(this.activeId)?.model) this.open(this.activeId);
  }

  open(id: string | null): void {
    if (this.editor && this.activeId !== id) this.rememberView();
    this.activeId = id;
    const model = id ? this.models.get(id)?.model : undefined;
    this.editor?.setModel(model ?? null);
    const state = id ? this.viewStates.get(id) : null;
    if (model && state) this.editor?.restoreViewState(state);
  }

  focus(): void {
    this.editor?.focus();
  }

  reveal({ line, column }: Pick<SourceLocation, 'line' | 'column'>): void {
    const position = { lineNumber: line, column };
    this.editor?.setPosition(position);
    this.editor?.revealPositionInCenterIfOutsideViewport(position);
    this.editor?.focus();
  }

  async format(): Promise<void> {
    await this.editor?.getAction('editor.action.formatDocument')?.run();
  }

  /** Makes Tab leave the editor instead of indenting, for people who use only the keyboard. */
  toggleTabFocus(): void {
    this.editor?.trigger('codelab', 'editor.action.toggleTabFocusMode', null);
  }

  /** Inserts text at every cursor as one undoable edit. Returns false when the file cannot be edited. */
  insert(text: string): boolean {
    const editor = this.editor;
    const selections = editor?.getSelections();
    if (!editor || !selections || editor.getOption(monaco.editor.EditorOption.readOnly)) return false;
    editor.pushUndoStop();
    editor.executeEdits('codelab', selections.map((range) => ({ range, text, forceMoveMarkers: true })));
    editor.pushUndoStop();
    editor.focus();
    return true;
  }

  /** Selected text, or an empty string. */
  selection(): string {
    const selection = this.editor?.getSelection();
    return (selection && this.editor?.getModel()?.getValueInRange(selection)) || '';
  }

  configure(settings: Settings, readOnly: boolean): void {
    monaco.editor.setTheme(settings.theme);
    this.editor?.updateOptions({ ...this.options(settings), readOnly });
    this.compiled?.updateOptions({ ...this.options(settings), readOnly: true, minimap: { enabled: false } });
    for (const { model } of this.models.values()) model.updateOptions({ tabSize: settings.tabSize, indentSize: settings.tabSize, insertSpaces: true });
    void document.fonts.ready.then(() => monaco.editor.remeasureFonts());
  }

  dispose(): void {
    this.markers.dispose();
    this.unmount();
    this.unmountCompiled();
    for (const { model } of this.models.values()) model.dispose();
    this.models.clear();
  }

  private rememberView(): void {
    if (this.activeId && this.editor?.getModel()) this.viewStates.set(this.activeId, this.editor.saveViewState());
  }

  private problems(): Diagnostic[] {
    return [...this.models.values()].flatMap(({ path, model }) =>
      monaco.editor.getModelMarkers({ resource: model.uri }).flatMap((marker): Diagnostic[] => {
        if (marker.severity < monaco.MarkerSeverity.Warning) return [];
        return [
          {
            kind: 'type',
            severity: marker.severity === monaco.MarkerSeverity.Error ? 'error' : 'warning',
            message: marker.message,
            path,
            line: marker.startLineNumber,
            column: marker.startColumn,
            ...(marker.code && { code: typeof marker.code === 'string' ? marker.code : marker.code.value }),
          },
        ];
      }),
    );
  }

  private options(settings: Settings): monaco.editor.IStandaloneEditorConstructionOptions {
    return {
      theme: settings.theme,
      fontFamily: fontStack(settings.fontFamily),
      fontSize: settings.fontSize,
      lineHeight: 1.6,
      fontLigatures: true,
      tabSize: settings.tabSize,
      detectIndentation: false,
      wordWrap: settings.wordWrap ? 'on' : 'off',
      minimap: { enabled: settings.minimap },
      quickSuggestions: settings.suggestions,
      suggestOnTriggerCharacters: settings.suggestions,
      parameterHints: { enabled: settings.suggestions },
      autoClosingBrackets: 'languageDefined',
      autoClosingQuotes: 'languageDefined',
      autoIndent: 'full',
      linkedEditing: true,
      links: false,
      folding: true,
      renderLineHighlight: 'all',
      bracketPairColorization: { enabled: true },
      smoothScrolling: settings.animations,
      cursorSmoothCaretAnimation: 'off',
      scrollBeyondLastLine: false,
      padding: { top: 12, bottom: 12 },
      stickyScroll: { enabled: false },
      fixedOverflowWidgets: true,
      lineNumbersMinChars: 3,
      scrollbar: { verticalScrollbarSize: 10, horizontalScrollbarSize: 10, useShadows: false },
    };
  }
}
