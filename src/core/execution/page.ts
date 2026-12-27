import type { BuildRequest, BuildResult, Diagnostic, PageScript, SourceFile } from '../toolchain/types';
import { isRemote, resolveLocal } from '../toolchain/resolve';
import { contentSecurityPolicy, escapeInlineScript, escapeInlineStyle, fillRuntime } from './html';

const moduleUrl = (path: string) => `codelab:/${encodeURI(path)}`;
const sourceUrl = (path: string) => `\n//# sourceURL=codelab:///${encodeURI(path)}`;
const JAVASCRIPT_TYPES = new Set(['', 'text/javascript', 'application/javascript']);

export interface PageDraft {
  request: BuildRequest;
  diagnostics: Diagnostic[];
  /** Produces the final document once the scripts are built. */
  render(result: BuildResult, options: { runtime: string; runId: string; allowNetwork: boolean; loopLimitMs: number }): string;
}

/**
 * Combines a project's HTML, CSS and scripts into one document. The HTML is parsed with DOMParser,
 * which never runs scripts, so nothing here executes user code.
 */
export function draftPage(files: SourceFile[], entry: string): PageDraft {
  const contents = new Map(files.map((file) => [file.path, file.content.replace(/\r\n?/g, '\n')]));
  const has = (path: string) => contents.has(path);
  const source = contents.get(entry) ?? '';
  const page = new DOMParser().parseFromString(source, 'text/html');
  const diagnostics: Diagnostic[] = [];
  const warn = (message: string, path = entry) => diagnostics.push({ kind: 'link', severity: 'warning', message, path });

  for (const link of page.querySelectorAll<HTMLLinkElement>('link[rel~="stylesheet"][href]')) {
    const href = link.getAttribute('href') ?? '';
    if (isRemote(href)) continue;
    const path = resolveLocal(entry, href, has);
    if (!path?.endsWith('.css')) {
      warn(`Cannot find the stylesheet "${href}".`);
      continue;
    }
    const style = page.createElement('style');
    if (link.media) style.media = link.media;
    style.dataset.file = path;
    style.textContent = escapeInlineStyle(inlineImports(path, [path]));
    link.replaceWith(style);
  }

  function inlineImports(path: string, trail: string[]): string {
    return (contents.get(path) ?? '').replace(/@import\s+(?:url\(\s*)?["']?([^"')\s;]+)["']?\s*\)?([^;]*);/g, (rule, href: string, media: string) => {
      if (isRemote(href)) return rule;
      const target = resolveLocal(path, href, has);
      if (!target || trail.includes(target)) {
        warn(target ? `"${target}" imports itself.` : `Cannot find the stylesheet "${href}".`, path);
        return '';
      }
      const css = inlineImports(target, [...trail, target]);
      return media.trim() ? `@media ${media.trim()} {${css}}` : css;
    });
  }

  const scripts: PageScript[] = [];
  const elements = new Map<string, HTMLScriptElement>();
  let userImports: Record<string, string> = {};
  let cursor = 0;
  for (const element of page.querySelectorAll('script')) {
    const kind = element.type.toLowerCase();
    const src = element.getAttribute('src');
    if (kind === 'importmap') {
      try {
        userImports = (JSON.parse(element.textContent) as { imports?: Record<string, string> }).imports ?? {};
      } catch {
        warn('The import map is not valid JSON.');
      }
      element.remove();
      continue;
    }
    if (kind !== 'module' && !JAVASCRIPT_TYPES.has(kind)) continue;
    const type = kind === 'module' ? 'module' : 'classic';
    const key = String(scripts.length);
    if (src !== null) {
      if (isRemote(src)) continue;
      const path = resolveLocal(entry, src, has);
      if (!path) {
        warn(`Cannot find the script "${src}".`);
        element.remove();
        continue;
      }
      scripts.push({ key, path, type });
    } else {
      const code = element.textContent;
      const start = source.indexOf(code, cursor);
      if (start >= 0) cursor = start + code.length;
      const lineOffset = start >= 0 ? source.slice(0, start).split('\n').length - 1 : 0;
      scripts.push({ key, path: entry, type, inline: { code, lineOffset } });
    }
    elements.set(key, element);
  }

  return {
    request: { mode: 'web', files, scripts },
    diagnostics,
    render(result, { runtime, runId, allowNetwork, loopLimitMs }) {
      const imports: Record<string, string> = { ...userImports };
      for (const module of result.modules) {
        imports[moduleUrl(module.path)] = `data:text/javascript;charset=utf-8,${encodeURIComponent(withSpecifiers(module) + sourceUrl(module.path))}`;
      }
      for (const script of scripts) {
        const element = elements.get(script.key);
        if (!element) continue;
        const built = result.scripts[script.key];
        const deferred = element.hasAttribute('src') && (element.defer || element.async) && script.type === 'classic';
        for (const name of ['src', 'defer', 'async', 'integrity', 'crossorigin']) element.removeAttribute(name);
        if (script.type === 'module' && !script.inline) {
          element.textContent = `import ${JSON.stringify(moduleUrl(script.path))};`;
        } else if (built) {
          const padding = '\n'.repeat(script.inline?.lineOffset ?? 0);
          element.textContent = escapeInlineScript(padding + withSpecifiers(built) + sourceUrl(script.path));
        } else {
          element.remove();
        }
        // Inline scripts ignore "defer", so deferred files move to where they would have run.
        if (deferred && built) page.body.append(element);
      }

      const policy = page.createElement('meta');
      policy.httpEquiv = 'Content-Security-Policy';
      policy.content = contentSecurityPolicy('page', allowNetwork);
      const boot = page.createElement('script');
      boot.textContent = escapeInlineScript(fillRuntime(runtime, { __RUN_ID__: runId, __LOOP_LIMIT__: loopLimitMs }));
      const map = page.createElement('script');
      map.type = 'importmap';
      map.textContent = escapeInlineScript(JSON.stringify({ imports }));
      page.head.prepend(policy, boot, map);
      return `${page.doctype ? '<!DOCTYPE html>\n' : ''}${page.documentElement.outerHTML}`;
    },
  };
}

function withSpecifiers({ code, imports }: { code: string; imports: { start: number; end: number; target: string }[] }): string {
  let output = '';
  let cursor = 0;
  for (const { start, end, target } of imports) {
    output += code.slice(cursor, start) + JSON.stringify(moduleUrl(target));
    cursor = end;
  }
  return output + code.slice(cursor);
}
