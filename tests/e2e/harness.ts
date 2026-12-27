import type { ConsoleMessage } from '@/core/console/protocol';
import { RunCoordinator, type RunRequest } from '@/core/execution/coordinator';
import { PreviewEngine } from '@/core/execution/preview-engine';
import { SourceLocator } from '@/core/execution/stack';
import { WorkerEngine } from '@/core/execution/worker-engine';
import { ToolchainClient } from '@/core/toolchain/client';
import type { Diagnostic, EmittedFile } from '@/core/toolchain/types';

/** Exposes the engines without the interface, so tests can attack and measure them directly. */
export interface Outcome {
  outcome: string;
  ms: number;
  error?: string;
  messages: ConsoleMessage[];
  diagnostics: Diagnostic[];
  emitted: EmittedFile[];
  origins: (string | null)[];
}

const coordinator = new RunCoordinator(new ToolchainClient(), [
  new WorkerEngine(),
  new PreviewEngine(() => document.querySelector<HTMLElement>('#preview')),
]);

function run(files: Record<string, string>, options: Partial<RunRequest> & { until?: 'end' | 'loaded'; settleMs?: number } = {}): Promise<Outcome> {
  const { until = 'end', settleMs = 0, ...overrides } = options;
  return new Promise((resolve) => {
    const result: Outcome = { outcome: '', ms: 0, messages: [], diagnostics: [], emitted: [], origins: [] };
    const finish = (outcome: string, ms: number) => {
      setTimeout(() => {
        const locator = new SourceLocator(result.emitted);
        result.origins = result.messages.map((message) => {
          const at = locator.locate(message.origin ?? '');
          return at && `${at.path}:${at.line}`;
        });
        resolve(Object.assign(result, { outcome, ms }));
      }, settleMs);
    };
    void coordinator.run(
      {
        mode: 'javascript',
        files: Object.entries(files).map(([path, content]) => ({ path, content })),
        entry: Object.keys(files)[0] ?? '',
        allowNetwork: false,
        blockOnTypeErrors: false,
        limits: { blockMs: 1000, totalMs: 5000 },
        ...overrides,
      },
      {
        onBuilt: (built) => Object.assign(result, built),
        onStart: () => {},
        onMessage: (message) => {
          if (message.t === 'console') result.messages.push(message);
          if (message.t === 'clear') result.messages.length = 0;
          if (message.t === 'loaded' && until === 'loaded') finish('loaded', message.ms);
        },
        onEnd: (end) => {
          if ('message' in end) result.error = end.message;
          finish(end.outcome, end.ms);
        },
      },
    );
  });
}

Object.assign(window, { harness: { run, stop: () => coordinator.stop() } });
