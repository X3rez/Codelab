/// <reference lib="webworker" />
import { answerPings, installConsole } from './console-bridge';
import type { LinkedModule } from '../core/toolchain/types';

/**
 * Runs inside a Worker created by a sandboxed iframe, so it has an opaque origin: no access to
 * CodeLab's storage, page or cookies. Receives linked modules and imports the entry.
 */
const IDLE_MS = 30;

addEventListener(
  'message',
  (event: MessageEvent) => {
    event.stopImmediatePropagation();
    const [port] = event.ports;
    if (!port) return;
    const bridge = installConsole(globalThis, port);
    const activity = trackActivity();
    answerPings(port, bridge, (data) => void run(data as { modules: LinkedModule[]; entry: string }));

    async function run({ modules, entry }: { modules: LinkedModule[]; entry: string }) {
      const urls = new Map<string, string>();
      for (const { path, code, imports } of modules) {
        let output = '';
        let cursor = 0;
        for (const { start, end, target } of imports) {
          output += code.slice(cursor, start) + JSON.stringify(urls.get(target));
          cursor = end;
        }
        output += `${code.slice(cursor)}\n//# sourceURL=codelab:///${encodeURI(path)}`;
        urls.set(path, URL.createObjectURL(new Blob([output], { type: 'text/javascript' })));
      }
      let failed = false;
      addEventListener('error', () => (failed = true));
      addEventListener('unhandledrejection', () => (failed = true));
      try {
        await import(/* @vite-ignore */ urls.get(entry) ?? '');
      } catch (error) {
        failed = true;
        bridge.report(error, 'error');
      }
      const ms = await activity.settled(() => bridge.elapsed());
      bridge.send({ t: 'done', ms, failed });
      bridge.flush();
    }
  },
  { once: true },
);

/** Counts pending timers and requests, so a run ends when nothing is left to wait for. */
function trackActivity() {
  const native = {
    setTimeout: setTimeout.bind(globalThis),
    clearTimeout: clearTimeout.bind(globalThis),
    setInterval: setInterval.bind(globalThis),
    clearInterval: clearInterval.bind(globalThis),
    fetch: fetch.bind(globalThis),
  };
  const timers = new Set<number>();
  let requests = 0;

  const wrap = (handler: unknown, id: () => number, once: boolean, args: unknown[]) => () => {
    if (once) timers.delete(id());
    // String handlers are evaluated in the worker's global scope, like the native timers do.
    if (typeof handler === 'function') handler.apply(globalThis, args);
    else (0, eval)(String(handler));
  };
  Object.assign(globalThis, {
    setTimeout(handler: unknown, delay?: number, ...args: unknown[]) {
      const id = native.setTimeout(wrap(handler, () => id, true, args), delay) as unknown as number;
      timers.add(id);
      return id;
    },
    setInterval(handler: unknown, delay?: number, ...args: unknown[]) {
      const id = native.setInterval(wrap(handler, () => id, false, args), delay) as unknown as number;
      timers.add(id);
      return id;
    },
    clearTimeout(id: number) {
      timers.delete(id);
      native.clearTimeout(id);
    },
    clearInterval(id: number) {
      timers.delete(id);
      native.clearInterval(id);
    },
    fetch: (...args: Parameters<typeof fetch>) => tracked(native.fetch(...args)),
  });
  for (const method of ['json', 'text', 'arrayBuffer', 'blob', 'formData'] as const) {
    const original = Response.prototype[method] as (this: Response) => Promise<unknown>;
    Object.defineProperty(Response.prototype, method, {
      configurable: true,
      writable: true,
      value(this: Response) {
        return tracked(original.call(this));
      },
    });
  }

  function tracked<T>(promise: Promise<T>): Promise<T> {
    requests++;
    const release = () => void requests--;
    promise.then(release, release);
    return promise;
  }

  return {
    /** Resolves with the time of the last activity once timers and requests have drained. */
    settled(elapsed: () => number): Promise<number> {
      return new Promise((resolve) => {
        let quietSince = elapsed();
        let quiet = false;
        const check = () => {
          const busy = timers.size > 0 || requests > 0;
          if (busy) quiet = false;
          else if (!quiet) {
            quiet = true;
            quietSince = elapsed();
          } else if (elapsed() - quietSince >= IDLE_MS) return resolve(quietSince);
          native.setTimeout(check, busy ? 10 : IDLE_MS);
        };
        check();
      });
    },
  };
}
