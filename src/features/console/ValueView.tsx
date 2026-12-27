import clsx from 'clsx';
import { ChevronRight } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { Compound, SerializedValue } from '@/core/console/protocol';

const isCompound = (value: SerializedValue): value is Compound => 'entries' in value;
const color = (name: string) => ({ color: `var(--s-${name})` });

/** Values from sandboxed code. Everything is rendered as text, never as HTML. */
export function ValueView({ value, top = false }: { value: SerializedValue; top?: boolean }) {
  if (isCompound(value)) return <CompoundView value={value} />;
  if (top && value.t === 'string') {
    return (
      <span className="break-words whitespace-pre-wrap">
        {value.v}
        {value.cut && <Note>… {value.cut.toLocaleString()} more characters</Note>}
      </span>
    );
  }
  return <Inline value={value} />;
}

const Note = ({ children }: { children: ReactNode }) => <span className="text-muted italic">{children}</span>;

/** One-line form, also used for previews inside collapsed objects. */
function Inline({ value, short = false }: { value: SerializedValue; short?: boolean }): ReactNode {
  switch (value.t) {
    case 'string': {
      const text = short && value.v.length > 60 ? `${value.v.slice(0, 60)}…` : value.v;
      return (
        <span style={color('string')} className="break-words whitespace-pre-wrap">
          {JSON.stringify(text)}
          {value.cut && !short && <Note> … {value.cut.toLocaleString()} more characters</Note>}
        </span>
      );
    }
    case 'number':
    case 'bigint':
      return <span style={color('number')}>{value.v}</span>;
    case 'boolean':
      return <span style={color('keyword')}>{String(value.v)}</span>;
    case 'null':
    case 'undefined':
      return <span className="text-muted">{value.t}</span>;
    case 'symbol':
    case 'date':
      return <span style={color('type')}>{value.v}</span>;
    case 'regexp':
      return <span style={color('string')}>{value.v}</span>;
    case 'element':
      return <span style={color('tag')}>{value.v}</span>;
    case 'function':
      return <span style={color('function')}>{value.isClass ? `class ${value.v}` : `ƒ ${value.v || 'anonymous'}()`}</span>;
    case 'getter':
      return <Note>(getter)</Note>;
    case 'depth':
      return <Note>…</Note>;
    case 'ref':
      return <Note>[Circular {value.v}]</Note>;
    default:
      return <Label value={value} />;
  }
}

function Label({ value }: { value: Compound }) {
  if (value.t === 'error') return <span className="text-error">{value.v}</span>;
  if (value.t === 'array') return <span className="text-muted">{value.ctor === 'Array' ? `Array(${value.size})` : `${value.ctor}(${value.size})`}</span>;
  if (value.t === 'map' || value.t === 'set') return <span className="text-muted">{`${value.ctor}(${value.size})`}</span>;
  return <span className="text-muted">{value.ctor === 'Object' ? '{…}' : value.ctor}</span>;
}

function Preview({ value }: { value: Compound }) {
  if (value.t === 'error') return <Label value={value} />;
  const list = value.t === 'array' || value.t === 'set';
  const shown = value.entries.slice(0, list ? 10 : 5);
  const more = value.entries.length > shown.length || value.more;
  const showLabel = !(value.t === 'object' && value.ctor === 'Object') && !(value.t === 'array' && value.ctor === 'Array' && (value.size ?? 0) <= 10);
  return (
    <span>
      {showLabel && <><Label value={value} /> </>}
      {list ? '[' : '{'}
      {!list && shown.length > 0 && ' '}
      {shown.map((entry, index) => (
        <span key={index}>
          {index > 0 && ', '}
          {entry.kv && <><Inline value={entry.kv} short /> {'=> '}</>}
          {entry.k !== undefined && !(list && /^\d+$/.test(entry.k)) && <span style={color('attribute')}>{entry.k}: </span>}
          <Inline value={entry.v} short />
        </span>
      ))}
      {more ? ', …' : ''}
      {!list && shown.length > 0 && ' '}
      {list ? ']' : '}'}
    </span>
  );
}

function CompoundView({ value, name }: { value: Compound; name?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const expandable = value.entries.length > 0 || Boolean(value.more);
  const line = (
    <>
      {name}
      <Preview value={value} />
    </>
  );
  if (!expandable) return <span className={clsx(name !== undefined && 'pl-4')}>{line}</span>;
  return (
    <span className="inline-block max-w-full align-top">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex max-w-full items-start rounded text-left hover:bg-raised">
        <ChevronRight size={12} aria-hidden className={clsx('mt-1 mr-1 shrink-0 text-muted transition-transform duration-100', open && 'rotate-90')} />
        <span className="min-w-0 break-words">{line}</span>
      </button>
      {open && (
        <span className="block border-l border-line pl-3 ml-1.5">
          {value.entries.map((entry, index) => {
            const label = entry.kv ? (
              <><Inline value={entry.kv} short /><span className="text-muted">{' => '}</span></>
            ) : (
              <><span style={color('attribute')}>{entry.k ?? index}</span><span className="text-muted">: </span></>
            );
            return (
              <span key={index} className="block">
                {isCompound(entry.v) ? <CompoundView value={entry.v} name={label} /> : <span className="block pl-4">{label}<Inline value={entry.v} /></span>}
              </span>
            );
          })}
          {value.more && <span className="block pl-4"><Note>{value.more.toLocaleString()} more not shown</Note></span>}
        </span>
      )}
    </span>
  );
}
