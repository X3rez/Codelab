import hostCode from 'virtual:sandbox/host';
import workerCode from 'virtual:sandbox/worker';
import { contentSecurityPolicy, escapeInlineScript, fillRuntime } from './html';
import { openSandbox } from './sandbox-channel';
import type { ExecutionEngine, RunHandle, RunLimits, RunPlan, RunResult, RunSink } from './types';

/** How long the Worker lives after finishing, so results of untracked async APIs still arrive. */
const GRACE_MS = 1000;

/** Runs JavaScript without a DOM, in a Worker owned by a hidden sandboxed iframe. */
export class WorkerEngine implements ExecutionEngine {
  readonly id = 'worker';

  supports(mode: string): boolean {
    return mode === 'javascript' || mode === 'typescript';
  }

  start(plan: RunPlan, limits: RunLimits, sink: RunSink): RunHandle {
    if (plan.kind !== 'script') throw new Error('The worker engine only runs scripts.');
    const runId = crypto.randomUUID();
    const started = performance.now();
    const host = fillRuntime(hostCode, { __RUN_ID__: runId, __WORKER_CODE__: workerCode });
    const html = `<!DOCTYPE html><meta http-equiv="Content-Security-Policy" content="${contentSecurityPolicy('script', plan.allowNetwork)}"><script>${escapeInlineScript(host)}</script>`;

    let finish: (result: RunResult) => void = () => {};
    let settled = false;
    let totalTimer: ReturnType<typeof setTimeout> | undefined;
    const done = new Promise<RunResult>((resolve) => (finish = resolve));
    const end = (outcome: RunResult['outcome'], ms = performance.now() - started, graceful = false) => {
      if (!settled) {
        settled = true;
        clearTimeout(totalTimer);
        finish({ outcome, ms });
      }
      if (graceful) setTimeout(sandbox.close, GRACE_MS);
      else sandbox.close();
    };

    const sandbox = openSandbox({
      container: document.body,
      runId,
      html,
      sandbox: 'allow-scripts',
      title: 'CodeLab script sandbox',
      hidden: true,
      blockMs: limits.blockMs,
      onReady: (port) => {
        port.postMessage({ modules: plan.modules, entry: plan.entry });
        if (limits.totalMs > 0) totalTimer = setTimeout(() => end('timeout'), limits.totalMs);
      },
      onMessage: (message) => {
        if (message.t === 'done') end(message.failed ? 'error' : 'success', message.ms, true);
        else sink.onMessage(message);
      },
      onFailure: (reason) => end(reason),
    });
    return { stop: () => end('stopped'), done };
  }
}
