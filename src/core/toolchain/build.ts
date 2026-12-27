import { extensionOf } from '../languages/registry';
import { applyInsertions, loopGuards, parseScript } from './javascript';
import { isRelative, isRemote, resolveLocal } from './resolve';
import type { BuildRequest, BuildResult, Diagnostic, EmittedFile, LinkedModule, ModuleImport } from './types';

/** The part of a compiler the build needs. TypeScript implements it; future languages can too. */
export interface Compiler {
  update(files: BuildRequest['files'], mode: BuildRequest['mode']): void;
  compile(path: string): { diagnostics: Diagnostic[]; output?: EmittedFile };
}

/** Loads the compiler for a file extension, or returns null when the file is already JavaScript. */
export type CompilerLoader = (extension: string) => Promise<Compiler | null>;

/**
 * Turns project files into linked modules. Starting from the entries, it compiles each file,
 * checks its syntax, resolves its local imports and repeats with the files it finds.
 */
export async function build(request: BuildRequest, loadCompiler: CompilerLoader): Promise<BuildResult> {
  const files = new Map(request.files.map((file) => [file.path, file.content]));
  const isWeb = request.mode === 'web';
  const diagnostics: Diagnostic[] = [];
  const emitted: EmittedFile[] = [];
  const modules: LinkedModule[] = [];
  const state = new Map<string, 'visiting' | 'done'>();
  const updated = new Set<Compiler>();

  async function toJavaScript(path: string): Promise<string | null> {
    const source = files.get(path) ?? '';
    const extension = extensionOf(path);
    if (extension === 'json') {
      try {
        JSON.parse(source);
        return `export default ${source.replace(/[\u2028\u2029]/g, (c) => (c === '\u2028' ? '\\u2028' : '\\u2029'))};`;
      } catch (error) {
        diagnostics.push({ kind: 'syntax', severity: 'error', path, message: `Invalid JSON: ${(error as Error).message}` });
        return null;
      }
    }
    const compiler = await loadCompiler(extension);
    if (!compiler) return source;
    if (!updated.has(compiler)) {
      compiler.update(request.files, request.mode);
      updated.add(compiler);
    }
    const result = compiler.compile(path);
    diagnostics.push(...result.diagnostics);
    if (!result.output) return null;
    emitted.push(result.output);
    return result.output.code;
  }

  function link(path: string, code: string, type: 'module' | 'script', lineOffset = 0): LinkedModule | null {
    const parsed = parseScript(code, path, type);
    if (!parsed.ok) {
      const { line } = parsed.diagnostic;
      diagnostics.push({ ...parsed.diagnostic, ...(line && { line: line + lineOffset }) });
      return null;
    }
    const { program, specifiers, unresolvable } = parsed.script;
    // Positions refer to the generated code, so they are only reported for files written as JavaScript.
    const at = (position: { line: number; column: number }) =>
      extensionOf(path) === 'ts' ? { path } : { path, line: position.line + lineOffset, column: position.column };
    for (const position of unresolvable) {
      diagnostics.push({ kind: 'link', severity: 'error', message: 'import() only works with a plain string, such as import("./file.js").', ...at(position) });
    }
    const imports: ModuleImport[] = [];
    for (const specifier of specifiers) {
      const { value, start, end } = specifier;
      if (isRemote(value)) continue;
      if (!isRelative(value)) {
        diagnostics.push({ kind: 'link', severity: 'error', message: `Cannot import "${value}": npm packages are not supported. Local imports start with "./".`, ...at(specifier) });
        continue;
      }
      const target = resolveLocal(path, value, (candidate) => files.has(candidate));
      if (!target || !['js', 'ts', 'json'].includes(extensionOf(target))) {
        diagnostics.push({ kind: 'link', severity: 'error', message: target ? `"${value}" cannot be imported from JavaScript.` : `Cannot find "${value}".`, ...at(specifier) });
        continue;
      }
      imports.push({ start, end, target });
    }
    if (!isWeb) return { path, code, imports };
    const guarded = applyInsertions(code, loopGuards(program), imports);
    return { path, code: guarded.code, imports: guarded.ranges };
  }

  async function visit(path: string, trail: string[]): Promise<void> {
    if (state.get(path) === 'done') return;
    if (state.get(path) === 'visiting') {
      // Pages link modules with an import map, which allows cycles. Workers have no import maps.
      if (!isWeb) {
        const cycle = [...trail.slice(trail.indexOf(path)), path].join(' → ');
        diagnostics.push({ kind: 'link', severity: 'error', path: trail.at(-1) ?? path, message: `Circular imports are not supported here: ${cycle}` });
      }
      return;
    }
    state.set(path, 'visiting');
    const code = await toJavaScript(path);
    const module = code === null ? null : link(path, code, 'module');
    if (module) {
      for (const { target } of module.imports) await visit(target, [...trail, path]);
      modules.push(module);
    }
    state.set(path, 'done');
  }

  const scripts: Record<string, LinkedModule> = {};
  if (request.entry) await visit(request.entry, []);
  for (const script of request.scripts ?? []) {
    if (script.inline) {
      const linked = link(script.path, script.inline.code, script.type === 'module' ? 'module' : 'script', script.inline.lineOffset);
      if (!linked) continue;
      for (const { target } of linked.imports) await visit(target, []);
      scripts[script.key] = linked;
    } else if (script.type === 'module') {
      await visit(script.path, []);
    } else {
      const code = await toJavaScript(script.path);
      if (code === null) continue;
      // `moduleDetection: force` makes TypeScript add this marker, which classic scripts reject.
      const linked = link(script.path, code.replace(/^export \{\};\s*$/m, ''), 'script');
      if (!linked) continue;
      for (const { target } of linked.imports) await visit(target, []);
      scripts[script.key] = linked;
    }
  }

  const unique = new Map(diagnostics.map((d) => [JSON.stringify(d), d]));
  const emittedByPath = new Map(emitted.map((file) => [file.path, file]));
  return { diagnostics: [...unique.values()], modules, scripts, emitted: [...emittedByPath.values()] };
}
