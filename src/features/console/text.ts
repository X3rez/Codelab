import type { SerializedValue } from '@/core/console/protocol';
import type { ConsoleEntry } from '@/state/console';

/** Plain-text form of a value, used to search and copy. */
export function valueText(value: SerializedValue, nested = false): string {
  switch (value.t) {
    case 'string':
      return nested ? JSON.stringify(value.v) : value.v;
    case 'null':
    case 'undefined':
      return value.t;
    case 'getter':
      return '(getter)';
    case 'depth':
      return '…';
    case 'ref':
      return `[Circular ${value.v}]`;
    case 'function':
      return value.isClass ? `class ${value.v}` : `ƒ ${value.v || 'anonymous'}()`;
    case 'object':
    case 'array':
    case 'map':
    case 'set':
    case 'error': {
      if (value.t === 'error') return value.v ?? value.ctor;
      const list = value.t === 'array' || value.t === 'set';
      const items = value.entries.map((entry) => {
        const text = valueText(entry.v, true);
        if (entry.kv) return `${valueText(entry.kv, true)} => ${text}`;
        return entry.k === undefined || (list && /^\d+$/.test(entry.k)) ? text : `${entry.k}: ${text}`;
      });
      if (value.more) items.push(`… ${value.more} more`);
      const label = value.ctor === 'Object' || value.ctor === 'Array' ? '' : `${value.ctor} `;
      return label + (list ? `[${items.join(', ')}]` : items.length ? `{ ${items.join(', ')} }` : '{}');
    }
    default:
      return String(value.v);
  }
}

const cache = new WeakMap<ConsoleEntry, string>();

export function entryText(entry: ConsoleEntry): string {
  const known = cache.get(entry);
  if (known !== undefined) return known;
  const { content } = entry;
  let text: string;
  if (content.type === 'system') text = content.text;
  else if (content.type === 'diagnostic') {
    const { code, message } = content.diagnostic;
    text = `${code ? `${code}: ` : ''}${message}`;
  } else if (content.message.table) {
    const { columns, rows } = content.message.table;
    text = [['', ...columns], ...rows.map((row) => [row.index, ...row.cells.map((cell) => (cell ? valueText(cell, true) : ''))])].map((row) => row.join('\t')).join('\n');
  } else {
    text = content.message.args.map((arg) => valueText(arg)).join(' ');
    if (content.frames.length) text += content.frames.map((f) => `\n    at ${f.name ? `${f.name} ` : ''}(${f.path}:${f.line}:${f.column})`).join('');
  }
  cache.set(entry, text);
  return text;
}
