import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { editor, log, newProject, open, preview, runCode, write } from './app';

async function audit(page: Page, name: string): Promise<void> {
  // Entry animations change opacity, which would count as low contrast halfway through.
  await page.waitForTimeout(250);
  const { violations } = await new AxeBuilder({ page }).exclude('[data-testid="preview-frame"] iframe').analyze();
  expect(violations.map(({ id, nodes }) => `${name}: ${id} ${nodes.map((node) => node.target.join(' ')).join(', ')}`)).toEqual([]);
}

test.describe('accessibility', () => {
  test('the workbench and its panels have no known problems', async ({ page }) => {
    await open(page);
    await runCode(page);
    await audit(page, 'script project');
    await page.getByRole('tab', { name: 'Snippets' }).click();
    await page.getByRole('list', { name: 'Snippets' }).getByRole('button', { name: /^Truncate/ }).click();
    await audit(page, 'snippets');
    await newProject(page, 'Web page');
    await runCode(page, 'live');
    await audit(page, 'web project');
    await page.setViewportSize({ width: 390, height: 800 });
    await audit(page, 'phone');
  });

  test('windows have no known problems', async ({ page }) => {
    await open(page);
    const close = async () => {
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    };
    await page.keyboard.press('ControlOrMeta+K');
    await audit(page, 'palette');
    await close();
    await page.keyboard.press('ControlOrMeta+,');
    await audit(page, 'settings');
    await close();
    for (const item of ['All projects…', 'From a template…']) {
      await page.getByRole('button', { name: /^Projects:/ }).click();
      await page.getByRole('menuitem', { name: item }).click();
      await audit(page, item);
      await close();
    }
  });

  for (const theme of ['codelab-light', 'midnight', 'nord', 'high-contrast']) {
    test(`${theme} has no known problems`, async ({ page }) => {
      await open(page, { theme });
      await newProject(page, 'Web page');
      await runCode(page, 'live');
      await audit(page, theme);
    });
  }

  test('tabs work with the keyboard, and Tab can leave the editor', async ({ page }) => {
    await open(page);
    await page.getByRole('tab', { name: 'Files' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: 'Snippets' })).toBeFocused();
    await expect(page.getByRole('tabpanel', { name: 'Snippets' })).toBeVisible();
    await newProject(page, 'Web page');
    const tabs = page.getByRole('tablist', { name: 'Open files' }).getByRole('tab');
    await tabs.first().focus();
    await page.keyboard.press('ArrowRight');
    await expect(tabs.nth(1)).toBeFocused();
    await page.keyboard.press('Delete');
    await expect(tabs).toHaveCount(2);
    await editor(page).locator('.monaco-editor').first().click();
    const before = await editor(page).locator('.view-lines').textContent();
    await page.keyboard.press('Control+M');
    await page.keyboard.press('Tab');
    expect(await editor(page).locator('.view-lines').textContent()).toBe(before);
    expect(await page.evaluate(() => document.activeElement?.closest('.monaco-editor') === null)).toBe(true);
  });
});

test.describe('editor', () => {
  const lines = (page: Page) => editor(page).locator('.view-line');

  test('completes code, closes brackets, comments and folds', async ({ page }) => {
    await open(page);
    await write(page, '');
    await page.keyboard.type('const list = [1, 2');
    await expect(lines(page).first()).toHaveText('const list = [1, 2]');
    await page.keyboard.press('End');
    await page.keyboard.type(';\nlist.redu');
    const suggestions = page.locator('.suggest-widget.visible');
    await expect(suggestions).toContainText('reduceRight', { timeout: 15_000 });
    await page.keyboard.press('Escape');
    await write(page, 'function add(a, b) {\n  return a + b;\n}\nadd(1, 2);');
    await page.keyboard.press('ControlOrMeta+Home');
    await page.keyboard.press('ControlOrMeta+/');
    await expect(lines(page).first()).toHaveText('// function add(a, b) {');
    await page.keyboard.press('ControlOrMeta+/');
    await expect(lines(page).first()).toHaveText('function add(a, b) {');
    await editor(page).locator('.codicon-folding-expanded').first().click({ force: true });
    await expect(lines(page)).toHaveCount(3);
    await expect(editor(page).locator('.current-line').first()).toBeVisible();
  });

  test('replaces text and edits with several cursors', async ({ page }) => {
    await open(page);
    await write(page, 'let one = 1;\nlet two = 2;');
    await page.keyboard.press('ControlOrMeta+Home');
    await page.keyboard.press('ControlOrMeta+Alt+ArrowDown');
    await page.keyboard.press('ControlOrMeta+Delete');
    await page.keyboard.type('const ');
    await expect(lines(page)).toHaveText(['const one = 1;', 'const two = 2;']);
    await page.keyboard.press('Escape');
    await page.keyboard.press('ControlOrMeta+H');
    await page.getByRole('textbox', { name: 'Find' }).fill('const');
    await page.getByRole('textbox', { name: 'Replace' }).fill('var');
    await page.getByRole('button', { name: /^Replace All/ }).click();
    await expect(lines(page)).toHaveText(['var one = 1;', 'var two = 2;']);
    await editor(page).locator('.view-lines').first().click();
    await page.keyboard.press('ControlOrMeta+Z');
    await expect(lines(page)).toHaveText(['const one = 1;', 'const two = 2;']);
    await page.keyboard.press('ControlOrMeta+Y');
    await expect(lines(page)).toHaveText(['var one = 1;', 'var two = 2;']);
  });

  test('underlines errors and shows types on hover', async ({ page }) => {
    await open(page);
    await newProject(page, 'TypeScript');
    await write(page, "const total: number = 'text';");
    await expect(editor(page).locator('.squiggly-error')).toBeVisible({ timeout: 15_000 });
    await lines(page).first().getByText('total').hover();
    await expect(page.locator('.monaco-hover').filter({ hasText: 'const total: number' }).first()).toBeVisible();
  });
});

