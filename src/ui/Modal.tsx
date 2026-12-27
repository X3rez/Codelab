import clsx from 'clsx';
import { X } from 'lucide-react';
import * as m from 'motion/react-m';
import { Dialog } from 'radix-ui';
import type { ReactNode } from 'react';
import { DialogBody } from './controls';
import { APPEAR, Motion } from './Motion';
import { t } from './strings';

/** Centered window for tasks that need more room than a menu. */
export function Modal(props: { open: boolean; onClose(): void; title: string; description?: string; wide?: boolean; children: ReactNode }) {
  return (
    <Dialog.Root open={props.open} onOpenChange={(open) => !open && props.onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Motion>
          <DialogBody
            asChild
            {...(!props.description && { 'aria-describedby': undefined })}
            // Fields that use Escape themselves, such as a rename, mark it so the window stays open.
            onEscapeKeyDown={(event) => event.target instanceof HTMLElement && event.target.dataset.ownEscape !== undefined && event.preventDefault()}
          >
            <m.div
              {...APPEAR}
              className={clsx(
                'fixed top-[8vh] left-1/2 z-50 flex max-h-[84vh] w-[calc(100vw-1.5rem)] -translate-x-1/2 flex-col rounded-lg border border-line bg-raised outline-none',
                props.wide ? 'max-w-3xl' : 'max-w-lg',
              )}
            >
              <header className="flex shrink-0 items-start gap-4 pt-4 pr-3 pb-3 pl-5">
                <div className="min-w-0 flex-1">
                  <Dialog.Title className="text-base font-semibold">{props.title}</Dialog.Title>
                  {props.description && <Dialog.Description className="text-muted">{props.description}</Dialog.Description>}
                </div>
                <Dialog.Close aria-label={t.close} className="grid size-7 shrink-0 place-items-center rounded text-muted hover:bg-surface hover:text-text pointer-coarse:size-9">
                  <X size={15} aria-hidden />
                </Dialog.Close>
              </header>
              {props.children}
            </m.div>
          </DialogBody>
        </Motion>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
