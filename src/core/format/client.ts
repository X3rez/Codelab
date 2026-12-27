import type { FormatRequest, FormatResponse } from './worker';

let worker: Worker | null = null;
let nextId = 0;
const pending = new Map<number, { resolve: (code: string) => void; reject: (error: Error) => void }>();

function start(): Worker {
  const created = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'codelab-format' });
  created.onmessage = ({ data }: MessageEvent<FormatResponse>) => {
    const request = pending.get(data.id);
    pending.delete(data.id);
    if ('code' in data) request?.resolve(data.code);
    else request?.reject(new Error(data.error));
  };
  created.onerror = (event) => {
    event.preventDefault();
    for (const { reject } of pending.values()) reject(new Error('The formatter could not be loaded.'));
    pending.clear();
    created.terminate();
    worker = null;
  };
  return created;
}

/** Formats code with Prettier in a worker. Rejects with a short message when the code has syntax errors. */
export function formatCode(code: string, parser: string, tabWidth: number): Promise<string> {
  const target = (worker ??= start());
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    target.postMessage({ id, code, parser, tabWidth } satisfies FormatRequest);
  });
}
