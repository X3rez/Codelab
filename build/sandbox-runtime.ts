import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';
import type { Plugin } from 'vite';

const PREFIX = 'virtual:sandbox/';

/**
 * Bundles `src/sandbox/<name>-runtime.ts` into one self-contained script and exposes it as a
 * string, because sandboxes receive their code as text instead of loading files from the app.
 */
export function sandboxRuntime(): Plugin {
  return {
    name: 'codelab:sandbox-runtime',
    resolveId: (id) => (id.startsWith(PREFIX) ? `\0${id}` : undefined),
    async load(id) {
      if (!id.startsWith(`\0${PREFIX}`)) return;
      const name = id.slice(PREFIX.length + 1);
      const input = fileURLToPath(new URL(`../src/sandbox/${name}-runtime.ts`, import.meta.url));
      const bundle = await rolldown({ input, platform: 'browser', logLevel: 'warn' });
      const { output } = await bundle.generate({ format: 'iife', minify: true, sourcemap: false });
      for (const file of await bundle.watchFiles) this.addWatchFile(file);
      await bundle.close();
      return `export default ${JSON.stringify(output[0].code)};`;
    },
  };
}