test('every console method of the specification works', async ({ page }) => {
  await open(page);
  await write(
    page,
    `console.log('gone');
console.clear();
console.error('an error');
console.debug('a detail');
console.time('job');
console.timeEnd('job');
console.assert(1 === 1, 'hidden');
console.assert(1 === 2, 'shown');
console.log(true, null, undefined, new Date(0), new Error('inner').message);`,
  );
  await runCode(page);
  await expect(log(page).locator('[data-level="error"]').first()).toContainText('an error');
  await expect(log(page).locator('[data-level="debug"]')).toContainText('a detail');
  await expect(log(page)).toContainText(/job: [\d.]+ ms/);
  await expect(log(page)).toContainText('shown');
  await expect(log(page)).not.toContainText('hidden');
  await expect(log(page)).not.toContainText('gone');
  await expect(log(page)).toContainText(/true null undefined .*1970.* inner/);
});

test('pages render SVG, animations and forms', async ({ page }) => {
  await open(page);
  await newProject(page, 'Web page');
  await write(
    page,
    `<style>@keyframes grow { to { width: 200px } } #bar { width: 10px; animation: grow 0.1s forwards }</style>
<svg width="40" height="40"><circle id="dot" cx="20" cy="20" r="15" /></svg><div id="bar">x</div>
<form><label>Name <input name="who" required></label><button>Send</button></form>
<script>document.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); console.log('sent', new FormData(e.target).get('who')); });</script>`,
  );
  await runCode(page, 'live');
  await expect(preview(page).locator('#bar')).toHaveCSS('width', '200px');
  expect((await preview(page).locator('#dot').boundingBox())?.width).toBe(30);
  await preview(page).getByLabel('Name').fill('Ada');
  await preview(page).getByRole('button', { name: 'Send' }).click();
  await expect(log(page)).toContainText('sent Ada');
});

test('long sessions do not accumulate elements, listeners or workers', async ({ page }) => {
  await open(page);
  const cycle = async () => {
    await newProject(page, 'Web page');
    await runCode(page, 'live');
    await newProject(page, 'JavaScript');
    await runCode(page);
    for (const key of ['K', ',']) {
      await page.keyboard.press(`ControlOrMeta+${key}`);
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
  };
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const measure = async () => {
    await cdp.send('HeapProfiler.collectGarbage');
    await cdp.send('HeapProfiler.collectGarbage');
    const { metrics } = await cdp.send('Performance.getMetrics');
    const value = (name: string) => metrics.find((metric) => metric.name === name)?.value ?? 0;
    return { nodes: value('Nodes'), listeners: value('JSEventListeners'), heap: value('JSHeapUsedSize'), workers: page.workers().length };
  };
  for (let i = 0; i < 3; i++) await cycle();
  const early = await measure();
  for (let i = 0; i < 6; i++) await cycle();
  const late = await measure();
  expect(late.nodes).toBeLessThan(early.nodes * 1.1);
  expect(late.listeners).toBeLessThan(early.listeners * 1.1);
  expect(late.heap).toBeLessThan(early.heap * 1.25);
  expect(late.workers).toBeLessThanOrEqual(early.workers);
  expect(await page.locator('iframe').count()).toBeLessThanOrEqual(1);
});

test('shows a message and a way out if a window cannot be loaded', async ({ page }) => {
  await page.route(/Overlays-.*\.js/, (route) => route.abort());
  await open(page);
  await expect(page.getByRole('alert').filter({ hasText: 'Part of CodeLab could not be loaded' })).toBeVisible();
  await runCode(page);
  await expect(log(page)).toContainText('[2, 4, 6, 8, 10]');
});
