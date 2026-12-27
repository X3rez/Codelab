import { expect, test } from '@playwright/test';
import { editor, file, log, newProject, open, preview, ready, runCode, status, write } from './app';

test('keeps projects, tabs and text after reloading', async ({ page }) => {
  await open(page);
  await write(page, 'console.log("kept");');
  await expect(page.getByTestId('save-state')).toHaveText('Unsaved changes');
  await expect(page.getByTestId('save-state')).toHaveText('Saved in this browser');
  await newProject(page, 'Web page');
  await page.getByRole('tab', { name: 'styles.css' }).click();
  await page.reload();
  await ready(page);
  await expect(page.getByRole('tab', { name: 'styles.css' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('button', { name: /^Projects:/ }).click();
  await page.getByRole('menuitem', { name: /JavaScript playground/ }).click();
  await expect(editor(page)).toContainText('console.log("kept");');
});

test('without auto save, marks changes until saved by hand', async ({ page }) => {
  await open(page, { autoSave: false });
  await write(page, 'console.log("manual");');
  await expect(file(page, 'main.js').getByRole('img', { name: 'Unsaved changes' })).toBeVisible();
  await page.waitForTimeout(1200);
  await expect(page.getByTestId('save-state')).toHaveText('Unsaved changes');
  await page.keyboard.press('ControlOrMeta+S');
  await expect(page.getByTestId('save-state')).toHaveText('Saved in this browser');
  await expect(file(page, 'main.js').getByRole('img')).toHaveCount(0);
  await page.reload();
  await ready(page);
  await expect(editor(page)).toContainText('manual');
});

test('a second tab opens the same project read-only', async ({ page, context }) => {
  await open(page);
  const second = await context.newPage();
  await open(second);
  await expect(second.getByText('open in another tab')).toBeVisible();
  await editor(second).locator('.monaco-editor').first().click();
  await second.keyboard.type('xyz');
  await expect(editor(second)).not.toContainText('xyz');
});

test('renames the project', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: /^Projects:/ }).click();
  await page.getByRole('menuitem', { name: 'Rename project' }).click();
  await page.getByLabel('Rename project').fill('Kata 1');
  await page.keyboard.press('Enter');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Projects: Kata 1' })).toBeVisible();
});

test('renders a web page, reflects edits and captures its console', async ({ page }) => {
  await open(page);
  await newProject(page, 'Web page');
  await runCode(page, 'live');
  await preview(page).getByRole('button', { name: 'Click me' }).click();
  await expect(preview(page).locator('#count')).toHaveText('1');
  await expect(log(page)).toContainText('Clicked 1');
  await page.getByRole('tab', { name: 'styles.css' }).click();
  await write(page, 'h1 { color: rgb(200, 0, 0); }');
  await runCode(page, 'live');
  await expect(preview(page).locator('h1')).toHaveCSS('color', 'rgb(200, 0, 0)');
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(page.locator('[data-testid="preview-frame"] iframe')).toHaveCount(0);
});

test('auto run refreshes the page after typing stops', async ({ page }) => {
  await open(page, { autoRun: true });
  await newProject(page, 'Web page');
  await write(page, '<h1>Automatic</h1>');
  await expect(preview(page).locator('h1')).toHaveText('Automatic');
});

test('changes viewport without reloading the page', async ({ page }) => {
  await open(page);
  await newProject(page, 'Web page');
  await runCode(page, 'live');
  await preview(page).getByRole('button', { name: 'Click me' }).click();
  const viewport = async (name: string) => {
    await page.getByRole('button', { name: 'Viewport' }).click();
    await page.getByRole('menuitem', { name }).click();
  };
  const width = () => preview(page).locator('html').evaluate(() => innerWidth);
  for (const [name, expected] of [['Mobile', 390], ['Tablet', 820], ['Desktop', 1280]] as const) {
    await viewport(name);
    await expect.poll(width).toBe(expected);
  }
  await viewport('Custom size');
  await page.getByLabel('Width').fill('512');
  await page.keyboard.press('Enter');
  await expect.poll(width).toBe(512);
  await page.getByRole('button', { name: 'Maximize preview' }).click();
  await expect(editor(page)).toBeHidden();
  await page.getByRole('button', { name: 'Restore layout' }).click();
  await page.getByRole('button', { name: 'Show results below' }).click();
  await expect(preview(page).locator('#count')).toHaveText('1');
});

test('detaches the preview into a window that stays isolated', async ({ page }) => {
  await open(page);
  await newProject(page, 'Web page');
  const [popup] = await Promise.all([page.waitForEvent('popup'), page.getByRole('button', { name: 'Open in a separate window' }).click()]);
  await popup.frameLocator('iframe').getByRole('button', { name: 'Click me' }).click();
  await expect(log(page)).toContainText('Clicked 1');
  expect(await popup.locator('iframe').getAttribute('sandbox')).toBe('allow-scripts allow-forms');
  await popup.close();
  await expect(preview(page).getByRole('button', { name: 'Click me' })).toBeVisible();
});

test('shows the preview full screen', async ({ page }) => {
  await open(page);
  await newProject(page, 'Web page');
  await page.getByRole('button', { name: 'Full screen' }).click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement?.getAttribute('aria-label'))).toBe('Preview');
});

test('applies themes to the interface and the editor, and remembers them', async ({ page }) => {
  await open(page);
  for (const [name, color] of [['CodeLab Light', 'rgb(246, 247, 247)'], ['High Contrast', 'rgb(0, 0, 0)'], ['Midnight', 'rgb(11, 14, 24)'], ['Nord-inspired', 'rgb(46, 52, 64)']] as const) {
    await page.getByRole('button', { name: 'Theme' }).click();
    await page.getByRole('menuitem', { name }).click();
    await expect(page.locator('body')).toHaveCSS('background-color', color);
    await expect(page.locator('.monaco-editor-background').first()).toHaveCSS('background-color', color);
  }
  await page.reload();
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(46, 52, 64)');
});

test('hides the explorer and maximizes panels', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Toggle file explorer' }).click();
  await expect(page.getByRole('tree')).toHaveCount(0);
  await page.getByRole('button', { name: 'Maximize console' }).click();
  await expect(editor(page)).toBeHidden();
  await page.getByRole('button', { name: 'Restore layout' }).click();
  await page.getByRole('button', { name: 'Maximize editor' }).click();
  await expect(log(page)).toBeHidden();
});

test('works on a phone, one panel at a time', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await newProject(page, 'Web page');
  await runCode(page, 'live').catch(() => {});
  const nav = page.getByRole('navigation', { name: 'Panels' });
  await nav.getByRole('button', { name: 'Preview' }).click();
  await preview(page).getByRole('button', { name: 'Click me' }).click();
  await nav.getByRole('button', { name: 'Console' }).click();
  await expect(log(page)).toContainText('Clicked 1');
  await expect(status(page)).toBeVisible();
  await nav.getByRole('button', { name: 'Files' }).click();
  await file(page, 'styles.css').click();
  await expect(page.getByRole('tab', { name: 'styles.css' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});
