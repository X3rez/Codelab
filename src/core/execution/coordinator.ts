import previewRuntime from 'virtual:sandbox/preview';
import type { SandboxMessage } from '../console/protocol';
import type { ToolchainClient } from '../toolchain/client';
import type { BuildResult, Diagnostic, EmittedFile, ProjectMode, SourceFile } from '../toolchain/types';
import { draftPage } from './page';
import type { ExecutionEngine, RunHandle, RunLimits, RunPlan, RunResult } from './types';

export interface RunRequest {
  mode: ProjectMode;
  files: SourceFile[];
  entry: string;
  allowNetwork: boolean;
  blockOnTypeErrors: boolean;
  limits: RunLimits;
}

export interface RunEvents {
  onBuilt(output: { diagnostics: Diagnostic[]; emitted: EmittedFile[] }): void;
  onStart(): void;
  onMessage(message: SandboxMessage): void;
  onEnd(result: RunResult | { outcome: 'invalid'; ms: number } | { outcome: 'internal'; ms: number; message: string }): void;
}

/** Runs one project at a time: starting a run ends the previous one, and late events are dropped. */
export class RunCoordinator {
  private current: { handle: RunHandle | null } | null = null;

  constructor(
    private readonly toolchain: Pick<ToolchainClient, 'build'>,
    private readonly engines: readonly ExecutionEngine[],
  ) {}

  async run(request: RunRequest, events: RunEvents): Promise<void> {
    this.stop();
    const run: { handle: RunHandle | null } = { handle: null };
    this.current = run;
    const isCurrent = () => this.current === run;
    const started = performance.now();
    try {
      const { diagnostics, emitted, plan } = await this.prepare(request);
      if (!isCurrent()) return;
      events.onBuilt({ diagnostics, emitted });
      const fatal = diagnostics.some((d) => d.severity === 'error' && (d.kind !== 'type' || request.blockOnTypeErrors));
      if (fatal) {
        this.current = null;
        events.onEnd({ outcome: 'invalid', ms: performance.now() - started });
        return;
      }
      const engine = this.engines.find((candidate) => candidate.supports(request.mode));
      if (!engine) throw new Error(`No engine can run ${request.mode} projects.`);
      run.handle = engine.start(plan, request.limits, {
        // The Worker outlives its result briefly, so late output still belongs to this run.
        onMessage: (message) => isCurrent() && events.onMessage(message),
      });
      events.onStart();
      const result = await run.handle.done;
      if (isCurrent()) events.onEnd(result);
    } catch (error) {
      if (!isCurrent()) return;
      this.current = null;
      events.onEnd({ outcome: 'internal', ms: performance.now() - started, message: error instanceof Error ? error.message : String(error) });
    }
  }

  /** Ends the current run without reporting it. Returns false when nothing was running. */
  stop(): boolean {
    const run = this.current;
    this.current = null;
    run?.handle?.stop();
    return run !== null;
  }

  private async prepare(request: RunRequest): Promise<{ diagnostics: Diagnostic[]; emitted: EmittedFile[]; plan: RunPlan }> {
    const { mode, files, entry, allowNetwork, limits } = request;
    if (mode !== 'web') {
      const result: BuildResult = await this.toolchain.build({ mode, files, entry });
      return { ...result, plan: { kind: 'script', modules: result.modules, entry, allowNetwork } };
    }
    const draft = draftPage(files, entry);
    const result = await this.toolchain.build(draft.request);
    const runId = crypto.randomUUID();
    const html = draft.render(result, { runtime: previewRuntime, runId, allowNetwork, loopLimitMs: limits.blockMs });
    return { diagnostics: [...draft.diagnostics, ...result.diagnostics], emitted: result.emitted, plan: { kind: 'page', html, runId } };
  }
}
