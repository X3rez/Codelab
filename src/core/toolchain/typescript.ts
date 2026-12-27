import ts from 'typescript';
import type { Diagnostic, EmittedFile, ProjectMode, SourceFile } from './types';

const LIB_DIR = '/__lib/';
const PROJECT_DIR = '/project/';

function optionsFor(mode: ProjectMode): ts.CompilerOptions {
  return {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    moduleDetection: ts.ModuleDetectionKind.Force,
    lib: mode === 'web' ? ['lib.esnext.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'] : ['lib.esnext.d.ts', 'lib.webworker.d.ts'],
    types: [],
    strict: true,
    allowJs: true,
    checkJs: false,
    resolveJsonModule: true,
    allowImportingTsExtensions: true,
    allowUnreachableCode: true,
    allowUnusedLabels: true,
    esModuleInterop: true,
    sourceMap: true,
    skipLibCheck: true,
    skipDefaultLibCheck: true,
  };
}

/**
 * Keeps one LanguageService alive between builds, so only changed files are checked again.
 * Each file carries a version that moves only when its text does.
 */
export class TypeScriptCompiler {
  private files = new Map<string, { content: string; version: number }>();
  private snapshots = new WeakMap<object, ts.IScriptSnapshot>();
  private libSnapshots = new Map<string, ts.IScriptSnapshot>();
  private mode: ProjectMode = 'typescript';
  private projectVersion = 0;
  private service: ts.LanguageService;

  constructor(private readonly libs: Readonly<Record<string, string>>) {
    this.service = ts.createLanguageService(this.createHost(), ts.createDocumentRegistry());
  }

  update(files: SourceFile[], mode: ProjectMode): void {
    const next = new Map<string, { content: string; version: number }>();
    for (const { path, content } of files) {
      const previous = this.files.get(path);
      next.set(path, previous?.content === content ? previous : { content, version: (previous?.version ?? 0) + ++this.projectVersion });
    }
    this.files = next;
    this.mode = mode;
    this.projectVersion++;
  }

  compile(path: string): { diagnostics: Diagnostic[]; output?: EmittedFile } {
    const fileName = PROJECT_DIR + path;
    const syntax = this.service.getSyntacticDiagnostics(fileName).map((d) => this.convert(d, 'syntax'));
    if (syntax.length) return { diagnostics: syntax };
    const types = this.service.getSemanticDiagnostics(fileName).map((d) => this.convert(d, 'type'));
    const emitted = this.service.getEmitOutput(fileName).outputFiles;
    const code = emitted.find((file) => file.name.endsWith('.js'))?.text ?? '';
    const map = emitted.find((file) => file.name.endsWith('.js.map'))?.text;
    return {
      diagnostics: types,
      output: { path, code: code.replace(/\n?\/\/# sourceMappingURL=.*\s*$/, '\n'), ...(map && { map }) },
    };
  }

  dispose(): void {
    this.service.dispose();
  }

  private convert(diagnostic: ts.Diagnostic, kind: 'syntax' | 'type'): Diagnostic {
    const base: Diagnostic = {
      kind,
      severity: diagnostic.category === ts.DiagnosticCategory.Error ? 'error' : 'warning',
      message: ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'),
      code: `TS${diagnostic.code}`,
    };
    if (!diagnostic.file || diagnostic.start === undefined) return base;
    const { line, character } = diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start);
    return { ...base, path: diagnostic.file.fileName.slice(PROJECT_DIR.length), line: line + 1, column: character + 1 };
  }

  private createHost(): ts.LanguageServiceHost {
    const project = (name: string) => (name.startsWith(PROJECT_DIR) ? this.files.get(name.slice(PROJECT_DIR.length)) : undefined);
    const lib = (name: string) => (name.startsWith(LIB_DIR) ? this.libs[name.slice(LIB_DIR.length)] : undefined);
    const readFile = (name: string) => project(name)?.content ?? lib(name);
    return {
      getCompilationSettings: () => optionsFor(this.mode),
      getProjectVersion: () => String(this.projectVersion),
      getScriptFileNames: () => [...this.files.keys()].filter((p) => /\.(ts|js)$/.test(p)).map((p) => PROJECT_DIR + p),
      getScriptVersion: (name) => String(project(name)?.version ?? 0),
      getScriptSnapshot: (name) => {
        const file = project(name);
        if (file) {
          let snapshot = this.snapshots.get(file);
          if (!snapshot) this.snapshots.set(file, (snapshot = ts.ScriptSnapshot.fromString(file.content)));
          return snapshot;
        }
        const text = lib(name);
        if (text === undefined) return undefined;
        let snapshot = this.libSnapshots.get(name);
        if (!snapshot) this.libSnapshots.set(name, (snapshot = ts.ScriptSnapshot.fromString(text)));
        return snapshot;
      },
      getCurrentDirectory: () => PROJECT_DIR,
      getDefaultLibFileName: (options) => LIB_DIR + ts.getDefaultLibFileName(options),
      fileExists: (name) => readFile(name) !== undefined,
      readFile,
      directoryExists: (name) => {
        const directory = name.endsWith('/') ? name : `${name}/`;
        if (directory === LIB_DIR || directory === PROJECT_DIR || directory === '/') return true;
        return directory.startsWith(PROJECT_DIR) && [...this.files.keys()].some((p) => (PROJECT_DIR + p).startsWith(directory));
      },
      getDirectories: () => [],
    };
  }
}
