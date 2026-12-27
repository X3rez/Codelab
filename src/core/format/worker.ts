import type { Plugin } from 'prettier';
import { format } from 'prettier/standalone';

export type FormatRequest = { id: number; code: string; parser: string; tabWidth: number };
export type FormatResponse = { id: number; code: string } | { id: number; error: string };

const load = async (...modules: Promise<unknown>[]) => (await Promise.all(modules)).map((m) => ((m as { default?: Plugin }).default ?? m) as Plugin);

/** Each parser loads only its own plugins. HTML also formats the CSS and scripts inside it. */
const plugins: Record<string, () => Promise<Plugin[]>> = {
  babel: () => load(import('prettier/plugins/babel'), import('prettier/plugins/estree')),
  json: () => load(import('prettier/plugins/babel'), import('prettier/plugins/estree')),
  typescript: () => load(import('prettier/plugins/typescript'), import('prettier/plugins/estree')),
  css: () => load(import('prettier/plugins/postcss')),
  html: () => load(import('prettier/plugins/html'), import('prettier/plugins/postcss'), import('prettier/plugins/babel'), import('prettier/plugins/estree')),
  markdown: () => load(import('prettier/plugins/markdown')),
};

self.addEventListener('message', async ({ data }: MessageEvent<FormatRequest>) => {
  const { id, code, parser, tabWidth } = data;
  let response: FormatResponse;
  try {
    response = { id, code: await format(code, { parser, plugins: await (plugins[parser]?.() ?? []), tabWidth, singleQuote: true }) };
  } catch (error) {
    response = { id, error: (error instanceof Error ? error.message : String(error)).split('\n')[0] ?? 'Unknown error' };
  }
  self.postMessage(response);
});
