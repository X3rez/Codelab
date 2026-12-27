import { expect, test } from '@playwright/test';
import { editor, file, log, menu, newProject, open, runCode, status, write } from './app';

test('opens ready to code and runs with the keyboard', async ({ page }) => {
  await open(page);
  await page.keyboard.press('ControlOrMeta+Enter');
  await expect(log(page)).toContainText('[2, 4, 6, 8, 10]');
  await expect(status(page)).toHaveText(/Finished · [\d.]+ ms/);
});

test('inspects, filters, searches, copies and clears output', async ({ page }) => {
  await open(page);
  await write(page, `console.log({ name: 'Christopher', skills: ['JavaScript', 'TypeScript'] });
console.table([{ id: 1, city: 'Lima' }]);
console.warn('careful');
console.info(new Map([['k', new Set([1])]]), null, undefined);
console.log('<b>not html</b>');`);
  await runCode(page);
  await log(page).getByRole('button', { name: /Christopher/ }).click();
  await log(page).getByRole('button', { name: /^skills/ }).click();
  await expect(log(page)).toContainText('1: "TypeScript"');
  await expect(log(page).getByRole('cell', { name: 'Lima' })).toBeVisible();
  await expect(log(page)).toContainText('<b>not html</b>');
  await page.getByLabel('Message type').selectOption('warn');
  await expect(log(page)).toContainText('careful');
  await expect(log(page)).not.toContainText('Christopher');
  await page.getByLabel('Message type').selectOption('all');
  await page.getByRole('searchbox', { name: 'Search output' }).fill('lima');
  await expect(log(page).locator('[data-level]')).toHaveCount(1);
  await page.getByRole('searchbox').fill('');
  await page.getByRole('button', { name: 'Copy output' }).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain('{ name: "Christopher", skills: ["JavaScript", "TypeScript"] }');
  expect(copied).toContain('Map { "k" => Set [1] } null undefined');
  await page.getByRole('button', { name: 'Clear output' }).click();
  await expect(log(page).locator('[data-level]')).toHaveCount(0);
});

test('stops an endless loop by hand and by itself, then keeps working', async ({ page }) => {
  await open(page);
  await write(page, 'console.log("start");\nwhile (true) {}');
  await runCode(page, 'running');
  await expect(log(page)).toContainText('start');
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(status(page)).toHaveText('Stopped');
  // Real limits on purpose: this is the only test that waits for them.
  await page.getByRole('button', { name: 'Restart' }).click();
  await expect(log(page)).toContainText('Stopped: the code blocked for more than 5 s', { timeout: 9000 });
  await write(page, 'console.log("fine");');
  await runCode(page);
  await expect(log(page)).toContainText('fine');
});

test('shows errors with a link to their line', async ({ page }) => {
  await open(page);
  await write(page, 'const a = 1;\n\nfunction fail() {\n  throw new RangeError("too far");\n}\nfail();');
  await runCode(page, 'error');
  await expect(log(page)).toContainText('Uncaught RangeError: too far');
  await log(page).getByRole('button', { name: 'main.js:4:9' }).click();
  await expect(page.getByText('Ln 4, Col 9')).toBeVisible();
  await write(page, 'const = 1;');
  await runCode(page, 'error');
  await expect(log(page).getByRole('button', { name: 'main.js:1' })).toBeVisible();
});

test('checks, compiles and runs TypeScript', async ({ page }) => {
  await open(page);
  await newProject(page, 'TypeScript');
  await write(page, "interface User { name: string }\nconst user: User = { name: 5 };\nconsole.log(user.name);");
  await page.getByRole('tab', { name: /Problems/ }).click();
  await page.getByRole('button', { name: /Type 'number' is not assignable to type 'string'.*main\.ts:2:22/ }).click();
  await expect(page.getByText('Ln 2, Col 22')).toBeVisible();
  await page.getByRole('tab', { name: 'Console' }).click();
  await runCode(page);
  await expect(log(page)).toContainText("TS2322 Type 'number' is not assignable to type 'string'.");
  await expect(log(page).locator('[data-level="log"]')).toContainText('5');
  await page.getByRole('tab', { name: 'Compiled JS' }).click();
  await expect(page.getByTestId('compiled')).toContainText('const user = { name: 5 };');
  await expect(page.getByTestId('compiled')).not.toContainText('interface');
});

