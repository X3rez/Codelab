import { expect, test, type Page } from '@playwright/test';
import type { SerializedValue } from '../../src/core/console/protocol';
import type { Outcome } from './harness';

type Options = { mode?: 'javascript' | 'typescript' | 'web'; until?: 'end' | 'loaded'; settleMs?: number; limits?: { blockMs: number; totalMs: number }; blockOnTypeErrors?: boolean; entry?: string };

const run = (page: Page, files: Record<string, string>, options: Options = {}): Promise<Outcome> =>
  page.evaluate(([f, o]) => (window as unknown as { harness: { run(f: unknown, o: unknown): Promise<Outcome> } }).harness.run(f, o), [files, options] as const);

const plain = (value: SerializedValue | undefined): string => (!value ? '' : 'v' in value && value.v !== undefined ? String(value.v) : value.t);
const text = (result: Outcome) => result.messages.map((m) => m.args.map(plain).join(' '));
const web = (body: string, extra: Record<string, string> = {}) => ({ 'index.html': `<!DOCTYPE html>\n<html><head></head><body>${body}</body></html>`, ...extra });
const page$ = { mode: 'web', until: 'loaded', settleMs: 200 } as const;

test.beforeEach(async ({ page }) => {
  await page.goto('/tests/e2e/harness.html');
  await page.waitForFunction(() => 'harness' in window);
});

test.describe('JavaScript', () => {
  test('captures console output and source lines', async ({ page }) => {
    const result = await run(page, { 'main.js': 'const n = [1, 2, 3];\n\nconsole.log(n.map(x => x * 2));\nconsole.warn("careful", 7);' });
    expect(result.outcome).toBe('success');
    expect(result.messages[0]?.args[0]).toMatchObject({ t: 'array', size: 3, entries: [{ v: { v: '2' } }, { v: { v: '4' } }, { v: { v: '6' } }] });
    expect(text(result)[1]).toBe('careful 7');
    expect(result.origins).toEqual(['main.js:3', 'main.js:4']);
  });

  test('waits for timers and promises', async ({ page }) => {
    const result = await run(page, { 'main.js': 'setTimeout(() => console.log("late"), 200);\nconst v = await new Promise(r => setTimeout(() => r("tla"), 50));\nconsole.log(v);' });
    expect(text(result)).toEqual(['tla', 'late']);
    expect(result.outcome).toBe('success');
    expect(result.ms).toBeGreaterThan(180);
  });

  test('links local modules', async ({ page }) => {
    const result = await run(page, {
      'main.js': 'import { add } from "./lib/math.js";\nimport config from "./config.json" with { type: "json" };\nconsole.log(add(2, 3), config.name);\nconst lazy = await import("./lib/lazy.js");\nconsole.log(lazy.default);',
      'lib/math.js': 'export { add } from "../add.js";',
      'add.js': 'export const add = (a, b) => a + b;',
      'lib/lazy.js': 'export default "lazy";',
      'config.json': '{ "name": "demo" }',
    });
    expect(text(result)).toEqual(['5 demo', 'lazy']);
  });

  test('reports runtime errors, rejections and syntax errors', async ({ page }) => {
    const runtime = await run(page, { 'main.js': 'Promise.reject(new TypeError("async"));\nfunction fail() {\n  null.x;\n}\nfail();' });
    expect(runtime.outcome).toBe('error');
    expect(runtime.messages.map((m) => m.uncaught).sort()).toEqual(['error', 'rejection']);
    const error = runtime.messages.find((m) => m.uncaught === 'error')?.args[0];
    expect(error).toMatchObject({ t: 'error', stack: expect.stringContaining('codelab:///main.js:3') });
    const syntax = await run(page, { 'main.js': 'const a = 1;\nconst = 2;' });
    expect(syntax.outcome).toBe('invalid');
    expect(syntax.diagnostics[0]).toMatchObject({ kind: 'syntax', path: 'main.js', line: 2 });
  });

  test('stops infinite loops while the page stays responsive', async ({ page }) => {
    const pending = run(page, { 'main.js': 'console.log("before"); while (true) {}' });
    expect(await page.evaluate(() => 1 + 1)).toBe(2);
    const result = await pending;
    expect(result.outcome).toBe('blocked');
    expect(text(result)).toEqual(['before']);
    expect((await run(page, { 'main.js': 'console.log("again")' })).outcome).toBe('success');
  });

  test('limits output from a logging loop', async ({ page }) => {
    const result = await run(page, { 'main.js': 'for (let i = 0; i < 1e5; i++) console.log(i);' }, { limits: { blockMs: 10_000, totalMs: 20_000 } });
    expect(result.messages.length).toBe(5001);
    expect(text(result).at(-1)).toContain('Output limit reached');
  });

  test('ends long runs at the total limit', async ({ page }) => {
    expect((await run(page, { 'main.js': 'setInterval(() => {}, 100);' }, { limits: { blockMs: 1000, totalMs: 700 } })).outcome).toBe('timeout');
  });

  test('cannot reach CodeLab storage, page or network', async ({ page }) => {
    await page.evaluate(() => new Promise<void>((resolve) => { const r = indexedDB.open('secret'); r.onsuccess = () => { r.result.close(); resolve(); }; }));
    const result = await run(page, {
      'main.js': `const attempt = async (name, fn) => { try { console.log(name, 'REACHED', String(await fn())); } catch (e) { console.log(name, 'blocked'); } };
await attempt('origin', () => { if (self.origin === 'null') throw 0; return self.origin; });
await attempt('indexedDB', () => new Promise((ok, no) => { const r = indexedDB.open('secret'); r.onsuccess = () => ok('open'); r.onerror = no; }));
await attempt('caches', () => caches.keys());
await attempt('document', () => document.title);
await attempt('parent', () => parent.document);
await attempt('fetch', () => fetch('http://localhost:5182/'));
await attempt('xhr', () => { const x = new XMLHttpRequest(); x.open('GET', 'http://localhost:5182/', false); x.send(); });
await attempt('websocket', () => new Promise((ok, no) => { const s = new WebSocket('ws://localhost:5182/'); s.onopen = ok; s.onerror = no; }));
await attempt('importScripts', () => importScripts('http://localhost:5182/x.js'));
await attempt('remote import', () => new Function('return import("http://localhost:5182/tests/e2e/harness.ts")')());
await attempt('broadcast', () => new Promise((ok, no) => { const c = new BroadcastChannel('codelab'); c.onmessage = ok; setTimeout(no, 100); }));`,
    });
    const lines = text(result);
    expect(lines).toHaveLength(11);
    expect(lines.filter((line) => !line.endsWith('blocked'))).toEqual([]);
  });
});

