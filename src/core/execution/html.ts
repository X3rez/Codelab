/** Makes code safe to place inside an inline script element without changing what it does. */
export const escapeInlineScript = (code: string): string => code.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');

export const escapeInlineStyle = (css: string): string => css.replace(/<\/(style)/gi, '<\\/$1');

/** Fills the constants a sandbox runtime declares. */
export function fillRuntime(code: string, constants: Record<string, string | number>): string {
  let output = code;
  for (const [name, value] of Object.entries(constants)) output = output.replaceAll(name, () => JSON.stringify(value));
  return output;
}

/** Network access is off unless the project allows it. */
export function contentSecurityPolicy(kind: 'script' | 'page', allowNetwork: boolean): string {
  const remote = allowNetwork ? ' https: http:' : '';
  const sockets = allowNetwork ? ' wss: ws:' : '';
  const directives =
    kind === 'script'
      ? [`default-src 'none'`, `script-src 'unsafe-inline' 'unsafe-eval' blob:${remote}`, `worker-src blob:`, `connect-src data: blob:${remote}${sockets}`]
      : [
          `default-src 'none'`,
          `script-src 'unsafe-inline' 'unsafe-eval' data: blob:${remote}`,
          `style-src 'unsafe-inline' data: blob:${remote}`,
          `img-src data: blob:${remote}`,
          `font-src data: blob:${remote}`,
          `media-src data: blob:${remote}`,
          `connect-src data: blob:${remote}${sockets}`,
          `worker-src data: blob:`,
          `form-action 'none'`,
        ];
  return directives.join('; ');
}
