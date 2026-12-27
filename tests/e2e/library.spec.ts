import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { unzipSync, zipSync } from 'fflate';
import { TEMPLATES } from '../../src/core/templates/names';
import { editor, file, log, newProject, open, preview, ready, runCode, status, write } from './app';

const projectButton = (page: Page) => page.getByRole('button', { name: /^Projects:/ });
async function projectMenu(page: Page, item: string): Promise<void> {
  await projectButton(page).click();
  await page.getByRole('menuitem', { name: item }).click();
}
const row = (page: Page, name: string) => page.getByRole('dialog').getByRole('listitem').filter({ has: page.getByRole('button', { name: `Actions for ${name}`, exact: true }) });
async function rowAction(page: Page, name: string, action: string): Promise<void> {
  await page.getByRole('button', { name: `Actions for ${name}`, exact: true }).click();
  await page.getByRole('menuitem', { name: action }).click();
}

for (const mode of ['javascript', 'typescript', 'web'] as const) {
  test(`every ${mode} template opens, runs and has no errors`, async ({ page }) => {
    await open(page);
    for (const { name } of TEMPLATES.filter((template) => template.mode === mode)) {
      await projectMenu(page, 'From a template…');
      await page.getByRole('dialog').getByRole('button', { name: new RegExp(`^${name} `) }).click();
      await expect(projectButton(page)).toContainText(name);
      await expect(status(page)).toHaveText('Ready');
      await runCode(page, mode === 'web' ? 'live' : 'success');
      if (mode !== 'web') await expect(log(page).locator('[data-level]').first()).toBeVisible();
      await expect(log(page).locator('[data-level="error"]'), name).toHaveCount(0);
      await expect(page.getByRole('tab', { name: 'Problems' }), name).toHaveText('Problems');
    }
  });
}

test('web templates respond to the user', async ({ page }) => {
  await open(page);
  const use = async (name: string) => {
    await projectMenu(page, 'From a template…');
    await page.getByRole('searchbox', { name: 'Search templates' }).fill(name);
    await page.getByRole('dialog').getByRole('button', { name: new RegExp(`^${name} `) }).click();
    await expect(projectButton(page)).toContainText(name);
    await runCode(page, 'live');
    return preview(page);
  };
  let view = await use('DOM Manipulation');
  await view.getByRole('textbox', { name: 'New task' }).fill('<b>Test</b>');
  await view.getByRole('button', { name: 'Add' }).click();
  await expect(view.getByRole('listitem')).toHaveCount(3);
  await expect(view.getByText('<b>Test</b>')).toBeVisible();
  view = await use('Interactive Components');
  await view.getByRole('tab', { name: 'Day' }).press('ArrowRight');
  await expect(view.getByRole('tabpanel')).toHaveText('Seven days at a glance.');
  await view.getByRole('button', { name: 'Choose a color' }).click();
  await view.getByRole('button', { name: 'Coral' }).click();
  await expect(view.getByText('You chose Coral')).toBeVisible();
  view = await use('CSS Grid Playground');
  await view.getByRole('slider', { name: /Columns/ }).fill('5');
  await expect(view.locator('#css')).toContainText('repeat(5, 1fr)');
});

test('searches, sorts, renames, duplicates and deletes projects', async ({ page }) => {
  await open(page);
  await write(page, 'console.log("original");');
  await newProject(page, 'TypeScript');
  await projectMenu(page, 'All projects…');
  const items = page.getByRole('dialog').getByRole('listitem');
  await expect(items).toHaveCount(2);

  await rowAction(page, 'JavaScript playground', 'Duplicate');
  await expect(items).toHaveCount(3);
  await rowAction(page, 'JavaScript playground (copy)', 'Rename');
  await page.getByLabel('Rename project').fill('nope');
  await page.keyboard.press('Escape');
  await expect(row(page, 'JavaScript playground (copy)')).toBeVisible();
  await rowAction(page, 'JavaScript playground (copy)', 'Rename');
  await page.getByLabel('Rename project').fill('Algorithms');
  await page.keyboard.press('Enter');
  await expect(items.first()).toContainText('Algorithms');

  await page.getByLabel('Sort by').selectOption('name');
  await expect(items).toContainText(['Algorithms', 'JavaScript playground', 'TypeScript playground']);
  await page.getByLabel('Sort by').selectOption('createdAt');
  await expect(items.last()).toContainText('JavaScript playground');
  await page.getByRole('searchbox', { name: 'Search projects' }).fill('algo');
  await expect(items).toHaveCount(1);
  await items.getByRole('button', { name: /^Algorithms/ }).click();
  await expect(projectButton(page)).toContainText('Algorithms');
  await expect(editor(page)).toContainText('original');

  // Deleting the open project moves to another one; deleting them all leaves a fresh one.
  for (const name of ['Algorithms', 'TypeScript playground', 'JavaScript playground']) {
    await projectMenu(page, 'All projects…');
    await rowAction(page, name, 'Delete');
    await expect(page.getByRole('alertdialog')).toContainText(`Delete "${name}"?`);
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
    await expect(name === 'JavaScript playground' ? items : row(page, name)).toHaveCount(name === 'JavaScript playground' ? 1 : 0);
    await page.keyboard.press('Escape');
  }
  await page.reload();
  await ready(page);
  await expect(editor(page)).toContainText('const doubled');
});

test('refuses to delete a project that another tab is using', async ({ page, context }) => {
  await open(page);
  await newProject(page, 'TypeScript');
  const second = await context.newPage();
  await open(second);
  await newProject(second, 'JavaScript');
  await projectMenu(second, 'All projects…');
  await rowAction(second, 'TypeScript playground', 'Delete');
  await second.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(second.getByRole('alert').filter({ hasText: 'open in another tab' })).toBeVisible();
  await expect(row(second, 'TypeScript playground')).toBeVisible();
});

