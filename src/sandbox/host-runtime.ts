import { HELLO } from '../core/console/protocol';

/**
 * Runs in the hidden sandboxed iframe that hosts the Worker. The iframe exists only to give the
 * Worker an opaque origin; user code never runs here.
 */
declare const __RUN_ID__: string;
declare const __WORKER_CODE__: string;

const channel = new MessageChannel();
const worker = new Worker(URL.createObjectURL(new Blob([__WORKER_CODE__], { type: 'text/javascript' })));
worker.postMessage(null, [channel.port2]);
parent.postMessage({ type: HELLO, runId: __RUN_ID__ }, '*', [channel.port1]);
