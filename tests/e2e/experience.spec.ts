import { expect, test, type Page } from '@playwright/test';
import { editor, file, log, newProject, open, preview, ready, runCode, status, write } from './app';

const palette = (page: Page) => page.getByRole('dialog', { name: 'Command palette' });
const settings = (page: Page) => page.getByRole('dialog', { name: 'Settings' });
const projectButton = (page: Page) => page.getByRole('button', { name: /^Projects:/ });

/** Types a search and confirms with the keyboard only. */
async function command(page: Page, ...searches: string[]): Promise<void> {
  await page.keyboard.press('ControlOrMeta+K');
  for (const search of searches) {
    await expect(palette(page).getByRole('combobox')).toHaveValue('');
    await expect(palette(page).getByRole('option').first()).toBeVisible();
    await page.keyboard.type(search);
    await expect(palette(page).getByRole('option').first()).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Enter');
  }
  await expect(palette(page)).toHaveCount(0);
}

/** Fills the palette page that asks for a name. */
async function commandWithName(page: Page, search: string, name: string): Promise<void> {
  await page.keyboard.press('ControlOrMeta+K');
  await page.keyboard.type(search);
  await page.keyboard.press('Enter');
  await palette(page).getByRole('textbox').fill(name);
  await page.keyboard.press('Enter');
}

test('runs, clears, formats and saves from the palette with the keyboard', async ({ page }) => {
  await open(page, { autoSave: false });
  await write(page, 'const a=1;console.log("from palette",a)');
  await command(page, 'format');
  await expect(editor(page)).toContainText("console.log('from palette', a);");
  await command(page, 'run code');
  await expect(log(page)).toContainText('from palette 1');
  await command(page, 'clear');
  await expect(log(page)).not.toContainText('from palette');
  await expect(page.getByTestId('save-state')).toHaveText('Unsaved changes');
  await command(page, 'save');
  await expect(page.getByTestId('save-state')).toHaveText('Saved in this browser');
  // Focus is back in the editor, ready to type.
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type('// typed');
  await expect(editor(page)).toContainText('// typed');
});

test('moves through the palette with arrows, Backspace and Escape', async ({ page }) => {
  await open(page);
  await page.keyboard.press('ControlOrMeta+K');
  const options = palette(page).getByRole('option');
  await expect(options.first()).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowDown');
  await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(options.last()).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.type('zzzz');
  await expect(palette(page)).toContainText('Nothing matches your search.');
  await page.getByRole('combobox').fill('change theme');
  await page.keyboard.press('Enter');
  await expect(options).toHaveCount(5);
  await page.keyboard.press('Backspace');
  await expect(options.first()).toHaveText(/Run code/);
  await page.keyboard.press('Escape');
  await expect(palette(page)).toHaveCount(0);
  await page.keyboard.press('ControlOrMeta+K');
  await expect(palette(page)).toBeVisible();
  await page.keyboard.press('ControlOrMeta+K');
  await expect(palette(page)).toHaveCount(0);
});

test('manages files and projects from the palette', async ({ page }) => {
  await open(page);
  await commandWithName(page, 'new file', 'utils.js');
  await expect(file(page, 'utils.js')).toBeVisible();
  await page.keyboard.type('export const two = 2;');
  await expect(editor(page)).toContainText('export const two = 2;');
  await commandWithName(page, 'new file', 'main.js');
  await expect(palette(page)).toContainText('"main.js" already exists here.');
  await page.keyboard.press('Escape');
  await commandWithName(page, 'new folder', 'lib');
  await expect(file(page, 'lib')).toBeVisible();
  await command(page, 'main.js');
  await expect(page.getByRole('tab', { name: 'main.js' })).toHaveAttribute('aria-selected', 'true');
  await commandWithName(page, 'rename project', 'Palette kata');
  await expect(projectButton(page)).toContainText('Palette kata');

  await command(page, 'new project', 'generics');
  await expect(projectButton(page)).toContainText('Generics');
  await command(page, 'open project', 'kata');
  await expect(projectButton(page)).toContainText('Palette kata');
  const [download] = await Promise.all([page.waitForEvent('download'), command(page, 'export project')]);
  expect(download.suggestedFilename()).toBe('Palette kata.zip');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), command(page, 'import project')]);
  expect(chooser.isMultiple()).toBe(false);
});

