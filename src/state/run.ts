import { create } from 'zustand';
import { RunCoordinator, type RunEvents } from '@/core/execution/coordinator';
import { PreviewEngine } from '@/core/execution/preview-engine';
import { SourceLocator } from '@/core/execution/stack';
import { WorkerEngine } from '@/core/execution/worker-engine';
import { ToolchainClient } from '@/core/toolchain/client';
import type { Diagnostic, EmittedFile } from '@/core/toolchain/types';
import { entryOf } from '@/core/projects/create';
import { appendEntry, clearConsole } from './console';
import { useSettings } from './settings';
import { sourceFiles, useWorkspace } from './workspace';

/** `live` means a web page is loaded and still running. */
export type RunStatus = 'idle' | 'building' | 'running' | 'live' | 'success' | 'error' | 'stopped';

interface RunStore {
  status: RunStatus;
  ms: number | null;
  emitted: EmittedFile[];
  /** Problems the editor reports while typing. */
  problems: Diagnostic[];
  /** Goes up on every run, so views can react to a new one. */
  count: number;
}

export const useRun = create<RunStore>()(() => ({ status: 'idle', ms: null, emitted: [], problems: [], count: 0 }));

/** Longest time code can block before it is stopped. Generous for real work, short enough to notice. */
export const BLOCK_MS = 5000;

let previewContainer: () => HTMLElement | null = () => null;
/** The preview panel registers its element here. A detached window replaces it while it is open. */
export const setPreviewContainer = (getter: () => HTMLElement | null): void => {
  previewContainer = getter;
};

const toolchain = new ToolchainClient();
const coordinator = new RunCoordinator(toolchain, [new WorkerEngine(), new PreviewEngine(() => previewContainer())]);

const system = (level: 'info' | 'warn' | 'error', text: string) => appendEntry({ level, content: { type: 'system', text }, location: null });

export function run(): void {
  const { project, contents } = useWorkspace.getState();
  if (!project) return;
  const settings = useSettings.getState();
  const entry = entryOf(project);
  clearConsole();
  if (!entry) {
    coordinator.stop();
    useRun.setState({ status: 'error', ms: null });
    system('error', project.mode === 'web' ? 'Add an index.html file to run this project.' : 'Add a .js or .ts file to run this project.');
    return;
  }

  let locator = new SourceLocator([]);
  let failed = false;
  const events: RunEvents = {
    onBuilt({ diagnostics, emitted }) {
      locator = new SourceLocator(emitted);
      useRun.setState({ emitted });
      for (const diagnostic of diagnostics) {
        const { path, line, column, severity } = diagnostic;
        appendEntry({
          level: severity === 'error' ? 'error' : 'warn',
          content: { type: 'diagnostic', diagnostic },
          location: path && line ? { path, line, column: column ?? 1 } : null,
        });
      }
    },
    onStart: () => useRun.setState({ status: 'running' }),
    onMessage(message) {
      if (message.t === 'clear') return clearConsole();
      if (message.t === 'loaded') return useRun.setState({ status: failed ? 'error' : 'live', ms: message.ms });
      if (message.t !== 'console') return;
      const [first] = message.args;
      const frames = first?.t === 'error' && first.stack ? locator.frames(first.stack) : [];
      if (message.uncaught) failed = true;
      appendEntry({ level: message.level, content: { type: 'message', message, frames }, location: frames[0] ?? locator.locate(message.origin ?? '') });
    },
    onEnd(result) {
      const seconds = (ms: number) => `${Math.round(ms / 100) / 10} s`;
      if (result.outcome === 'blocked') system('error', `Stopped: the code blocked for more than ${seconds(BLOCK_MS)}. Look for a loop that never ends.`);
      if (result.outcome === 'timeout') system('warn', `Stopped at the ${settings.maxSeconds} s limit. You can change it in Settings.`);
      if (result.outcome === 'crashed') system('error', project.mode === 'web' ? 'The page left the preview, so CodeLab closed it.' : 'The sandbox could not start. Run the code again.');
      if (result.outcome === 'internal') system('error', `CodeLab could not run this project: ${result.message}`);
      const status: RunStatus = result.outcome === 'success' ? 'success' : result.outcome === 'stopped' ? 'stopped' : 'error';
      useRun.setState({ status, ms: result.outcome === 'invalid' ? null : result.ms });
    },
  };
  useRun.setState((state) => ({ status: 'building', ms: null, count: state.count + 1 }));
  void coordinator.run(
    {
      mode: project.mode,
      files: sourceFiles(project.nodes, contents),
      entry,
      allowNetwork: project.allowNetwork,
      blockOnTypeErrors: settings.blockOnTypeErrors,
      limits: { blockMs: BLOCK_MS, totalMs: settings.maxSeconds * 1000 },
    },
    events,
  );
}

/** Loads the TypeScript compiler ahead of time, so the first run is as quick as the next ones. */
export function warmUp(): void {
  const { project, contents } = useWorkspace.getState();
  const path = project && Object.values(project.nodes).some((node) => node.name.endsWith('.ts')) ? entryOf(project) : null;
  if (!project || !path?.endsWith('.ts')) return;
  void toolchain.build({ mode: project.mode, files: sourceFiles(project.nodes, contents), entry: path }).catch(() => {});
}

export function stop(): void {
  const { status } = useRun.getState();
  const active = coordinator.stop();
  if (active && (status === 'building' || status === 'running' || status === 'live' || status === 'error')) {
    useRun.setState({ status: 'stopped' });
  }
}

/** Ends whatever is running and forgets its result, for example when another project opens. */
export function resetRun(): void {
  coordinator.stop();
  clearConsole();
  useRun.setState({ status: 'idle', ms: null, emitted: [], problems: [] });
}

export const isActive = (status: RunStatus): boolean => status === 'building' || status === 'running' || status === 'live';
