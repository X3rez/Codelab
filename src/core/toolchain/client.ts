import type { BuildRequest, BuildResult } from './types';
import type { ToolchainRequest, ToolchainResponse } from './worker';

const IDLE_MS = 5 * 60_000;

/** Owns the toolchain worker: starts it on demand and closes it when unused to free memory. */
export class ToolchainClient {
  private worker: Worker | null = null;
  private pending = new Map<number, { resolve: (result: BuildResult) => void; reject: (error: Error) => void }>();
  private nextId = 0;
  private idleTimer: ReturnType<typeof setTimeout> | undefined;

  build(request: BuildRequest): Promise<BuildResult> {
    clearTimeout(this.idleTimer);
    const worker = (this.worker ??= this.start());
    const id = this.nextId++;
    return new Promise<BuildResult>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      worker.postMessage({ id, request } satisfies ToolchainRequest);
    }).finally(() => {
      if (!this.pending.size) this.idleTimer = setTimeout(() => this.dispose(), IDLE_MS);
    });
  }

  dispose(): void {
    clearTimeout(this.idleTimer);
    this.worker?.terminate();
    this.worker = null;
    for (const { reject } of this.pending.values()) reject(new Error('The build was cancelled.'));
    this.pending.clear();
  }

  private start(): Worker {
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'codelab-toolchain' });
    worker.onmessage = ({ data }: MessageEvent<ToolchainResponse>) => {
      const request = this.pending.get(data.id);
      this.pending.delete(data.id);
      if ('result' in data) request?.resolve(data.result);
      else request?.reject(new Error(data.error));
    };
    worker.onerror = (event) => {
      event.preventDefault();
      const pending = [...this.pending.values()];
      this.pending.clear();
      this.dispose();
      for (const { reject } of pending) reject(new Error(event.message || 'The build tools could not be loaded.'));
    };
    return worker;
  }
}
