import clsx from 'clsx';
import { Command as Menu } from 'cmdk';
import { ArrowLeft, Search } from 'lucide-react';
import * as m from 'motion/react-m';
import { Dialog } from 'radix-ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { search as match } from '@/core/commands/match';
import { useMobile } from '@/features/shell/useMobile';
import { directCommands, listFor, promptFor, type Command, type Prompt } from '@/state/commands';
import { openDialog, openPalette, useDialogs, type PalettePage } from '@/state/dialogs';
import { attemptAsync } from '@/state/notices';
import { DialogBody, shortcut } from '@/ui/controls';
import { APPEAR, Motion } from '@/ui/Motion';
import { t } from '@/ui/strings';

/** Titles of the pages, named after the command that leads to each one. */
const TITLES: Partial<Record<PalettePage, string>> = {
  'new-project': t.palette.commands.newProject,
  'open-project': t.palette.commands.openProject,
  'go-to-file': t.palette.commands.goToFile,
  theme: t.palette.commands.theme,
  language: t.palette.commands.language,
  snippet: t.palette.commands.snippet,
};

const INPUT = 'h-11 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted';

export function CommandPalette() {
  const open = useDialogs((s) => s.open === 'palette');
  const page = useDialogs((s) => s.page);
  /** Runs once the palette is gone and focus is back in the editor, so the two never compete for it. */
  const pending = useRef<(() => unknown) | null>(null);
  const finish = (action: () => unknown) => {
    pending.current = action;
    openDialog(null);
  };

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && openDialog(null)}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Motion>
          <DialogBody
            asChild
            aria-describedby={undefined}
            onCloseAutoFocus={() => {
              const action = pending.current;
              pending.current = null;
              if (action) setTimeout(() => attemptAsync(action));
            }}
          >
            <m.div
              {...APPEAR}
              className="fixed top-[10vh] left-1/2 z-50 flex max-h-[min(28rem,70vh)] w-[calc(100vw-1.5rem)] max-w-xl -translate-x-1/2 flex-col overflow-hidden rounded-lg border border-line bg-raised outline-none"
            >
              <Dialog.Title className="sr-only">{t.palette.title}</Dialog.Title>
              <Page key={page} page={page} finish={finish} />
            </m.div>
          </DialogBody>
        </Motion>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Page({ page, finish }: { page: PalettePage; finish(action: () => unknown): void }) {
  const [prompt] = useState(() => promptFor(page));
  return prompt ? <TextPage prompt={prompt} finish={finish} /> : <ListPage page={page} finish={finish} />;
}

const Back = () => (
  <button
    type="button"
    aria-label={t.palette.back}
    onClick={() => openPalette()}
    className="grid size-7 shrink-0 place-items-center rounded text-muted hover:bg-surface hover:text-text pointer-coarse:size-9"
  >
    <ArrowLeft size={15} aria-hidden />
  </button>
);

function ListPage({ page, finish }: { page: PalettePage; finish(action: () => unknown): void }) {
  const mobile = useMobile();
  const [commands, setCommands] = useState<Command[] | null>(null);
  const [query, setQuery] = useState('');
  const root = page === 'commands';
  const title = TITLES[page];

  useEffect(() => {
    let cancelled = false;
    attemptAsync(async () => {
      const list = await listFor(page, mobile);
      if (!cancelled) setCommands(list);
    });
    return () => {
      cancelled = true;
    };
  }, [page, mobile]);

  const searching = query.trim() !== '';
  const visible = useMemo(() => {
    if (!commands) return [];
    return match(root && searching ? [...commands, ...directCommands()] : commands, query);
  }, [commands, query, root, searching]);
  // Groups help to browse. A search shows one list, with the best match first.
  const groups = searching ? [undefined] : [...new Set(visible.map((command) => command.group))];

  const choose = ({ action }: Command) => (typeof action === 'string' ? openPalette(action) : finish(action));

  return (
    <Menu shouldFilter={false} loop vimBindings={false} label={title ?? t.palette.title} className="flex min-h-0 flex-col">
      <div className="flex shrink-0 items-center gap-2 border-b border-line px-3">
        {root ? <Search size={15} aria-hidden className="shrink-0 text-muted" /> : <Back />}
        <Menu.Input
          autoFocus
          value={query}
          onValueChange={setQuery}
          placeholder={title ? t.palette.searchIn(title) : t.palette.search}
          aria-label={title ? t.palette.searchIn(title) : t.palette.search}
          className={INPUT}
          onKeyDown={(event) => {
            if (event.key !== 'Backspace' || query || root) return;
            event.preventDefault();
            openPalette();
          }}
        />
      </div>
      <Menu.List className="min-h-0 overflow-y-auto overscroll-contain p-1.5">
        {commands && !visible.length && <p className="px-2 py-2 text-muted">{searching ? t.palette.empty : t.palette.noItems}</p>}
        {groups.map((group, index) => (
          <Menu.Group
            key={group ?? index}
            heading={group}
            className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-muted"
          >
            {visible
              .filter((command) => searching || command.group === group)
              .map((command) => (
                <Menu.Item
                  key={command.id}
                  value={command.id}
                  onSelect={() => choose(command)}
                  className="flex min-h-8 cursor-pointer items-center gap-3 rounded px-2 data-[selected=true]:bg-selection data-[selected=true]:[--c-muted:var(--c-text)] pointer-coarse:min-h-11"
                >
                  <span className="min-w-0 flex-1 truncate">{command.label}</span>
                  {command.checked && <span className="size-1.5 shrink-0 rounded-full bg-accent" role="img" aria-label={t.selected} />}
                  {(command.hint || command.keys) && <span className={clsx('shrink-0 text-xs text-muted', !command.hint && 'max-md:hidden')}>{command.hint ?? shortcut(command.keys ?? '')}</span>}
                </Menu.Item>
              ))}
          </Menu.Group>
        ))}
      </Menu.List>
    </Menu>
  );
}

function TextPage({ prompt, finish }: { prompt: Prompt; finish(action: () => unknown): void }) {
  const [value, setValue] = useState(prompt.initial);
  const problem = value ? prompt.problem(value) : null;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (value && !problem) finish(() => prompt.submit(value));
      }}
    >
      <div className="flex items-center gap-2 border-b border-line px-3">
        <Back />
        <input
          autoFocus
          aria-label={prompt.label}
          aria-invalid={Boolean(problem)}
          aria-describedby="palette-hint"
          placeholder={prompt.label}
          value={value}
          maxLength={80}
          autoComplete="off"
          spellCheck={false}
          onFocus={(event) => event.target.select()}
          onChange={(event) => setValue(event.target.value)}
          className={INPUT}
        />
      </div>
      <p id="palette-hint" role="status" className={clsx('px-3.5 py-2.5', problem ? 'text-error' : 'text-muted')}>
        {problem ?? t.palette.confirm}
      </p>
    </form>
  );
}
