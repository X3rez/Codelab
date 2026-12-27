import { expect, type Page } from '@playwright/test';

export const editor = (page: Page) => page.getByRole('region', { name: 'Editor' });
export const log = (page: Page) => page.getByRole('log');
export const status = (page: Page) => page.getByTestId('run-status');
export const preview = (page: Page) => page.frameLocator('[data-testid="preview-frame"] iframe');
export const file = (page: Page, name: string) => page.getByRole('treeitem', { name, exact: true });

export async function open(page: Page, settings?: Record<string, unknown>): Promise<void> {
  if (settings) {
    await page.addInitScript((state) => localStorage.getItem('codelab:settings') ?? localStorage.setItem('codelab:settings', JSON.stringify({ state, version: 1 })), settings);
  }
  await page.goto('/');
  await ready(page);
}

export async function ready(page: Page): Promise<void> {
  await expect(page.locator('.monaco-editor .view-line').first()).toBeVisible({ timeout: 20_000 });
}

export async function newProject(page: Page, mode: 'JavaScript' | 'TypeScript' | 'Web page'): Promise<void> {
  await page.getByRole('button', { name: /^Projects:/ }).click();
  await page.getByRole('menuitem', { name: mode, exact: true }).first().click();
  await expect(page.getByRole('button', { name: /^Projects:/ })).toContainText(mode.split(' ')[0]!);
  await ready(page);
}

/** Replaces the open file's text. Pastes it, so auto-closing brackets do not change it. */
export async function write(page: Page, code: string): Promise<void> {
  await editor(page).locator('.monaco-editor').first().click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.evaluate((text) => navigator.clipboard.writeText(text), code);
  await page.keyboard.press('ControlOrMeta+V');
}

export async function runCode(page: Page, expected = 'success'): Promise<void> {
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await expect(status(page)).toHaveAttribute('data-status', expected);
}

export async function menu(page: Page, name: string, item: string): Promise<void> {
  await file(page, name).click({ button: 'right' });
  await page.getByRole('menuitem', { name: item }).click();
}