test('changes the language of a file and keeps the project working', async ({ page }) => {
  await open(page);
  await write(page, 'const n = 21;\nconsole.log(n * 2);');
  await command(page, 'change language', 'typescript');
  await expect(file(page, 'main.ts')).toBeVisible();
  await expect(page.getByRole('contentinfo').getByRole('button', { name: 'TypeScript' })).toBeVisible();
  await write(page, 'const n: number = 21;\nconsole.log(n * 2);');
  await runCode(page);
  await expect(log(page)).toContainText('42');
  await page.reload();
  await ready(page);
  await expect(editor(page)).toContainText('n: number');
  await page.getByRole('contentinfo').getByRole('button', { name: 'TypeScript' }).click();
  await palette(page).getByRole('option', { name: 'JavaScript' }).click();
  await expect(file(page, 'main.js')).toBeVisible();

  // A page keeps loading its script after the script becomes TypeScript.
  await newProject(page, 'Web page');
  await page.getByRole('tab', { name: 'script.js' }).click();
  await command(page, 'change language', 'typescript');
  await runCode(page, 'live');
  await preview(page).getByRole('button', { name: 'Click me' }).click();
  await expect(log(page)).toContainText('Clicked 1');
});

test('inserts snippets that fit the open file', async ({ page }) => {
  await open(page);
  await write(page, '');
  await command(page, 'insert snippet', 'clamp');
  await expect(editor(page)).toContainText('const clamp =');
  await newProject(page, 'Web page');
  await page.getByRole('tab', { name: 'styles.css' }).click();
  await page.keyboard.press('ControlOrMeta+K');
  await page.keyboard.type('insert snippet');
  await page.keyboard.press('Enter');
  await expect(palette(page).getByRole('option', { name: /^Center content/ })).toBeVisible();
  await expect(palette(page).getByRole('option', { name: /^Clamp/ })).toHaveCount(0);
});

test('focus mode leaves only code and results', async ({ page }) => {
  await open(page);
  await write(page, 'console.log("focused");');
  await page.keyboard.press('Shift+Alt+Z');
  await expect(page.getByRole('banner')).toHaveCount(0);
  await expect(page.getByRole('contentinfo')).toHaveCount(0);
  await expect(page.getByRole('tree')).toHaveCount(0);
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await expect(log(page)).toContainText('focused');
  await page.getByRole('button', { name: 'Leave focus mode' }).click();
  await expect(page.getByRole('banner')).toBeVisible();
  await expect(page.getByRole('tree')).toBeVisible();
  await expect(log(page)).toContainText('focused');
});

test('focus mode does not reload the page', async ({ page }) => {
  await open(page);
  await newProject(page, 'Web page');
  await runCode(page, 'live');
  await preview(page).getByRole('button', { name: 'Click me' }).click();
  // The page is isolated, so CodeLab only gets shortcuts when focus is outside of it.
  await page.getByRole('tab', { name: 'index.html' }).click();
  await command(page, 'focus mode');
  await expect(page.getByRole('banner')).toHaveCount(0);
  await page.keyboard.press('Shift+Alt+Z');
  await page.keyboard.press('ControlOrMeta+B');
  await expect(page.getByRole('tree')).toHaveCount(0);
  await expect(preview(page).locator('#count')).toHaveText('1');
});