test('exports a ZIP and imports it back as a new project', async ({ page }) => {
  await open(page);
  await newProject(page, 'Web page');
  await page.getByRole('tab', { name: 'styles.css' }).click();
  await write(page, 'h1 { color: rgb(9, 9, 9); }');
  const [download] = await Promise.all([page.waitForEvent('download'), projectMenu(page, 'Export as ZIP')]);
  expect(download.suggestedFilename()).toBe('Web playground.zip');
  const bytes = new Uint8Array(await readFile(await download.path()));
  const text = new TextDecoder().decode(unzipSync(bytes)['styles.css']);
  expect(text).toBe('h1 { color: rgb(9, 9, 9); }');

  const upload = async (buffer: Uint8Array, name: string) => {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), projectMenu(page, 'Import ZIP…')]);
    await chooser.setFiles({ name, mimeType: 'application/zip', buffer: Buffer.from(buffer) });
  };
  await upload(bytes, 'whatever.zip');
  await expect(page.getByText('Imported "Web playground"')).toBeVisible();
  await runCode(page, 'live');
  await expect(preview(page).locator('h1')).toHaveCSS('color', 'rgb(9, 9, 9)');

  await upload(zipSync({ 'demo/main.ts': new TextEncoder().encode('console.log("from zip");'), 'demo/photo.png': new Uint8Array(4) }), 'demo.zip');
  await expect(page.getByText('1 file was left out')).toBeVisible();
  await expect(projectButton(page)).toContainText('demo');
  await runCode(page);
  await expect(log(page)).toContainText('from zip');
  await upload(new Uint8Array([1, 2, 3]), 'broken.zip');
  await expect(page.getByRole('alert').filter({ hasText: 'not a valid ZIP' })).toBeVisible();
});

test('finds, inserts, copies and favorites snippets', async ({ page }) => {
  await open(page);
  await page.getByRole('tab', { name: 'Snippets' }).click();
  const list = page.getByRole('list', { name: 'Snippets' });
  await page.getByRole('searchbox', { name: 'Search snippets' }).fill('clamp numbers');
  await list.getByRole('button', { name: /^Clamp/ }).click();
  await write(page, '');
  await list.getByRole('button', { name: 'Insert in the editor' }).click();
  await expect(editor(page)).toContainText('const clamp = (value, min, max)');
  await page.keyboard.type('console.log(clamp(50, 0, 10));');
  await runCode(page);
  await expect(log(page)).toContainText('10');
  await list.getByRole('button', { name: 'Copy' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('const clamp');
  await list.getByRole('button', { name: 'Add to favorites' }).click();
  await page.getByRole('searchbox', { name: 'Search snippets' }).fill('');
  await page.getByLabel('Category').selectOption('CSS');
  await list.getByRole('button', { name: /^Center content/ }).click();
  await expect(list.getByRole('button', { name: 'Open a CSS file to insert this snippet' })).toHaveAttribute('aria-disabled', 'true');
  await page.reload();
  await page.getByLabel('Category').selectOption('Favorites');
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await expect(list).toContainText('Clamp');
});

test('saves, edits, reuses and deletes a snippet of your own', async ({ page }) => {
  await open(page);
  await write(page, 'const secret = 42;');
  await page.keyboard.press('ControlOrMeta+A');
  await page.getByRole('tab', { name: 'Snippets' }).click();
  await page.getByRole('button', { name: 'Save a snippet' }).click();
  const form = page.getByRole('dialog');
  await expect(form.getByLabel('Code')).toHaveValue('const secret = 42;');
  await form.getByRole('button', { name: 'Save snippet' }).click();
  await expect(form.getByRole('alert')).toHaveText('Give the snippet a name and some code.');
  await form.getByLabel('Name').fill('My constant');
  await form.getByLabel('Category').selectOption('Numbers');
  await form.getByRole('button', { name: 'Save snippet' }).click();
  await newProject(page, 'TypeScript');
  await page.reload();
  await ready(page);
  await page.getByLabel('Category').selectOption('My snippets');
  const list = page.getByRole('list', { name: 'Snippets' });
  await list.getByRole('button', { name: /^My constant/ }).click();
  await list.getByRole('button', { name: 'Edit', exact: true }).click();
  await form.getByLabel('Code').fill('const secret = 43;');
  await form.getByRole('button', { name: 'Save snippet' }).click();
  await write(page, '');
  await list.getByRole('button', { name: 'Insert in the editor' }).click();
  await expect(editor(page)).toContainText('const secret = 43;');
  await list.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(list).toContainText('You have no snippets here yet');
  await page.getByRole('tab', { name: 'Files' }).click();
  await expect(file(page, 'main.ts')).toBeVisible();
});

test('the sidebar can be resized and remembers its width', async ({ page }) => {
  await open(page);
  const width = async () => Math.round((await page.getByRole('complementary').boundingBox())?.width ?? 0);
  expect(await width()).toBe(240);
  const handle = page.getByRole('separator', { name: 'Resize sidebar' });
  const box = (await handle.boundingBox())!;
  await page.mouse.move(box.x, 400);
  await page.mouse.down();
  await page.mouse.move(box.x + 90, 400, { steps: 5 });
  await page.mouse.up();
  await expect.poll(width).toBeGreaterThan(320);
  const resized = await width();
  await page.reload();
  await ready(page);
  expect(Math.abs((await width()) - resized)).toBeLessThan(4);
});
