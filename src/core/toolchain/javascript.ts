import { parse, type Node, type Program } from 'acorn';
import { simple } from 'acorn-walk';
import { LOOP_GUARD } from './javascript-names';
import type { Diagnostic } from './types';

export { LOOP_GUARD };

export interface Specifier {
  value: string;
  /** Range to replace with the resolved location, quotes included. */
  start: number;
  end: number;
  line: number;
  column: number;
}

export interface ParsedScript {
  program: Program;
  specifiers: Specifier[];
  /** Dynamic imports whose path is not a plain string and therefore cannot be linked. */
  unresolvable: { line: number; column: number }[];
}

interface AcornError extends SyntaxError {
  loc?: { line: number; column: number };
}

export function parseScript(
  code: string,
  path: string,
  sourceType: 'module' | 'script',
): { ok: true; script: ParsedScript } | { ok: false; diagnostic: Diagnostic } {
  let program: Program;
  try {
    program = parse(code, { ecmaVersion: 'latest', sourceType, locations: true, allowHashBang: true });
  } catch (error) {
    const { message, loc } = error as AcornError;
    return {
      ok: false,
      diagnostic: {
        kind: 'syntax',
        severity: 'error',
        path,
        message: message.includes('sourceType: module')
          ? 'import and export only work in modules. Load this file with <script type="module">.'
          : message.replace(/\s*\(\d+:\d+\)$/, ''),
        ...(loc && { line: loc.line, column: loc.column + 1 }),
      },
    };
  }

  const specifiers: Specifier[] = [];
  const unresolvable: ParsedScript['unresolvable'] = [];
  const position = (node: Node) => ({ line: node.loc?.start.line ?? 1, column: (node.loc?.start.column ?? 0) + 1 });
  const addStatic = (node: Node & { source?: (Node & { value?: unknown }) | null; attributes?: Node[] }) => {
    if (!node.source || typeof node.source.value !== 'string') return;
    // Import attributes (`with { type: 'json' }`) are dropped: JSON is linked as a JavaScript module.
    const end = node.attributes?.length ? node.end : node.source.end;
    specifiers.push({ value: node.source.value, start: node.source.start, end, ...position(node.source) });
  };
  simple(program, {
    ImportDeclaration: addStatic,
    ExportNamedDeclaration: addStatic,
    ExportAllDeclaration: addStatic,
    ImportExpression(node) {
      const source = node.source as Node & { value?: unknown };
      if (source.type === 'Literal' && typeof source.value === 'string') {
        specifiers.push({ value: source.value, start: source.start, end: source.end, ...position(source) });
      } else {
        unresolvable.push(position(source));
      }
    },
  });
  return { ok: true, script: { program, specifiers: specifiers.sort((a, b) => a.start - b.start), unresolvable } };
}

export interface Insertion {
  at: number;
  text: string;
}

/**
 * Finds where to insert time checks so a runaway loop throws instead of freezing the page.
 * Insertions never add line breaks, so reported line numbers stay correct.
 */
export function loopGuards(program: Program): Insertion[] {
  const insertions: Insertion[] = [];
  const guard = (node: Node & { body: Node }) => {
    const { body } = node;
    if (body.type === 'BlockStatement') {
      insertions.push({ at: body.start + 1, text: `${LOOP_GUARD}();` });
    } else {
      insertions.push({ at: body.start, text: `{${LOOP_GUARD}();` }, { at: body.end, text: '}' });
    }
  };
  simple(program, {
    ForStatement: guard,
    ForInStatement: guard,
    ForOfStatement: guard,
    WhileStatement: guard,
    DoWhileStatement: guard,
  });
  return insertions;
}

/** Applies insertions and shifts the import ranges that come after them. */
export function applyInsertions<T extends { start: number; end: number }>(
  code: string,
  insertions: Insertion[],
  ranges: T[],
): { code: string; ranges: T[] } {
  // Closing braces of nested unbraced loops share a position; order among them does not matter,
  // but an opening guard at the same offset as a closing brace must come after it.
  const sorted = [...insertions].sort((a, b) => a.at - b.at || Number(b.text === '}') - Number(a.text === '}'));
  let output = '';
  let cursor = 0;
  for (const { at, text } of sorted) {
    output += code.slice(cursor, at) + text;
    cursor = at;
  }
  output += code.slice(cursor);
  const shift = (offset: number) => sorted.reduce((sum, i) => (i.at <= offset ? sum + i.text.length : sum), 0);
  return { code: output, ranges: ranges.map((r) => ({ ...r, start: r.start + shift(r.start), end: r.end + shift(r.start) })) };
}
