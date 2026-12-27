/** TypeScript's own type declarations, bundled so type checking works offline. */
const modules = import.meta.glob<string>(
  ['/node_modules/typescript/lib/lib.es*.d.ts', '/node_modules/typescript/lib/lib.decorators*.d.ts', '/node_modules/typescript/lib/lib.dom*.d.ts', '/node_modules/typescript/lib/lib.webworker*.d.ts', '!**/*.full.d.ts'],
  { query: '?raw', import: 'default', eager: true },
);

export const libs: Record<string, string> = Object.fromEntries(
  Object.entries(modules).map(([path, text]) => [path.slice(path.lastIndexOf('/') + 1), text]),
);
