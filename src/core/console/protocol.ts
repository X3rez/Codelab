/**
 * Messages exchanged between CodeLab and the sandboxes. Sandboxed code is untrusted, so
 * everything it sends goes through `parseSandboxMessage` before the app looks at it.
 */
export type Primitive =
  | { t: 'string'; v: string; cut?: number }
  | { t: 'number' | 'bigint' | 'symbol' | 'regexp' | 'date' | 'element'; v: string }
  | { t: 'boolean'; v: boolean }
  | { t: 'null' | 'undefined' | 'getter' | 'depth' }
  | { t: 'function'; v: string; isClass?: boolean }
  | { t: 'ref'; id: number; v: string };

export interface CompoundEntry {
  /** Property name or index. Maps use `kv` instead because their keys can be any value. */
  k?: string;
  kv?: SerializedValue;
  v: SerializedValue;
}

export interface Compound {
  t: 'object' | 'array' | 'map' | 'set' | 'error';
  id: number;
  /** Constructor name, such as "Object", "User" or "Uint8Array". */
  ctor: string;
  size?: number;
  /** For errors: "TypeError: message" plus the stack. */
  v?: string;
  stack?: string;
  entries: CompoundEntry[];
  more?: number;
}

export type SerializedValue = Primitive | Compound;

export const LEVELS = ['log', 'info', 'warn', 'error', 'debug'] as const;
export type ConsoleLevel = (typeof LEVELS)[number];

export interface ConsoleMessage {
  t: 'console';
  level: ConsoleLevel;
  args: SerializedValue[];
  /** Milliseconds since the run started. */
  at: number;
  depth: number;
  table?: TableData;
  group?: true;
  origin?: string;
  /** Set for uncaught errors and unhandled rejections. */
  uncaught?: 'error' | 'rejection';
}

export interface TableData {
  columns: string[];
  rows: { index: string; cells: (SerializedValue | null)[] }[];
  more?: number;
}

export type SandboxMessage =
  | ConsoleMessage
  | { t: 'clear' }
  | { t: 'pong'; n: number }
  | { t: 'loaded'; ms: number }
  | { t: 'done'; ms: number; failed: boolean };

export type HostMessage = { t: 'ping'; n: number };

export const HELLO = 'codelab:hello';

export const SERIALIZE_LIMITS = { depth: 6, entries: 100, nodes: 10_000, string: 20_000 } as const;
export const MAX_MESSAGES_PER_RUN = 5000;
export const MAX_BATCH = 1000;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isString = (value: unknown, max: number): value is string => typeof value === 'string' && value.length <= max;
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const optional = (value: unknown, check: (v: unknown) => boolean) => value === undefined || check(value);

const MAX_TEXT = SERIALIZE_LIMITS.string + 100;
const VALUE_STRINGS = new Set(['string', 'number', 'bigint', 'symbol', 'regexp', 'date', 'element', 'function']);
const EMPTY = new Set(['null', 'undefined', 'getter', 'depth']);
const COMPOUND = new Set(['object', 'array', 'map', 'set', 'error']);

function isValue(value: unknown, budget: { left: number }, depth = 0): value is SerializedValue {
  if (!isRecord(value) || budget.left-- <= 0 || depth > SERIALIZE_LIMITS.depth + 2) return false;
  const type = value.t as string;
  if (EMPTY.has(type)) return true;
  if (type === 'boolean') return typeof value.v === 'boolean';
  if (VALUE_STRINGS.has(type)) return isString(value.v, MAX_TEXT) && optional(value.cut, isNumber);
  if (type === 'ref') return isNumber(value.id) && isString(value.v, 200);
  if (!COMPOUND.has(type)) return false;
  return (
    isNumber(value.id) &&
    isString(value.ctor, 200) &&
    optional(value.size, isNumber) &&
    optional(value.more, isNumber) &&
    optional(value.v, (v) => isString(v, MAX_TEXT)) &&
    optional(value.stack, (v) => isString(v, MAX_TEXT)) &&
    Array.isArray(value.entries) &&
    value.entries.length <= SERIALIZE_LIMITS.entries + 10 &&
    value.entries.every(
      (entry) =>
        isRecord(entry) &&
        optional(entry.k, (k) => isString(k, 1000)) &&
        (entry.kv === undefined || isValue(entry.kv, budget, depth + 1)) &&
        isValue(entry.v, budget, depth + 1),
    )
  );
}

function isTable(value: unknown, budget: { left: number }): value is TableData {
  if (!isRecord(value) || !Array.isArray(value.columns) || !Array.isArray(value.rows)) return false;
  return (
    value.columns.length <= 50 &&
    value.rows.length <= SERIALIZE_LIMITS.entries &&
    optional(value.more, isNumber) &&
    value.columns.every((c) => isString(c, 1000)) &&
    value.rows.every(
      (row) =>
        isRecord(row) &&
        isString(row.index, 1000) &&
        Array.isArray(row.cells) &&
        row.cells.length <= 50 &&
        row.cells.every((cell) => cell === null || isValue(cell, budget)),
    )
  );
}

export function parseSandboxMessage(value: unknown): SandboxMessage | null {
  if (!isRecord(value)) return null;
  switch (value.t) {
    case 'clear':
      return { t: 'clear' };
    case 'pong':
      return isNumber(value.n) ? { t: 'pong', n: value.n } : null;
    case 'loaded':
      return isNumber(value.ms) ? { t: 'loaded', ms: value.ms } : null;
    case 'done':
      return isNumber(value.ms) && typeof value.failed === 'boolean' ? { t: 'done', ms: value.ms, failed: value.failed } : null;
    case 'console': {
      const budget = { left: SERIALIZE_LIMITS.nodes * 2 };
      const valid =
        LEVELS.includes(value.level as ConsoleLevel) &&
        isNumber(value.at) &&
        isNumber(value.depth) &&
        Array.isArray(value.args) &&
        value.args.length <= SERIALIZE_LIMITS.entries &&
        value.args.every((arg) => isValue(arg, budget)) &&
        optional(value.origin, (v) => isString(v, 1000)) &&
        optional(value.group, (v) => v === true) &&
        optional(value.uncaught, (v) => v === 'error' || v === 'rejection') &&
        (value.table === undefined || isTable(value.table, budget));
      return valid ? (value as unknown as ConsoleMessage) : null;
    }
    default:
      return null;
  }
}

/** Sandboxes send arrays of messages. Anything malformed is dropped. */
export function parseSandboxBatch(value: unknown): SandboxMessage[] {
  if (!Array.isArray(value) || value.length > MAX_BATCH) return [];
  return value.map(parseSandboxMessage).filter((message) => message !== null);
}
