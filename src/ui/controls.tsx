import clsx from 'clsx';
import { Search, type LucideIcon } from 'lucide-react';
import { Dialog, DropdownMenu, ContextMenu, Tooltip } from 'radix-ui';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { isMac } from './platform';
import { t } from './strings';

/** "Mod+Enter" -> "⌘ Enter" or "Ctrl Enter". */
export const shortcut = (keys: string): string => keys.replace('Mod', isMac ? '⌘' : 'Ctrl').replaceAll('+', ' ');

/** What should get focus back: the element in use, or the button behind an open menu, because the menu is about to disappear. */
function focusOrigin(): HTMLElement | null {
  const active = document.activeElement;
  const menu = active?.closest('[role="menu"]');
  const origin = menu ? document.getElementById(menu.getAttribute('aria-labelledby') ?? '') : active;
  return origin instanceof HTMLElement ? origin : null;
}

/**
 * Dialog content that gives focus back when it closes. Radix only does that for its own trigger buttons,
 * and these windows also open from shortcuts, menus and commands.
 */
export function DialogBody({ onCloseAutoFocus, ...props }: ComponentProps<typeof Dialog.Content>) {
  // Read while rendering: once mounted, the window's own field already has focus.
  const [origin] = useState(focusOrigin);
  return (
    <Dialog.Content
      {...props}
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        if (origin?.isConnected) origin.focus();
        onCloseAutoFocus?.(event);
      }}
    />
  );
}

