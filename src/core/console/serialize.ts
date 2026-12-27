import { SERIALIZE_LIMITS, type CompoundEntry, type SerializedValue, type TableData } from './protocol';

/**
 * Takes a snapshot of any value so it can leave the sandbox. Runs next to user code, so it never
 * invokes getters and survives hostile objects such as throwing proxies.
 */
export function createSerializer(limits: { depth: number; entries: number; nodes: number; string: number } = SERIALIZE_LIMITS) {
  function text(value: string): { v: string; cut?: number } {
    return value.length > limits.string ? { v: value.slice(0, limits.string), cut: value.length - limits.string } : { v: value };
  }

  function constructorName(value: object): string {
    const prototype = Object.getPrototypeOf(value) as { constructor?: { name?: unknown } } | null;
    if (!prototype) return 'null prototype';
    const name = prototype.constructor?.name;
    return typeof name === 'string' && name ? name.slice(0, 200) : 'Object';
  }

  function serialize(root: unknown): SerializedValue {
    const seen = new Map<object, number>();
    let nodes = 0;

    function visit(value: unknown, depth: number): SerializedValue {
      nodes++;
      switch (typeof value) {
        case 'string':
          return { t: 'string', ...text(value) };
        case 'number':
          return { t: 'number', v: Object.is(value, -0) ? '-0' : String(value) };
        case 'boolean':
          return { t: 'boolean', v: value };
        case 'undefined':
          return { t: 'undefined' };
        case 'bigint':
          return { t: 'bigint', v: `${text(value.toString()).v}n` };
        case 'symbol':
          return { t: 'symbol', v: text(value.toString()).v };
        case 'function': {
          const isClass = /^class\b/.test(Function.prototype.toString.call(value));
          const name = Object.getOwnPropertyDescriptor(value, 'name')?.value as unknown;
          return { t: 'function', v: typeof name === 'string' ? name.slice(0, 200) : '', ...(isClass && { isClass }) };
        }
      }
      if (value === null) return { t: 'null' };
      try {
        return visitObject(value as object, depth);
      } catch {
        return { t: 'symbol', v: '[value could not be inspected]' };
      }
    }

    function visitObject(value: object, depth: number): SerializedValue {
      if (value instanceof Date) return { t: 'date', v: Number.isNaN(value.getTime()) ? 'Invalid Date' : value.toISOString() };
      if (value instanceof RegExp) return { t: 'regexp', v: text(RegExp.prototype.toString.call(value)).v };
      if (typeof Element !== 'undefined' && value instanceof Element) {
        const shallow = (value.cloneNode(false) as Element).outerHTML;
        return { t: 'element', v: text(value.childNodes.length ? shallow.replace(/><\//, '>…</') : shallow).v };
      }
      const ctor = constructorName(value);
      const known = seen.get(value);
      if (known !== undefined) return { t: 'ref', id: known, v: ctor };
      if (depth >= limits.depth || nodes >= limits.nodes) return { t: 'depth' };
      const id = seen.size + 1;
      seen.set(value, id);

      const entries: CompoundEntry[] = [];
      let total = 0;
      const add = (create: () => CompoundEntry) => {
        total++;
        if (entries.length < limits.entries && nodes < limits.nodes) entries.push(create());
      };
      const addProperties = (skip: (key: string) => boolean) => {
        for (const key of Reflect.ownKeys(value)) {
          const label = typeof key === 'symbol' ? key.toString() : key;
          if (typeof key === 'string' && skip(key)) continue;
          if (entries.length >= limits.entries) {
            total++;
            continue;
          }
          const property = Reflect.getOwnPropertyDescriptor(value, key);
          if (!property?.enumerable) continue;
          add(() => ({ k: label.slice(0, 1000), v: 'value' in property ? visit(property.value, depth + 1) : { t: 'getter' } }));
        }
      };
      const finish = () => (total > entries.length ? { entries, more: total - entries.length } : { entries });

      if (value instanceof Error || (typeof DOMException !== 'undefined' && value instanceof DOMException)) {
        const { name, message, stack, cause } = value;
        if (cause !== undefined) add(() => ({ k: 'cause', v: visit(cause, depth + 1) }));
        if (value instanceof AggregateError) add(() => ({ k: 'errors', v: visit(value.errors, depth + 1) }));
        addProperties((key) => key === 'stack' || key === 'message' || key === 'cause' || key === 'errors');
        return { t: 'error', id, ctor, v: text(message ? `${name}: ${message}` : String(name)).v, ...(typeof stack === 'string' && { stack: text(stack).v }), ...finish() };
      }
      if (Array.isArray(value) || (ArrayBuffer.isView(value) && !(value instanceof DataView))) {
        const list = value as ArrayLike<unknown>;
        const shown = Math.min(list.length, limits.entries);
        for (let i = 0; i < shown; i++) {
          if (i in list) add(() => ({ k: String(i), v: visit(list[i], depth + 1) }));
        }
        if (Array.isArray(value) && list.length <= limits.entries) addProperties((key) => key === 'length' || /^\d+$/.test(key));
        const more = list.length - shown + (total - entries.length);
        return { t: 'array', id, ctor, size: list.length, entries, ...(more > 0 && { more }) };
      }
      if (value instanceof Map) {
        const size = value.size;
        for (const [key, item] of Map.prototype.entries.call(value)) {
          if (entries.length >= limits.entries || nodes >= limits.nodes) break;
          add(() => ({ kv: visit(key, depth + 1), v: visit(item, depth + 1) }));
        }
        return { t: 'map', id, ctor, size, entries, ...(size > entries.length && { more: size - entries.length }) };
      }
      if (value instanceof Set) {
        const size = value.size;
        for (const item of Set.prototype.values.call(value)) {
          if (entries.length >= limits.entries || nodes >= limits.nodes) break;
          add(() => ({ v: visit(item, depth + 1) }));
        }
        return { t: 'set', id, ctor, size, entries, ...(size > entries.length && { more: size - entries.length }) };
      }
      addProperties(() => false);
      return { t: 'object', id, ctor, ...finish() };
    }

    return visit(root, 0);
  }

  function table(data: unknown, filter?: readonly string[]): TableData | null {
    if (typeof data !== 'object' || data === null) return null;
    const source: [string, unknown][] =
      data instanceof Map ? [...data].map(([k, v]) => [String(k), v]) : data instanceof Set ? [...data].map((v, i) => [String(i), v]) : Object.entries(data);
    const rows = source.slice(0, limits.entries);
    const isRow = (value: unknown): value is object => typeof value === 'object' && value !== null;
    const names = filter ?? [...new Set(rows.flatMap(([, row]) => (isRow(row) ? Object.keys(row) : [])))];
    const columns = names.slice(0, 49).map(String);
    const hasValues = rows.some(([, row]) => !isRow(row));
    return {
      columns: hasValues ? [...columns, 'Value'] : columns,
      rows: rows.map(([index, row]) => {
        const cells = columns.map((column) => {
          const property = isRow(row) ? Object.getOwnPropertyDescriptor(row, column) : undefined;
          if (!property) return null;
          return 'value' in property ? serialize(property.value) : ({ t: 'getter' } as const);
        });
        return { index, cells: hasValues ? [...cells, isRow(row) ? null : serialize(row)] : cells };
      }),
      ...(source.length > rows.length && { more: source.length - rows.length }),
    };
  }

  return { serialize, table };
}
