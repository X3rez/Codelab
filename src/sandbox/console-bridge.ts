import { createSerializer } from '../core/console/serialize';
import { MAX_MESSAGES_PER_RUN, type ConsoleLevel, type ConsoleMessage, type SandboxMessage } from '../core/console/protocol';

const FLUSH_MS = 16;
const FLUSH_COUNT = 200;
/** Messages sent one by one before batching starts, so none is lost if the code then blocks. */
const UNBATCHED = 500;

export interface Bridge {
  send(message: SandboxMessage): void;
  flush(): void;
  report(error: unknown, uncaught: 'error' | 'rejection'): void;
  notice(level: ConsoleLevel, message: string): void;
  elapsed(): number;
}

/** Replaces the sandbox's console and reports uncaught errors. Keeps its own copy of every global it needs. */
export function installConsole(scope: typeof globalThis, port: MessagePort): Bridge {
  const { performance, setTimeout, Error } = scope;
  const post = port.postMessage.bind(port);
  const now = performance.now.bind(performance);
  const { serialize, table } = createSerializer();
  const start = now();
  const elapsed = () => now() - start;

  let queue: SandboxMessage[] = [];
  let scheduled = false;
  let lastFlush = 0;
  let count = 0;
  let depth = 0;

  function flush() {
    scheduled = false;
    if (!queue.length) return;
    const batch = queue;
    queue = [];
    lastFlush = now();
    post(batch);
  }

  function send(message: SandboxMessage) {
    queue.push(message);
    // Timers never fire during a blocking loop, so volume and elapsed time also trigger a flush.
    if (count <= UNBATCHED || queue.length >= FLUSH_COUNT || now() - lastFlush > 100) flush();
    else if (!scheduled) {
      scheduled = true;
      setTimeout.call(scope, flush, FLUSH_MS);
    }
  }

  /** First stack frame that belongs to user code, such as "codelab:///main.js:3:9". */
  function origin(): string | undefined {
    return /codelab:\/\/\/[^\s)]+?:\d+:\d+/.exec(new Error().stack ?? '')?.[0];
  }

  function emit(message: Omit<ConsoleMessage, 't' | 'at' | 'depth'>) {
    if (count > MAX_MESSAGES_PER_RUN) return;
    if (count++ === MAX_MESSAGES_PER_RUN) {
      send({ t: 'console', level: 'warn', at: elapsed(), depth: 0, args: [serialize(`Output limit reached: only the first ${MAX_MESSAGES_PER_RUN} messages of this run are shown.`)] });
      return;
    }
    send({ t: 'console', at: elapsed(), depth, ...message });
  }

  /** Applies %s, %d, %i, %f, %o, %O and %c the way browsers do. Styles from %c are ignored. */
  function format(args: unknown[]): unknown[] {
    const [first, ...rest] = args;
    if (typeof first !== 'string' || !rest.length || !/%[sdifoOc%]/.test(first)) return args;
    const objects: unknown[] = [];
    const text = first.replace(/%([sdifoOc%])/g, (match, type: string) => {
      if (type === '%') return '%';
      if (!rest.length) return match;
      const value = rest.shift();
      if (type === 'c') return '';
      if (type === 's') return typeof value === 'object' && value !== null ? '[object]' : String(value);
      if (type === 'd' || type === 'i') return String(typeof value === 'symbol' ? NaN : Number.parseInt(String(value), 10));
      if (type === 'f') return String(typeof value === 'symbol' ? NaN : Number.parseFloat(String(value)));
      objects.push(value);
      return '';
    });
    return [text, ...objects, ...rest];
  }

  const print =
    (level: ConsoleLevel) =>
    (...args: unknown[]) =>
      emit({ level, args: format(args).slice(0, 100).map(serialize), origin: origin() });

  const timers = new Map<string, number>();
  const counters = new Map<string, number>();
  const line = (level: ConsoleLevel, message: string) => emit({ level, args: [serialize(message)], origin: origin() });
  const duration = (label: string) => `${label}: ${(now() - (timers.get(label) ?? 0)).toFixed(3)} ms`;
  const group = (...args: unknown[]) => {
    emit({ level: 'log', args: format(args.length ? args : ['console.group']).slice(0, 100).map(serialize), group: true, origin: origin() });
    depth = Math.min(depth + 1, 20);
  };

  Object.assign(scope.console, {
    log: print('log'),
    info: print('info'),
    warn: print('warn'),
    error: print('error'),
    debug: print('debug'),
    dir: (value: unknown) => print('log')(value),
    dirxml: print('log'),
    trace: (...args: unknown[]) => print('log')('Trace:', ...args),
    table(data: unknown, columns?: string[]) {
      const result = table(data, Array.isArray(columns) ? columns : undefined);
      if (result) emit({ level: 'log', args: [], table: result, origin: origin() });
      else print('log')(data);
    },
    clear() {
      queue = [];
      depth = 0;
      send({ t: 'clear' });
    },
    assert(condition?: unknown, ...args: unknown[]) {
      if (condition) return;
      const [first, ...rest] = args;
      print('error')(...(typeof first === 'string' ? [`Assertion failed: ${first}`, ...rest] : ['Assertion failed', ...args]));
    },
    time(label: unknown = 'default') {
      const key = String(label);
      if (timers.has(key)) line('warn', `Timer "${key}" already exists.`);
      else timers.set(key, now());
    },
    timeLog(label: unknown = 'default', ...args: unknown[]) {
      const key = String(label);
      if (timers.has(key)) print('log')(duration(key), ...args);
      else line('warn', `Timer "${key}" does not exist.`);
    },
    timeEnd(label: unknown = 'default') {
      const key = String(label);
      if (!timers.has(key)) return line('warn', `Timer "${key}" does not exist.`);
      line('log', duration(key));
      timers.delete(key);
    },
    count(label: unknown = 'default') {
      const key = String(label);
      counters.set(key, (counters.get(key) ?? 0) + 1);
      line('log', `${key}: ${counters.get(key)}`);
    },
    countReset: (label: unknown = 'default') => void counters.delete(String(label)),
    group,
    groupCollapsed: group,
    groupEnd: () => void (depth = Math.max(0, depth - 1)),
  });

  const report: Bridge['report'] = (error, uncaught) => emit({ level: 'error', args: [serialize(error)], uncaught });
  scope.addEventListener('error', (event) => {
    if (!(event instanceof ErrorEvent)) return;
    report(event.error ?? new Error(event.message), 'error');
    event.preventDefault();
  });
  scope.addEventListener('unhandledrejection', (event) => {
    report((event as PromiseRejectionEvent).reason, 'rejection');
    event.preventDefault();
  });

  return { send, flush, report, notice: (level, message) => emit({ level, args: [serialize(message)] }), elapsed };
}

/** Answers liveness checks. A blocked sandbox cannot answer, which is how the app notices. */
export function answerPings(port: MessagePort, bridge: Bridge, onOther?: (data: unknown) => void): void {
  port.onmessage = ({ data }: MessageEvent<{ t?: string; n?: number }>) => {
    if (data?.t === 'ping' && typeof data.n === 'number') {
      bridge.send({ t: 'pong', n: data.n });
      bridge.flush();
    } else onOther?.(data);
  };
}
