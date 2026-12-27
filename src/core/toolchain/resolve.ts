/** Resolves a relative import against the project's files. Returns null when nothing matches. */
export function resolveLocal(from: string, specifier: string, has: (path: string) => boolean): string | null {
  const base = specifier.startsWith('/') ? [] : from.split('/').slice(0, -1);
  for (const part of specifier.split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..') {
      if (!base.length) return null;
      base.pop();
    } else {
      base.push(part);
    }
  }
  const path = base.join('/');
  const candidates = [path];
  // TypeScript convention: "./utils.js" may refer to utils.ts. The reverse also works, so a page
  // that loads script.js keeps working when the file becomes script.ts.
  if (path.endsWith('.js')) candidates.push(`${path.slice(0, -3)}.ts`);
  if (path.endsWith('.ts')) candidates.push(`${path.slice(0, -3)}.js`);
  for (const extension of ['ts', 'js', 'json']) candidates.push(`${path}.${extension}`);
  for (const extension of ['ts', 'js']) candidates.push(path ? `${path}/index.${extension}` : `index.${extension}`);
  return candidates.find((candidate) => candidate && has(candidate)) ?? null;
}

export const isRelative = (specifier: string): boolean => /^\.{0,2}\//.test(specifier) || specifier === '.' || specifier === '..';
export const isRemote = (specifier: string): boolean => /^(https?:|data:|blob:)/.test(specifier);
