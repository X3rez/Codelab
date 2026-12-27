import clsx from 'clsx';
import { X } from 'lucide-react';
import { Motion } from '@/ui/Motion';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { useNotices } from '@/state/notices';
import { t } from '@/ui/strings';

export function Notices() {
  const { notices, dismiss } = useNotices();
  return (
    <div aria-live="polite" className="pointer-events-none fixed right-3 bottom-9 z-50 flex w-80 max-w-[calc(100vw-1.5rem)] flex-col gap-2 max-md:bottom-17">
      <Motion>
        <AnimatePresence initial={false}>
          {notices.map(({ id, kind, message }) => (
            <m.div
              key={id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              role={kind === 'error' ? 'alert' : 'status'}
              className={clsx('pointer-events-auto flex items-start gap-2 rounded-md border bg-raised py-2 pr-1.5 pl-3', kind === 'error' ? 'border-error' : 'border-line')}
            >
              <p className="min-w-0 flex-1 break-words">{message}</p>
              <button type="button" aria-label={t.close} className="rounded p-1 text-muted hover:text-text" onClick={() => dismiss(id)}>
                <X size={13} aria-hidden />
              </button>
            </m.div>
          ))}
        </AnimatePresence>
      </Motion>
    </div>
  );
}
