import type { SandboxMessage } from '../console/protocol';
import type { LinkedModule, ProjectMode } from '../toolchain/types';

export type RunPlan =
  | { kind: 'script'; modules: LinkedModule[]; entry: string; allowNetwork: boolean }
  | { kind: 'page'; html: string; runId: string };

export interface RunLimits {
  /** Longest time code may block without giving control back. */
  blockMs: number;
  /** Longest total duration for scripts; 0 means no limit. Pages stay open until stopped. */
  totalMs: number;
}

export interface RunResult {
  outcome: 'success' | 'error' | 'stopped' | 'blocked' | 'timeout' | 'crashed';
  ms: number;
}

export interface RunSink {
  onMessage(message: SandboxMessage): void;
}

export interface RunHandle {
  stop(): void;
  readonly done: Promise<RunResult>;
}

/** Every way of running code implements this. New languages can add engines without UI changes. */
export interface ExecutionEngine {
  readonly id: string;
  supports(mode: ProjectMode): boolean;
  start(plan: RunPlan, limits: RunLimits, sink: RunSink): RunHandle;
}