test('settings change the editor right away and survive a reload', async ({ page }) => {
  await open(page);
  await write(page, 'if (true) {\nconsole.log("x")\n}');
  await page.keyboard.press('ControlOrMeta+,');
  const dialog = settings(page);
  await dialog.getByText('Midnight').click();
  await dialog.getByLabel('Font', { exact: true }).selectOption('Fira Code');
  await dialog.getByLabel('Font size').fill('20');
  await dialog.getByLabel('Tab size').selectOption('4');
  await dialog.getByRole('switch', { name: 'Minimap' }).check();
  await dialog.getByRole('switch', { name: 'Interface animations' }).uncheck();
  await dialog.getByLabel('Results panel').selectOption('bottom');
  const check = async () => {
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(11, 14, 24)');
    const line = editor(page).locator('.view-lines').first();
    await expect(line).toHaveCSS('font-size', '20px');
    expect(await line.evaluate((element) => getComputedStyle(element).fontFamily)).toContain('Fira Code');
    await expect(editor(page).locator('.minimap')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-animations', 'off');
    await expect(page.getByRole('button', { name: 'Show results on the right' })).toBeVisible();
  };
  await page.keyboard.press('Escape');
  await check();
  await page.keyboard.press('Shift+Alt+F');
  await expect.poll(() => editor(page).locator('.view-line').nth(1).textContent()).toMatch(/^\s{4}console/);
  await expect(page.getByTestId('save-state')).toHaveText('Saved in this browser');
  await page.reload();
  await ready(page);
  await check();
});

test('word wrap, suggestions, run limit and type check settings take effect', async ({ page }) => {
  await open(page);
  await newProject(page, 'TypeScript');
  await write(page, `const wide = '${'word '.repeat(60)}';\nconst n: number = 'text';\nconsole.log('ran', n, wide.length);`);
  const lines = () => editor(page).locator('.view-line').count();
  await expect.poll(lines).toBe(3);
  await runCode(page);
  await expect(log(page)).toContainText('ran text');
  await page.getByRole('button', { name: 'Settings' }).click();
  await settings(page).getByRole('switch', { name: 'Wrap long lines' }).check();
  await settings(page).getByRole('switch', { name: 'Stop on type errors' }).check();
  await settings(page).getByRole('switch', { name: 'Code suggestions' }).uncheck();
  await settings(page).getByLabel('Maximum run time').selectOption('5');
  await page.keyboard.press('Escape');
  await expect.poll(lines).toBeGreaterThan(4);
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await expect(status(page)).toHaveAttribute('data-status', 'error');
  await expect(log(page)).not.toContainText('ran text');

  await write(page, 'setInterval(() => {}, 100);\n');
  await page.keyboard.type('Math.');
  await page.waitForTimeout(700);
  await expect(page.locator('.suggest-widget.visible')).toHaveCount(0);
  await page.keyboard.type('PI;');
  await page.keyboard.press('ControlOrMeta+Enter');
  await expect(log(page)).toContainText('Stopped at the 5 s limit', { timeout: 9000 });
});

test('HTML brackets use the colors of the theme', async ({ page }) => {
  await open(page, { theme: 'high-contrast' });
  await newProject(page, 'Web page');
  const bracket = editor(page).locator('.view-line span span', { hasText: /^<$/ }).first();
  await expect(bracket).toHaveCSS('color', 'rgb(230, 230, 230)');
});

test('restores defaults without reloading the page or touching projects', async ({ page }) => {
  await open(page, { theme: 'nord', fontSize: 22 });
  await newProject(page, 'Web page');
  await runCode(page, 'live');
  await preview(page).getByRole('button', { name: 'Click me' }).click();
  const width = async () => Math.round((await editor(page).boundingBox())?.width ?? 0);
  const before = await width();
  const box = (await page.getByTestId('run-rail').boundingBox())!;
  await page.mouse.move(box.x + 1, 300);
  await page.mouse.down();
  await page.mouse.move(box.x - 120, 300, { steps: 5 });
  await page.mouse.up();
  await expect.poll(width).toBeLessThan(before - 80);
  await page.keyboard.press('ControlOrMeta+,');
  await settings(page).getByRole('button', { name: 'Restore defaults' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Restore defaults' }).click();
  await expect(settings(page).getByRole('radio', { name: 'CodeLab Dark' })).toBeChecked();
  await expect(settings(page).getByLabel('Font size')).toHaveValue('14');
  await page.keyboard.press('Escape');
  await expect.poll(async () => Math.abs((await width()) - before)).toBeLessThan(4);
  await expect(preview(page).locator('#count')).toHaveText('1');
  await expect(projectButton(page)).toContainText('Web playground');
});

test('the palette and settings work on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await page.getByRole('button', { name: 'Search commands' }).click();
  await expect(palette(page).getByRole('option', { name: /Toggle sidebar|Focus mode|Maximize/ })).toHaveCount(0);
  await palette(page).getByRole('option', { name: 'Open settings' }).click();
  await settings(page).getByText('CodeLab Light').click();
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(246, 247, 247)');
  await expect(settings(page).getByLabel('Results panel')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test('closing a window returns focus to where it was', async ({ page }) => {
  await open(page);
  await editor(page).locator('.monaco-editor').first().click();
  await page.keyboard.press('ControlOrMeta+,');
  await expect(settings(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type('// back');
  await expect(editor(page)).toContainText('// back');
  await projectButton(page).click();
  await page.getByRole('menuitem', { name: 'All projects…' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(projectButton(page)).toBeFocused();
});
