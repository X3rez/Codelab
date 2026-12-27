import { originalPositionFor, TraceMap } from '@jridgewell/trace-mapping';
import type { EmittedFile } from '../toolchain/types';

export interface SourceLocation {
  path: string;
  line: number;
  column: number;
}

export interface StackFrame extends SourceLocation {
  name: string;
}

const LOCATION = /codelab:\/\/\/([^\s)]+?):(\d+):(\d+)/;

/** Translates positions in generated JavaScript back to the TypeScript the user wrote. */
export class SourceLocator {
  private maps = new Map<string, TraceMap>();

  constructor(private readonly emitted: readonly EmittedFile[]) {}

  locate(text: string): SourceLocation | null {
    const match = LOCATION.exec(text);
    if (!match) return null;
    let path = match[1] ?? '';
    try {
      path = decodeURI(path);
    } catch {
      // Keep the raw text: untrusted code can send any location.
    }
    const line = Number(match[2]);
    const column = Number(match[3]);
    const map = this.mapFor(path);
    if (!map) return { path, line, column };
    const original = originalPositionFor(map, { line, column: Math.max(0, column - 1) });
    return original.line === null ? { path, line, column } : { path, line: original.line, column: original.column + 1 };
  }

  /** Keeps only the frames that belong to user files. */
  frames(stack: string): StackFrame[] {
    return stack.split('\n').flatMap((line) => {
      const location = this.locate(line);
      if (!location) return [];
      const name = /^\s*at (?:async )?(.+?) \(/.exec(line)?.[1] ?? '';
      return [{ name: name === 'eval' ? '' : name, ...location }];
    });
  }

  private mapFor(path: string): TraceMap | undefined {
    const known = this.maps.get(path);
    if (known) return known;
    const raw = this.emitted.find((file) => file.path === path)?.map;
    if (!raw) return undefined;
    const map = new TraceMap(raw);
    this.maps.set(path, map);
    return map;
  }
}