test.describe('TypeScript', () => {
  test('type checks, runs and maps lines back', async ({ page }) => {
    const files = { 'main.ts': 'interface User {\n  name: string;\n}\nimport { age } from "./age";\nconst user: User = { name: 1 };\nconsole.log(user.name, age);\nthrow new Error("boom");', 'age.ts': 'export const age: number = 27;' };
    const result = await run(page, files, { mode: 'typescript' });
    expect(result.diagnostics).toEqual([expect.objectContaining({ kind: 'type', path: 'main.ts', line: 5, column: 22, code: 'TS2322' })]);
    expect(text(result)[0]).toBe('1 27');
    expect(result.origins[0]).toBe('main.ts:6');
    expect(result.emitted.map((f) => f.path).sort()).toEqual(['age.ts', 'main.ts']);
    const strict = await run(page, files, { mode: 'typescript', blockOnTypeErrors: true });
    expect(strict).toMatchObject({ outcome: 'invalid', messages: [] });
  });
});

test.describe('Web pages', () => {
  const frame = (page: Page) => page.frameLocator('#preview iframe');

  test('combines HTML, CSS and scripts', async ({ page }) => {
    const result = await run(
      page,
      {
        'index.html': '<!DOCTYPE html>\n<html><head><link rel="stylesheet" href="styles.css">\n<script defer src="script.js"></script>\n<script type="module" src="./mod.js"></script></head><body><button id="b">0</button>\n<script>\nconsole.log("inline");\n</script></body></html>',
        'styles.css': '@import "./base.css";\n#b { color: rgb(1, 2, 3); }',
        'base.css': '#b { width: 123px; }',
        'script.js': 'let n = 0;\nconst b = document.querySelector("#b");\nb.addEventListener("click", () => { b.textContent = ++n; console.log("clicked", n); });',
        'mod.js': 'import { a } from "./a.js";\naddEventListener("DOMContentLoaded", () => console.log("ready", a));',
        'a.js': 'import "./mod.js";\nexport const a = "cycle ok";',
      },
      page$,
    );
    expect(result.diagnostics).toEqual([]);
    expect(text(result)).toEqual(['inline', 'ready cycle ok']);
    expect(result.origins).toEqual(['index.html:6', 'mod.js:2']);
    const button = frame(page).locator('#b');
    await expect(button).toHaveCSS('color', 'rgb(1, 2, 3)');
    await expect(button).toHaveCSS('width', '123px');
    await button.click();
    await expect(button).toHaveText('1');
  });

  test('script.ts stands in for script.js, and missing files are reported', async ({ page }) => {
    const result = await run(page, web('<script src="script.js"></script><script src="nope.js"></script>', { 'script.ts': 'const n: number = 5;\nconsole.log(n);' }), page$);
    expect(text(result)).toEqual(['5']);
    expect(result.diagnostics).toEqual([expect.objectContaining({ severity: 'warning', message: 'Cannot find the script "nope.js".' })]);
  });

  test('runs forms, canvas, dialogs and memory storage', async ({ page }) => {
    const result = await run(
      page,
      web(`<form><input name="q" value="hi"><button>Go</button></form><canvas></canvas><script>
document.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); console.log('submit', new FormData(e.target).get('q')); });
document.querySelector('form').requestSubmit();
const c = document.querySelector('canvas').getContext('2d'); c.fillStyle = '#f00'; c.fillRect(0, 0, 9, 9); console.log(c.getImageData(1, 1, 1, 1).data[0]);
localStorage.setItem('k', 'v'); localStorage.other = 1; console.log(localStorage.getItem('k'), localStorage.length);
alert('hey');
</script>`),
      page$,
    );
    expect(text(result)).toEqual(['submit hi', '255', 'v 2', 'alert("hey")']);
  });

  test('breaks blocking loops and keeps the page alive', async ({ page }) => {
    const result = await run(page, web('<p>ok</p><script>\nlet i = 0;\nwhile (true) i++;\n</script><script>console.log("after")</script>'), page$);
    expect(text(result)[0]).toContain('Loop stopped');
    expect(text(result)[1]).toBe('after');
    await expect(frame(page).locator('p')).toHaveText('ok');
  });

  test('cannot reach CodeLab, navigate it or use the network', async ({ page }) => {
    const result = await run(
      page,
      web(`<img src="http://localhost:5182/x.png"><script>
const attempt = async (name, fn) => { try { const v = await fn(); console.log(name, 'REACHED', String(v)); } catch { console.log(name, 'blocked'); } };
(async () => {
  await attempt('parent.document', () => parent.document.title);
  await attempt('parent.localStorage', () => parent.localStorage.length);
  await attempt('top.location', () => { top.location.href = 'about:blank'; });
  await attempt('cookie', () => document.cookie);
  await attempt('indexedDB', () => new Promise((ok, no) => { const r = indexedDB.open('secret'); r.onsuccess = () => ok('open'); r.onerror = no; }));
  await attempt('fetch', () => fetch('http://localhost:5182/'));
  await attempt('popup', () => { if (!window.open('about:blank')) throw 0; return 'opened'; });
  for (let i = 0; i < 3; i++) parent.postMessage({ type: 'codelab:hello', runId: 'forged' }, '*', [new MessageChannel().port1]);
  parent.postMessage([{ t: 'console', level: 'log', args: [{ t: 'string', v: 'FORGED' }], at: 0, depth: 0 }], '*');
  console.log('done');
})();
</script>`),
      page$,
    );
    const lines = text(result);
    expect(lines.filter((l) => l.includes('REACHED') || l.includes('FORGED'))).toEqual([]);
    expect(lines).toContain('done');
    expect(lines.filter((l) => l.includes('Allow network')).length).toBeGreaterThanOrEqual(2);
    expect(page.url()).toContain('harness.html');
  });

  test('ends the run when the page navigates away', async ({ page }) => {
    const result = await run(page, web('<script>setTimeout(() => (location.href = "http://localhost:5182/tests/e2e/harness.html?leak=1"), 100)</script>'), { mode: 'web' });
    expect(['crashed', 'blocked']).toContain(result.outcome);
  });
});