test('the editor knows about other files, and undo survives switching tabs', async ({ page }) => {
  await open(page);
  await newProject(page, 'TypeScript');
  await page.getByRole('button', { name: 'New file' }).click();
  await page.getByLabel('File name').fill('math.ts');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('tab', { name: 'math.ts' })).toHaveAttribute('aria-selected', 'true');
  await write(page, 'export const double = (n: number) => n * 2;');
  await page.getByRole('tab', { name: 'main.ts' }).click();
  await write(page, 'import { double } from "./math";\nconsole.log(double(21));');
  await runCode(page);
  await expect(log(page)).toContainText('42');
  await expect(page.getByRole('tab', { name: /Problems/ })).toHaveText('Problems');
  await page.getByRole('tab', { name: 'math.ts' }).click();
  await page.getByRole('tab', { name: 'main.ts' }).click();
  await expect(editor(page)).toContainText('double(21)');
  await page.keyboard.press('ControlOrMeta+Z');
  await expect(editor(page)).toContainText('interface User');
  await menu(page, 'main.ts', 'Always run this file');
  await page.getByRole('tab', { name: 'math.ts' }).click();
  await page.keyboard.press('ControlOrMeta+Enter');
  await expect(log(page)).toContainText('Christopher');
});

test('formats with the shortcut and explains why it cannot', async ({ page }) => {
  await open(page);
  await write(page, 'const   a={b:1}\nconsole.log( a )');
  await page.keyboard.press('Shift+Alt+F');
  await expect(editor(page).locator('.view-line').first()).toHaveText('const a = { b: 1 };');
  await write(page, 'const = ;');
  await page.keyboard.press('Shift+Alt+F');
  await expect(page.getByRole('alert').filter({ hasText: 'Could not format' })).toBeVisible();
});

test('manages files and folders', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'New folder' }).click();
  await page.getByLabel('Folder name').fill('lib');
  await page.keyboard.press('Enter');
  await menu(page, 'lib', 'New file');
  await page.getByLabel('File name').fill('bad.exe');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Use one of these extensions')).toBeVisible();
  await page.getByLabel('File name').fill('a.js');
  await page.keyboard.press('Enter');
  await expect(file(page, 'a.js')).toHaveAttribute('aria-level', '2');
  await menu(page, 'a.js', 'Duplicate');
  await expect(page.getByRole('tab', { name: 'a copy.js' })).toBeVisible();
  await menu(page, 'a copy.js', 'Rename');
  await page.getByLabel('File name').fill('b.js');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('tab', { name: 'b.js' })).toBeVisible();
  await file(page, 'b.js').focus();
  await page.keyboard.press('Alt+ArrowUp');
  await expect(page.getByRole('treeitem')).toHaveText([/main\.js/, /lib/, /b\.js/, /a\.js/]);
  await file(page, 'b.js').dragTo(file(page, 'main.js'), { targetPosition: { x: 40, y: 3 } });
  await expect(page.getByRole('treeitem')).toHaveText([/b\.js/, /main\.js/, /lib/, /a\.js/]);
  await menu(page, 'lib', 'Delete');
  await expect(page.getByRole('alertdialog')).toContainText('the file inside it');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(file(page, 'lib')).toBeVisible();
  await menu(page, 'lib', 'Delete');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('treeitem')).toHaveCount(2);
  await expect(page.getByRole('tab', { name: 'a.js' })).toHaveCount(0);
});
