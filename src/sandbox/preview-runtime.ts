import { HELLO } from '../core/console/protocol';
import { LOOP_GUARD } from '../core/toolchain/javascript-names';
import { answerPings, installConsole } from './console-bridge';

/** First script of every previewed page. Runs before any user code. */
declare const __RUN_ID__: string;
declare const __LOOP_LIMIT__: number;

const channel = new MessageChannel();
const bridge = installConsole(globalThis, channel.port1);
answerPings(channel.port1, bridge);
parent.postMessage({ type: HELLO, runId: __RUN_ID__ }, '*', [channel.port2]);

installLoopGuard(__LOOP_LIMIT__);
installDialogs();
for (const name of ['localStorage', 'sessionStorage']) {
  Object.defineProperty(window, name, { value: createMemoryStorage(), configurable: true });
}

addEventListener('load', () => {
  bridge.send({ t: 'loaded', ms: bridge.elapsed() });
  bridge.flush();
});

document.addEventListener('securitypolicyviolation', (event) => {
  const target = event.blockedURI;
  if (event.effectiveDirective === 'form-action') {
    bridge.notice('info', 'The form was submitted. CodeLab does not send form data, so handle the "submit" event to use it.');
  } else if (/^(https?|wss?):|^https?$/.test(target)) {
    bridge.notice('warn', `Blocked a request to ${target}. Turn on "Allow network" for this project to permit it.`);
  } else {
    bridge.notice('warn', `Blocked by the preview's security policy (${event.effectiveDirective}): ${target}`);
  }
});

// Links would replace the preview with another document, so only in-page anchors are followed.
addEventListener('click', (event) => {
  const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
  const href = link?.getAttribute('href');
  if (!href || event.defaultPrevented) return;
  if (href.startsWith('#')) {
    event.preventDefault();
    const target = href.length > 1 ? document.getElementById(decodeURIComponent(href.slice(1))) : document.documentElement;
    target?.scrollIntoView();
  } else if (!href.startsWith('javascript:')) {
    event.preventDefault();
    bridge.notice('info', `Link to ${href} was not followed: the preview shows a single page.`);
  }
});

/**
 * Stops loops that block the page for too long. The clock starts at the first iteration and resets
 * when the browser gets a turn, which a blocked page never gives it.
 */
function installLoopGuard(limit: number) {
  const tick = new MessageChannel();
  const now = performance.now.bind(performance);
  let started = 0;
  let calls = 0;
  tick.port1.onmessage = () => (started = 0);
  const guard = () => {
    if (!started) {
      started = now();
      tick.port2.postMessage(0);
    } else if ((++calls & 63) === 0 && now() - started > limit) {
      throw new Error(`Loop stopped: it blocked the page for more than ${limit / 1000} s.`);
    }
  };
  Object.defineProperty(window, LOOP_GUARD, { value: guard });
}

/** Browsers disable these dialogs in isolated frames, so their text goes to the console instead. */
function installDialogs() {
  const show = (name: string, result: string) => (message?: unknown) =>
    bridge.notice('info', `${name}(${message === undefined ? '' : JSON.stringify(String(message))})${result}`);
  const alertBox = show('alert', '');
  const confirmBox = show('confirm', ' → false. Dialogs are not available in the preview.');
  const promptBox = show('prompt', ' → null. Dialogs are not available in the preview.');
  Object.assign(window, {
    alert: alertBox,
    confirm: (message?: unknown) => (confirmBox(message), false),
    prompt: (message?: unknown) => (promptBox(message), null),
  });
}

function createMemoryStorage(): Storage {
  const data = new Map<string, string>();
  const methods = {
    getItem: (key: string) => data.get(String(key)) ?? null,
    setItem: (key: string, value: string) => void data.set(String(key), String(value)),
    removeItem: (key: string) => void data.delete(String(key)),
    clear: () => data.clear(),
    key: (index: number) => [...data.keys()][index] ?? null,
  };
  return new Proxy(methods as unknown as Storage, {
    get: (target, key) => (key === 'length' ? data.size : key in target ? Reflect.get(target, key) : typeof key === 'string' ? data.get(key) : undefined),
    set: (_target, key, value) => (data.set(String(key), String(value)), true),
    has: (target, key) => key in target || data.has(String(key)),
    deleteProperty: (_target, key) => (data.delete(String(key)), true),
    ownKeys: () => [...data.keys()],
    getOwnPropertyDescriptor: (_target, key) =>
      typeof key === 'string' && data.has(key) ? { value: data.get(key), enumerable: true, configurable: true, writable: true } : undefined,
  });
}
