import { build, type Compiler } from './build';
import type { BuildRequest, BuildResult } from './types';

export type ToolchainRequest = { id: number; request: BuildRequest };
export type ToolchainResponse = { id: number; result: BuildResult } | { id: number; error: string };

let typescript: Promise<Compiler> | undefined;

/** TypeScript is several megabytes, so it is only loaded when a project needs it. */
async function loadCompiler(extension: string): Promise<Compiler | null> {
  if (extension !== 'ts') return null;
  typescript ??= Promise.all([import('./typescript'), import('./libs')]).then(([{ TypeScriptCompiler }, { libs }]) => new TypeScriptCompiler(libs));
  return typescript;
}

self.addEventListener('message', async ({ data }: MessageEvent<ToolchainRequest>) => {
  let response: ToolchainResponse;
  try {
    response = { id: data.id, result: await build(data.request, loadCompiler) };
  } catch (error) {
    response = { id: data.id, error: error instanceof Error ? error.message : String(error) };
  }
  self.postMessage(response);
});
