import { openSandbox } from './sandbox-channel';
import type { ExecutionEngine, RunHandle, RunLimits, RunPlan, RunResult, RunSink } from './types';

/** Extra time the page's own loop guard gets before the app closes the page from outside. */
const GUARD_MARGIN_MS = 3000;

/** Shows web projects in a visible sandboxed iframe. The page stays open until it is stopped. */
export class PreviewEngine implements ExecutionEngine {
  readonly id = 'preview';
  /** `container` may belong to another window, which is how the detached preview works. */
  constructor(private readonly container: () => HTMLElement | null) {}

  supports(mode: string): boolean {
    return mode === 'web';
  }

  start(plan: RunPlan, limits: RunLimits, sink: RunSink): RunHandle {
    if (plan.kind !== 'page') throw new Error('The preview engine only runs pages.');
    const container = this.container();
    if (!container) throw new Error('The preview panel is not available.');
    const started = performance.now();
    let finish: (result: RunResult) => void = () => {};
    const done = new Promise<RunResult>((resolve) => (finish = resolve));
    const end = (outcome: RunResult['outcome']) => {
      sandbox.close();
      finish({ outcome, ms: performance.now() - started });
    };
    const sandbox = openSandbox({
      container,
      runId: plan.runId,
      html: plan.html,
      sandbox: 'allow-scripts allow-forms',
      title: 'Preview',
      blockMs: limits.blockMs + GUARD_MARGIN_MS,
      onReady: () => {},
      onMessage: sink.onMessage,
      onFailure: end,
    });
    return { stop: () => end('stopped'), done };
  }
}
