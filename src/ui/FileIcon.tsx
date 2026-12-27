import { extensionOf } from '@/core/languages/registry';

const MARKS: Record<string, [string, string]> = {
  js: ['JS', 'var(--c-warn)'],
  ts: ['TS', 'var(--c-info)'],
  html: ['<>', 'var(--s-number)'],
  css: ['#', 'var(--s-type)'],
  json: ['{}', 'var(--s-string)'],
  md: ['M', 'var(--c-muted)'],
};

/** A short monospaced mark per language, easier to tell apart at this size than drawn icons. */
export function FileIcon({ name }: { name: string }) {
  const [mark, color] = MARKS[extensionOf(name)] ?? ['·', 'var(--c-muted)'];
  return (
    <span aria-hidden className="w-4 shrink-0 text-center font-mono text-[10px] leading-4 font-bold" style={{ color }}>
      {mark}
    </span>
  );
}