export function Tip({ label, keys, children }: { label: string; keys?: string; children: ReactNode }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content sideOffset={6} collisionPadding={8} className="z-50 flex max-w-64 items-center gap-2 rounded border border-line bg-raised px-2 py-1 text-xs text-text">
          {label}
          {keys && <kbd className="font-sans text-muted">{shortcut(keys)}</kbd>}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

interface IconButtonProps extends Omit<ComponentProps<'button'>, 'children'> {
  icon: LucideIcon;
  label: string;
  keys?: string;
  active?: boolean;
  size?: number;
}

export function IconButton({ icon: Icon, label, keys, active, size = 15, className, ...props }: IconButtonProps) {
  return (
    <Tip label={label} keys={keys}>
      <button
        type="button"
        aria-label={label}
        aria-pressed={active}
        className={clsx(
          'grid size-7 shrink-0 place-items-center rounded transition-colors duration-100 enabled:hover:bg-raised enabled:hover:text-text disabled:opacity-40 pointer-coarse:size-9',
          active ? 'text-accent' : 'text-muted',
          className,
        )}
        {...props}
      >
        <Icon size={size} strokeWidth={1.75} aria-hidden />
      </button>
    </Tip>
  );
}

export function Button({ variant = 'plain', className, ...props }: ComponentProps<'button'> & { variant?: 'plain' | 'primary' | 'danger' }) {
  return (
    <button
      type="button"
      className={clsx(
        'inline-flex h-7 shrink-0 items-center justify-center gap-1.5 rounded px-3 text-sm font-medium transition-[background-color,filter] duration-100 disabled:opacity-40 pointer-coarse:h-9',
        variant === 'plain' && 'border border-line enabled:hover:bg-raised',
        variant === 'primary' && 'bg-accent text-on-accent focus-visible:outline-offset-2 enabled:hover:brightness-110',
        variant === 'danger' && 'border border-error text-error enabled:hover:bg-error enabled:hover:text-bg',
        className,
      )}
      {...props}
    />
  );
}

const MENU = 'z-50 min-w-48 rounded-md border border-line bg-raised p-1 text-sm text-text';
const ITEM = 'flex h-7 cursor-default items-center gap-2 rounded px-2 outline-none select-none data-disabled:opacity-40 data-highlighted:bg-selection data-highlighted:[--c-muted:var(--c-text)] pointer-coarse:h-10';

export interface MenuItem {
  label: string;
  icon?: LucideIcon;
  keys?: string;
  danger?: boolean;
  checked?: boolean;
  disabled?: boolean;
  hint?: string;
  onSelect(): void;
}
/** `null` draws a separator and a string draws a heading. */
export type MenuEntry = MenuItem | string | null;

function entries(items: readonly MenuEntry[], Menu: typeof DropdownMenu | typeof ContextMenu) {
  return items.map((item, index) => {
    if (item === null) return <Menu.Separator key={index} className="mx-1 my-1 h-px bg-line" />;
    if (typeof item === 'string')
      return (
        <Menu.Label key={index} className="px-2 pt-1.5 pb-1 text-xs text-muted">
          {item}
        </Menu.Label>
      );
    const { icon: Icon } = item;
    return (
      <Menu.Item key={index} disabled={item.disabled} onSelect={item.onSelect} className={clsx(ITEM, item.danger && 'text-error')}>
        {Icon && <Icon size={14} strokeWidth={1.75} aria-hidden />}
        <span className="min-w-0 flex-1 truncate">{item.label}</span>
        {(item.hint || item.keys) && <span className="pl-4 text-xs text-muted">{item.hint ?? shortcut(item.keys ?? '')}</span>}
        {item.checked && <span className="size-1.5 rounded-full bg-accent" role="img" aria-label={t.selected} />}
      </Menu.Item>
    );
  });
}

export function MenuButton({ items, children, align = 'start', footer }: { items: readonly MenuEntry[]; children: ReactNode; align?: 'start' | 'end'; footer?: string }) {
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>{children}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align={align} sideOffset={4} collisionPadding={8} className={clsx(MENU, 'max-h-(--radix-dropdown-menu-content-available-height) max-w-80 overflow-y-auto')}>
          {entries(items, DropdownMenu)}
          {footer && <p className="mt-1 border-t border-line px-2 pt-2 pb-1 text-xs text-muted">{footer}</p>}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function ContextMenuArea({ items, children }: { items: readonly MenuEntry[]; children: ReactNode }) {
  return (
    <ContextMenu.Root modal={false}>
      <ContextMenu.Trigger asChild>{children}</ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Content collisionPadding={8} className={MENU} onCloseAutoFocus={(event) => event.preventDefault()}>
          {entries(items, ContextMenu)}
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}

export function ConfirmDialog(props: { open: boolean; title: string; description: string; action: string; onConfirm(): void; onClose(): void }) {
  return (
    <Dialog.Root open={props.open} onOpenChange={(open) => !open && props.onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <DialogBody role="alertdialog" className="fixed top-1/3 left-1/2 z-50 w-[min(26rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/3 rounded-lg border border-line bg-raised p-5">
          <Dialog.Title className="text-base font-semibold text-text">{props.title}</Dialog.Title>
          <Dialog.Description className="mt-1.5 text-sm text-muted">{props.description}</Dialog.Description>
          <div className="mt-5 flex justify-end gap-2">
            <Button onClick={props.onClose}>{t.cancel}</Button>
            <Button
              variant="danger"
              onClick={() => {
                props.onConfirm();
                props.onClose();
              }}
            >
              {props.action}
            </Button>
          </div>
        </DialogBody>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export const FIELD = 'h-8 min-w-0 rounded border border-line bg-bg px-2 text-text placeholder:text-muted pointer-coarse:h-10';

export function SearchField({ label, value, onChange, className, autoFocus }: { label: string; value: string; onChange(value: string): void; className?: string; autoFocus?: boolean }) {
  return (
    <label className={clsx('flex items-center gap-2 focus-within:border-accent', FIELD, className)}>
      <Search size={14} aria-hidden className="shrink-0 text-muted" />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        autoFocus={autoFocus}
        onChange={(event) => onChange(event.target.value)}
        className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted"
      />
    </label>
  );
}

/** Tabs that switch the panel with the id `panel`. Arrow keys move between them, as in any tab list. */
export function TabList<T extends string>(props: { label: string; panel: string; tabs: readonly { id: T; label: string; count?: number }[]; current: T; onChange(id: T): void; className?: string; tabClassName?: string }) {
  const { label, panel, tabs, current, onChange, className, tabClassName } = props;
  return (
    <div
      role="tablist"
      aria-label={label}
      className={clsx('flex', className)}
      onKeyDown={(event) => {
        const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
        const index = tabs.findIndex((tab) => tab.id === current);
        const next = step && tabs[(index + step + tabs.length) % tabs.length];
        if (!next) return;
        onChange(next.id);
        event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[tabs.indexOf(next)]?.focus();
      }}
    >
      {tabs.map(({ id, label: name, count = 0 }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={current === id}
          aria-controls={panel}
          tabIndex={current === id ? 0 : -1}
          onClick={() => onChange(id)}
          className={clsx('flex items-center gap-1.5 whitespace-nowrap', current === id ? 'font-semibold text-text' : 'text-muted hover:text-text', tabClassName)}
        >
          {name}
          {count > 0 && <span className="text-xs tabular-nums text-warn">{count}</span>}
        </button>
      ))}
    </div>
  );
}
