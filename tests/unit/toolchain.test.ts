import { describe, expect, test } from 'vitest';
import { build } from '@/core/toolchain/build';
import { libs } from '@/core/toolchain/libs';
import { resolveLocal } from '@/core/toolchain/resolve';
import { TypeScriptCompiler } from '@/core/toolchain/typescript';
import type { BuildRequest } from '@/core/toolchain/types';

const compiler = new TypeScriptCompiler(libs);
const run = (files: Record<string, string>, request: Partial<BuildRequest> = {}) =>
  build({ mode: 'typescript', files: Object.entries(files).map(([path, content]) => ({ path, content })), entry: Object.keys(files)[0], ...request }, async (ext) => (ext === 'ts' ? compiler : null));

describe('resolution', () => {
  const has = (path: string) => ['a.js', 'lib/b.ts', 'lib/index.js', 'data.json'].includes(path);
  test.each([
    ['main.js', './a', 'a.js'],
    ['main.js', './lib/b.js', 'lib/b.ts'],
    ['main.js', './lib', 'lib/index.js'],
    ['lib/b.ts', '../data', 'data.json'],
    ['lib/b.ts', '/a.js', 'a.js'],
    ['main.js', '../a.js', null],
    ['main.js', './missing', null],
  ])('%s imports %s', (from, specifier, expected) => expect(resolveLocal(from, specifier, has)).toBe(expected));
});

describe('build', () => {
  test('orders modules by dependency', async () => {
    const result = await run({ 'main.js': 'import "./a.js"; import "./b.js";', 'a.js': 'import "./b.js";', 'b.js': '' }, { mode: 'javascript' });
    expect(result.modules.map((m) => m.path)).toEqual(['b.js', 'a.js', 'main.js']);
  });

  test('explains cycles, packages, missing files and computed imports', async () => {
    const result = await run({ 'main.js': 'import "./a.js";\nimport "react";\nimport "./nope";\nimport("./" + x);', 'a.js': 'import "./main.js";' }, { mode: 'javascript' });
    const messages = result.diagnostics.map((d) => `${d.line ?? '-'} ${d.message}`).join('\n');
    expect(messages).toContain('Circular imports are not supported here: main.js → a.js → main.js');
    expect(messages).toContain('2 Cannot import "react"');
    expect(messages).toContain('3 Cannot find "./nope"');
    expect(messages).toContain('4 import() only works with a plain string');
  });

  test('keeps types, erases type-only imports and resolves JSON', async () => {
    const result = await run({
      'main.ts': 'import type { T } from "./types";\nimport data from "./data.json";\nconst t: T = { n: data.n };\nconsole.log(t);',
      'types.ts': 'export interface T { n: number }',
      'data.json': '{ "n": 1 }',
    });
    expect(result.diagnostics).toEqual([]);
    expect(result.modules.map((m) => m.path)).toEqual(['data.json', 'main.ts']);
  });

  test('reports syntax errors before types, with positions', async () => {
    const result = await run({ 'main.ts': 'const a: number = "x";\nconst b = ;' });
    expect(result.diagnostics).toEqual([expect.objectContaining({ kind: 'syntax', line: 2, column: 11, code: 'TS1109' })]);
    expect(result.modules).toEqual([]);
  });

  test('uses worker types for scripts and DOM types for pages', async () => {
    const source = { 'main.ts': 'document.title = "x"; const name = "ok"; console.log(name, structuredClone(1));' };
    expect((await run(source)).diagnostics.map((d) => d.code)).toEqual(['TS2584']);
    const web = await run(source, { mode: 'web', entry: undefined, scripts: [{ key: '0', path: 'main.ts', type: 'classic' }] });
    expect(web.diagnostics).toEqual([]);
    expect(web.scripts['0']?.code).not.toContain('export');
  });

  test('sees edits between builds', async () => {
    expect((await run({ 'main.ts': 'const a: number = "x";' })).diagnostics).toHaveLength(1);
    expect((await run({ 'main.ts': 'const a: number = 1;' })).diagnostics).toHaveLength(0);
  });

  test('guards every kind of loop in pages without moving lines', async () => {
    const source = 'for (const a of [1, 2]) for (let i = 0; i < 2; i++) out.push(a + i);\nlet n = 0;\nwhile (n < 2) { n++; }\ndo n--; while (n);\nfor (const k in { x: 1 }) out.push(k);\nif (1) for (;;) break; else out.push("no");';
    const { scripts } = await run({ 'index.html': '' }, { mode: 'web', entry: undefined, scripts: [{ key: '0', path: 'index.html', type: 'classic', inline: { code: source, lineOffset: 0 } }] });
    const code = scripts['0']!.code;
    expect(code.split('\n')).toHaveLength(6);
    const out: unknown[] = [];
    let calls = 0;
    new Function('out', '__codelabGuard', code)(out, () => calls++);
    expect(out).toEqual([1, 2, 2, 3, 'x']);
    expect(calls).toBe(2 + 4 + 2 + 2 + 1 + 1);
  });
});
