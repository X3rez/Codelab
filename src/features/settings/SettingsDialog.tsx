import clsx from 'clsx';
import { useId, useState, type ReactNode } from 'react';
import { THEMES, type Theme } from '@/core/themes/themes';
import { openDialog, useDialogs } from '@/state/dialogs';
import { useLayout } from '@/state/layout';
import { FONT_FAMILIES, useSettings } from '@/state/settings';
import { Button, ConfirmDialog, FIELD } from '@/ui/controls';
import { Modal } from '@/ui/Modal';
import { t } from '@/ui/strings';

const text = t.settings;
const TAB_SIZES = [2, 4, 8];
const RUN_TIMES = [5, 10, 30, 60, 300, 0];

export function SettingsDialog() {
  const open = useDialogs((s) => s.open === 'settings');
  return (
    <Modal open={open} onClose={() => openDialog(null)} title={text.title} description={text.description}>
      <Form />
    </Modal>
  );
}

function Form() {
  const settings = useSettings();
  const { update } = settings;
  const layout = useLayout();
  const [resetting, setResetting] = useState(false);

  return (
    <>
      <div className="min-h-0 overflow-y-auto border-t border-line px-5 pb-5">
        <Section title={text.sections.appearance}>
          <fieldset className="py-1.5">
            <legend className="pb-2">{text.theme}</legend>
            <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 sm:grid-cols-3">
              {THEMES.map((theme) => (
                <ThemeOption key={theme.id} theme={theme} checked={theme.id === settings.theme} onSelect={() => update({ theme: theme.id })} />
              ))}
            </div>
          </fieldset>
          <Toggle label={text.animations} hint={text.animationsHint} checked={settings.animations} onChange={(animations) => update({ animations })} />
        </Section>

        <Section title={text.sections.editor}>
          <Choice label={text.fontFamily} value={settings.fontFamily} options={FONT_FAMILIES.map((id) => [id, id])} onChange={(fontFamily) => update({ fontFamily })} />
          <Row label={text.fontSize}>
            {(id) => (
              <span className="flex items-center gap-3">
                <input id={id} type="range" min={10} max={28} value={settings.fontSize} aria-valuetext={text.pixels(settings.fontSize)} onChange={(event) => update({ fontSize: Number(event.target.value) })} className="w-32 accent-accent" />
                <span className="w-9 text-right tabular-nums">{text.pixels(settings.fontSize)}</span>
              </span>
            )}
          </Row>
          <pre aria-hidden className="my-1.5 overflow-hidden rounded border border-line bg-bg px-3 py-2 font-mono leading-[1.6]" style={{ fontSize: settings.fontSize }}>
            {'const sum = (a, b) => a + b; // 0O 1lI'}
          </pre>
          <Choice label={text.tabSize} hint={text.tabSizeHint} value={settings.tabSize} options={TAB_SIZES.map((size) => [size, text.spaces(size)])} onChange={(tabSize) => update({ tabSize })} />
          <Toggle label={text.wordWrap} checked={settings.wordWrap} onChange={(wordWrap) => update({ wordWrap })} />
          <Toggle label={text.minimap} checked={settings.minimap} onChange={(minimap) => update({ minimap })} />
          <Toggle label={text.suggestions} checked={settings.suggestions} onChange={(suggestions) => update({ suggestions })} />
        </Section>

        <Section title={text.sections.running}>
          <Toggle label={text.autoSave} hint={text.autoSaveHint} checked={settings.autoSave} onChange={(autoSave) => update({ autoSave })} />
          <Toggle label={text.autoRun} hint={text.autoRunHint} checked={settings.autoRun} onChange={(autoRun) => update({ autoRun })} />
          <Toggle label={text.blockOnTypeErrors} hint={text.blockOnTypeErrorsHint} checked={settings.blockOnTypeErrors} onChange={(blockOnTypeErrors) => update({ blockOnTypeErrors })} />
          <Choice label={text.maxSeconds} hint={text.maxSecondsHint} value={settings.maxSeconds} options={RUN_TIMES.map((seconds) => [seconds, text.seconds(seconds)])} onChange={(maxSeconds) => update({ maxSeconds })} />
        </Section>

        {/* On a phone there is one panel at a time, so these would do nothing. */}
        <Section title={text.sections.layout} className="max-md:hidden">
          <Choice label={text.output} value={layout.output} options={[['right', text.outputs.right], ['bottom', text.outputs.bottom]]} onChange={(output) => layout.set({ output })} />
          <Toggle label={text.sidebar} checked={layout.sidebar} onChange={(sidebar) => layout.set({ sidebar })} />
          <Toggle label={text.preview} checked={layout.preview} onChange={(preview) => layout.set({ preview })} />
        </Section>

        <Button className="mt-5" onClick={() => setResetting(true)}>
          {text.reset}
        </Button>
      </div>
      <ConfirmDialog
        open={resetting}
        title={text.resetTitle}
        description={text.resetText}
        action={text.reset}
        onClose={() => setResetting(false)}
        onConfirm={() => {
          settings.reset();
          layout.reset();
        }}
      />
    </>
  );
}

