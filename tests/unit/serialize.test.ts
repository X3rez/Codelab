import { describe, expect, test } from 'vitest';
import { parseSandboxBatch, parseSandboxMessage, SERIALIZE_LIMITS, type Compound } from '@/core/console/protocol';
import { createSerializer } from '@/core/console/serialize';

const { serialize, table } = createSerializer();
const accepted = (value: unknown) => parseSandboxMessage({ t: 'console', level: 'log', at: 0, depth: 0, args: [serialize(value)] }) !== null;

describe('serializer', () => {
  test('represents primitives', () => {
    expect([null, undefined, -0, NaN, 10n, true, Symbol('s')].map(serialize)).toEqual([
      { t: 'null' }, { t: 'undefined' }, { t: 'number', v: '-0' }, { t: 'number', v: 'NaN' }, { t: 'bigint', v: '10n' }, { t: 'boolean', v: true }, { t: 'symbol', v: 'Symbol(s)' },
    ]);
  });

  test('represents collections, dates, errors and classes', () => {
    class User { name = 'Ada'; get secret(): string { throw new Error('invoked'); } }
    expect(serialize(new User())).toMatchObject({ t: 'object', ctor: 'User', entries: [{ k: 'name' }] });
    expect(serialize(new Map([[{ a: 1 }, 'x']]))).toMatchObject({ t: 'map', size: 1, entries: [{ kv: { t: 'object' }, v: { v: 'x' } }] });
    expect(serialize(new Set([1]))).toMatchObject({ t: 'set', size: 1 });
    expect(serialize(new Date(0))).toEqual({ t: 'date', v: '1970-01-01T00:00:00.000Z' });
    expect(serialize(new Date(NaN))).toEqual({ t: 'date', v: 'Invalid Date' });
    expect(serialize(new TypeError('bad', { cause: 1 }))).toMatchObject({ t: 'error', v: 'TypeError: bad', entries: [{ k: 'cause' }] });
    expect(serialize(User)).toEqual({ t: 'function', v: 'User', isClass: true });
    expect(serialize([1, , 3])).toMatchObject({ t: 'array', size: 3, entries: [{ k: '0' }, { k: '2' }] }); // eslint-disable-line no-sparse-arrays
  });

  test('never invokes getters and survives cycles and hostile objects', () => {
    const cyclic: Record<string, unknown> = { get boom() { throw new Error('invoked'); } };
    cyclic.self = cyclic;
    expect(serialize(cyclic)).toMatchObject({ entries: [{ k: 'boom', v: { t: 'getter' } }, { k: 'self', v: { t: 'ref', id: 1 } }] });
    const hostile = new Proxy({}, { ownKeys() { throw new Error('no'); } });
    expect(serialize(hostile)).toMatchObject({ v: '[value could not be inspected]' });
  });

  test('limits depth, entries, strings and total size', () => {
    let deep: object = {};
    for (let i = 0; i < 50; i++) deep = { deep };
    expect(JSON.stringify(serialize(deep)).match(/deep/g)?.length).toBeLessThan(SERIALIZE_LIMITS.depth + 3);
    expect(serialize(Array(1e6).fill(0))).toMatchObject({ size: 1e6, more: 1e6 - 100 });
    expect(serialize('x'.repeat(30_000))).toMatchObject({ cut: 10_000 });
    const wide = Array.from({ length: 100 }, () => Array.from({ length: 100 }, () => Array.from({ length: 100 }, () => ({}))));
    expect(JSON.stringify(serialize(wide)).length).toBeLessThan(2_000_000);
    expect([deep, wide, 'x'.repeat(30_000), Array(1e6).fill(0)].every(accepted)).toBe(true);
  });

  test('builds tables from arrays and objects', () => {
    expect(table([{ a: 1, b: 2 }, { a: 3 }])).toMatchObject({ columns: ['a', 'b'], rows: [{ index: '0' }, { index: '1', cells: [{ v: '3' }, null] }] });
    expect(table({ x: 1 })).toMatchObject({ columns: ['Value'], rows: [{ index: 'x', cells: [{ v: '1' }] }] });
    expect(table([{ a: 1, b: 2 }], ['b'])).toMatchObject({ columns: ['b'] });
    expect(table(5)).toBeNull();
  });
});

describe('message validation', () => {
  test('drops malformed or oversized messages', () => {
    const base = { t: 'console', level: 'log', at: 0, depth: 0, args: [] };
    const bad = [null, 'x', [], { t: 'nope' }, { ...base, level: 'evil' }, { ...base, at: Infinity }, { ...base, args: [{ t: 'string', v: {} }] }, { ...base, args: [{ t: 'string', v: 'x'.repeat(1e5) }] }, { ...base, origin: 5 }, { t: 'done', ms: 'x', failed: true }];
    expect(bad.map(parseSandboxMessage)).toEqual(bad.map(() => null));
    let nested: Compound = { t: 'object', id: 1, ctor: 'O', entries: [] };
    for (let i = 0; i < 100; i++) nested = { t: 'object', id: 1, ctor: 'O', entries: [{ k: 'a', v: nested }] };
    expect(parseSandboxMessage({ ...base, args: [nested] })).toBeNull();
    expect(parseSandboxBatch(Array(1001).fill(base))).toEqual([]);
    expect(parseSandboxBatch([base, null])).toHaveLength(1);
  });
});
