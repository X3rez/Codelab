import { HELLO, parseSandboxBatch, type SandboxMessage } from '../console/protocol';

const PING_MS = 250;
const HELLO_TIMEOUT_MS = 10_000;

export interface SandboxOptions {
  container: HTMLElement;
  runId: string;
  html: string;
  sandbox: string;
  title: string;
  hidden?: boolean;
  blockMs: number;
  onReady(port: MessagePort): void;
  onMessage(message: SandboxMessage): void;
  onFailure(reason: 'blocked' | 'crashed'): void;
}

/**
 * Creates a sandboxed iframe and the only channel to it. The iframe's first script sends a
 * MessagePort together with the run id; anything from another window, origin or run is ignored.
 */
export function openSandbox(options: SandboxOptions): { close(): void } {
  const { container, runId, blockMs } = options;
  const document = container.ownerDocument;
  const view = document.defaultView ?? window;
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', options.sandbox);
  frame.setAttribute('referrerpolicy', 'no-referrer');
  frame.title = options.title;
  if (options.hidden) {
    frame.hidden = true;
    frame.setAttribute('aria-hidden', 'true');
  }
  frame.srcdoc = options.html;

  let port: MessagePort | null = null;
  let closed = false;
  let loads = 0;
  let sequence = 0;
  let waitingSince: number | null = null;

  const fail = (reason: 'blocked' | 'crashed') => {
    if (closed) return;
    close();
    options.onFailure(reason);
  };

  const onHello = (event: MessageEvent<unknown>) => {
    if (port || event.source !== frame.contentWindow || event.origin !== 'null') return;
    const data = event.data as { type?: unknown; runId?: unknown } | null;
    const [received] = event.ports;
    if (data?.type !== HELLO || data.runId !== runId || !received) return;
    port = received;
    view.removeEventListener('message', onHello);
    clearTimeout(helloTimer);
    port.onmessage = ({ data: batch }: MessageEvent<unknown>) => {
      for (const message of parseSandboxBatch(batch)) {
        if (closed) return;
        if (message.t === 'pong') {
          if (message.n === sequence) waitingSince = null;
        } else options.onMessage(message);
      }
    };
    options.onReady(port);
  };

  const heartbeat = setInterval(() => {
    if (!port) return;
    if (waitingSince !== null) {
      if (performance.now() - waitingSince > blockMs) fail('blocked');
      return;
    }
    waitingSince = performance.now();
    port.postMessage({ t: 'ping', n: ++sequence });
  }, PING_MS);
  const helloTimer = setTimeout(() => fail('crashed'), HELLO_TIMEOUT_MS);
  // A second load means the page replaced itself, which leaves CodeLab without a channel to it.
  const onLoad = () => {
    if (++loads > 1) fail('crashed');
  };

  function close() {
    if (closed) return;
    closed = true;
    clearInterval(heartbeat);
    clearTimeout(helloTimer);
    view.removeEventListener('message', onHello);
    frame.removeEventListener('load', onLoad);
    port?.close();
    frame.remove();
  }

  view.addEventListener('message', onHello);
  frame.addEventListener('load', onLoad);
  container.append(frame);
  return { close };
}
