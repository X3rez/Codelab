import { format } from 'prettier';
import { readdirSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { createProject, entryOf } from '@/core/projects/create';
import { BUILTIN_SNIPPETS } from '@/core/snippets/builtin';
import { fitsIn, searchSnippets, SNIPPET_CATEGORIES } from '@/core/snippets/types';
import { loadTemplate, TEMPLATES } from '@/core/templates/catalog';
import { build } from '@/core/toolchain/build';
import { libs } from '@/core/toolchain/libs';
import { TypeScriptCompiler } from '@/core/toolchain/typescript';
import { languageOf } from '@/core/languages/registry';

const compiler = new TypeScriptCompiler(libs);
const load = async (extension: string) => (extension === 'ts' ? compiler : null);

describe('templates', () => {
  test('the catalog matches the folders and the requested amounts', () => {
    expect(TEMPLATES.map((t) => t.id).sort()).toEqual(readdirSync('templates').sort());
    const count = (mode: string) => TEMPLATES.filter((t) => t.mode === mode).length;
    expect([count('javascript'), count('typescript'), count('web')]).toEqual([10, 8, 8]);
  });

  test.each(TEMPLATES)('$id builds without problems and is already formatted', async (template) => {
    const seed = await loadTemplate(template);
    const { project } = createProject(seed);
    const entry = entryOf(project);
    expect(entry).toBe(seed.open);
    const scripts = seed.files.filter((f) => /\.(js|ts)$/.test(f.path));
    const result = await build(
      template.mode === 'web'
        ? { mode: 'web', files: seed.files, scripts: scripts.map((f, i) => ({ key: String(i), path: f.path, type: /^(import|export) /m.test(f.content) ? 'module' : 'classic' })) }
        : { mode: template.mode, files: seed.files, entry: entry ?? '' },
      load,
    );
    expect(result.diagnostics).toEqual([]);
    for (const file of seed.files) {
      expect(await format(file.content, { parser: languageOf(file.path)?.prettierParser, singleQuote: true })).toBe(file.content);
    }
  });
});

describe('built-in snippets', () => {
  test('cover every category with unique ids and complete data', () => {
    expect(new Set(BUILTIN_SNIPPETS.map((s) => s.id)).size).toBe(BUILTIN_SNIPPETS.length);
    for (const category of SNIPPET_CATEGORIES) expect(BUILTIN_SNIPPETS.filter((s) => s.category === category).length).toBeGreaterThanOrEqual(4);
    for (const snippet of BUILTIN_SNIPPETS) expect(snippet.name && snippet.description && snippet.code.trim()).toBeTruthy();
  });

  test('scripts compile', async () => {
    for (const { id, code, language } of BUILTIN_SNIPPETS.filter((s) => s.language !== 'css')) {
      const path = language === 'typescript' ? 'a.ts' : 'a.js';
      const { diagnostics } = await build({ mode: 'web', files: [{ path, content: code }], scripts: [{ key: '0', path, type: 'classic' }] }, load);
      expect({ id, diagnostics }).toEqual({ id, diagnostics: [] });
    }
  });

  test('do what they say', async () => {
    const use = <T>(id: string, expression: string): T => new Function(`${BUILTIN_SNIPPETS.find((s) => s.id === `builtin:${id}`)?.code}\nreturn ${expression};`)() as T;
    expect(use('slugify', 'slugify("  ¡Canción nueva, Año 2! ")')).toBe('cancion-nueva-ano-2');
    expect(use('truncate', 'truncate("Hello world", 7)')).toBe('Hello…');
    expect(use('template', 'fill("Hi {name}, {x}", { name: "Ada" })')).toBe('Hi Ada, {x}');
    expect(use('chunk', 'chunk([1, 2, 3, 4, 5], 2)')).toEqual([[1, 2], [3, 4], [5]]);
    expect(use('range', '[range(0, 3), range(1, 6, 2), range(3, 0)]')).toEqual([[0, 1, 2], [1, 3, 5], []]);
    expect(use('sort-by', 'sortBy([{ n: 2 }, { n: 1 }], (x) => x.n)')).toEqual([{ n: 1 }, { n: 2 }]);
    expect(use('shuffle', 'shuffle([1, 2, 3]).sort()')).toEqual([1, 2, 3]);
    expect(use('pick', 'pick({ a: 1, b: 2 }, ["a", "z"])')).toEqual({ a: 1 });
    expect(use('omit', 'omit({ a: 1, b: 2 }, ["a"])')).toEqual({ b: 2 });
    expect(use('clamp', '[clamp(5, 0, 3), clamp(-1, 0, 3)]')).toEqual([3, 0]);
    expect(use('days-between', 'daysBetween(new Date(2026, 2, 1), new Date(2026, 3, 1))')).toBe(31);
    expect(use('add-days', 'addDays(new Date(2026, 0, 31), 1).getMonth()')).toBe(1);
    expect(use('pipe', 'pipe((x) => x + 1, (x) => x * 2)(3)')).toBe(8);
    await expect(use<Promise<number>>('retry', '(() => { let n = 0; return retry(async () => { if (++n < 3) throw 0; return n; }, { delay: 1 }); })()')).resolves.toBe(3);
    await expect(use<Promise<unknown>>('timeout', 'withTimeout(new Promise(() => {}), 5)')).rejects.toThrow('5 ms');
  });

  test('search and language rules', () => {
    expect(searchSnippets(BUILTIN_SNIPPETS, 'wait calls').map((s) => s.name)).toEqual(['Debounce']);
    expect([fitsIn('javascript', 'typescript'), fitsIn('typescript', 'javascript'), fitsIn('css', undefined)]).toEqual([true, false, false]);
  });
});