const Section = ({ title, className, children }: { title: string; className?: string; children: ReactNode }) => (
  <section className={clsx('pt-5', className)}>
    <h3 className="pb-1 text-sm font-semibold">{title}</h3>
    {children}
  </section>
);

function Row({ label, hint, children }: { label: string; hint?: string; children(id: string, hintId?: string): ReactNode }) {
  const id = useId();
  const hintId = hint && `${id}-hint`;
  return (
    <div className="flex min-h-9 items-center justify-between gap-6 py-1.5">
      <div className="min-w-0">
        <label htmlFor={id}>{label}</label>
        {hint && (
          <p id={hintId} className="text-xs text-muted">
            {hint}
          </p>
        )}
      </div>
      <div className="shrink-0">{children(id, hintId)}</div>
    </div>
  );
}

const Toggle = ({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange(checked: boolean): void }) => (
  <Row label={label} hint={hint}>
    {(id, hintId) => <input id={id} type="checkbox" role="switch" aria-describedby={hintId} checked={checked} onChange={(event) => onChange(event.target.checked)} className="switch" />}
  </Row>
);

function Choice<T extends string | number>({ label, hint, value, options, onChange }: { label: string; hint?: string; value: T; options: readonly (readonly [T, string])[]; onChange(value: T): void }) {
  return (
    <Row label={label} hint={hint}>
      {(id, hintId) => (
        <select
          id={id}
          aria-describedby={hintId}
          value={value}
          onChange={(event) => {
            const chosen = options.find(([option]) => String(option) === event.target.value);
            if (chosen) onChange(chosen[0]);
          }}
          className={clsx(FIELD, 'w-40 max-sm:w-32')}
        >
          {options.map(([option, name]) => (
            <option key={option} value={option}>
              {name}
            </option>
          ))}
        </select>
      )}
    </Row>
  );
}

/** A line of code in the theme's own colors says more than its name. */
function ThemeOption({ theme, checked, onSelect }: { theme: Theme; checked: boolean; onSelect(): void }) {
  const { ui, syntax } = theme;
  return (
    <label className="relative block cursor-pointer">
      <input type="radio" name="theme" checked={checked} onChange={onSelect} className="peer sr-only" />
      <span
        aria-hidden
        className="block truncate rounded border border-line px-2 py-2.5 font-mono text-xs outline-offset-2 peer-checked:outline-2 peer-checked:outline-accent peer-focus-visible:outline-2 peer-focus-visible:outline-text"
        style={{ background: ui.bg, color: ui.text }}
      >
        <span style={{ color: syntax.keyword }}>let</span> x = <span style={{ color: syntax.string }}>'hi'</span>
      </span>
      <span className={clsx('mt-1 block text-xs', checked ? 'text-text' : 'text-muted')}>{theme.label}</span>
    </label>
  );
}
