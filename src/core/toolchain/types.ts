export type ProjectMode = 'javascript' | 'typescript' | 'web';

export interface SourceFile {
  path: string;
  content: string;
}

export interface Diagnostic {
  /** `syntax` and `link` always stop a run; `type` only does when the user asks for it. */
  kind: 'syntax' | 'type' | 'link';
  severity: 'error' | 'warning';
  message: string;
  path?: string;
  line?: number;
  column?: number;
  code?: string;
}

/** A local import: the character range of its specifier and the file it resolves to. */
export interface ModuleImport {
  start: number;
  end: number;
  target: string;
}

export interface LinkedModule {
  path: string;
  code: string;
  imports: ModuleImport[];
}

/** A script element of a web page, as found by the HTML assembler. */
export interface PageScript {
  key: string;
  /** Path shown in messages. For inline scripts, the HTML file that contains them. */
  path: string;
  type: 'classic' | 'module';
  /** Set for inline scripts; otherwise the file at `path` is used. */
  inline?: { code: string; lineOffset: number };
}

export interface BuildRequest {
  mode: ProjectMode;
  files: SourceFile[];
  /** Entry file for JavaScript and TypeScript projects. */
  entry?: string;
  /** Entry scripts for web projects. */
  scripts?: PageScript[];
}

export interface EmittedFile {
  path: string;
  code: string;
  map?: string;
}

export interface BuildResult {
  diagnostics: Diagnostic[];
  /** Every module reachable from the entries, dependencies first. */
  modules: LinkedModule[];
  /** Code for each page script, by key. */
  scripts: Record<string, LinkedModule>;
  /** JavaScript produced from TypeScript files. */
  emitted: EmittedFile[];
}
