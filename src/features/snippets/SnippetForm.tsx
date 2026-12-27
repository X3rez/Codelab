import { useState, type ReactNode } from 'react';
import { SNIPPET_CATEGORIES, SNIPPET_LANGUAGES, type Snippet, type SnippetCategory, type SnippetLanguage } from '@/core/snippets/types';
import { Button, FIELD } from '@/ui/controls';
import { Modal } from '@/ui/Modal';
import { t } from '@/ui/strings';
import { languageLabel } from './labels';

export type SnippetDraft = Omit<Snippet, 'id'> & { id?: string };

const text = t.snippets.form;

export default function SnippetForm({ draft, onSave, onClose }: { draft: SnippetDraft; onSave(snippet: SnippetDraft): void; onClose(): void }) {
  const [values, setValues] = useState(draft);
  const [tried, setTried] = useState(false);
  const change = (changes: Partial<SnippetDraft>) => setValues((current) => ({ ...current, ...changes }));
  const valid = Boolean(values.name.trim() && values.code.trim());

  return (
    <Modal open onClose={onClose} title={draft.id ? text.edit : text.create}>
      <form
        className="flex min-h-0 flex-col gap-3 overflow-y-auto px-5 pb-5"
        onSubmit={(event) => {
          event.preventDefault();
          setTried(true);
          if (valid) onSave({ ...values, name: values.name.trim(), description: values.description.trim() });
        }}
      >
        <Field label={text.name}>
          <input autoFocus value={values.name} maxLength={60} onChange={(event) => change({ name: event.target.value })} className={FIELD} />
        </Field>
        <Field label={text.description}>
          <input value={values.description} maxLength={120} onChange={(event) => change({ description: event.target.value })} className={FIELD} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={text.category}>
            <select value={values.category} onChange={(event) => change({ category: event.target.value as SnippetCategory })} className={FIELD}>
              {SNIPPET_CATEGORIES.map((category) => (
                <option key={category}>{category}</option>
              ))}
            </select>
          </Field>
          <Field label={text.language}>
            <select value={values.language} onChange={(event) => change({ language: event.target.value as SnippetLanguage })} className={FIELD}>
              {SNIPPET_LANGUAGES.map((language) => (
                <option key={language} value={language}>
                  {languageLabel(language)}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label={text.code}>
          <textarea value={values.code} rows={9} maxLength={50_000} spellCheck={false} onChange={(event) => change({ code: event.target.value })} className="rounded border border-line bg-bg p-2 font-mono text-xs text-text" />
        </Field>
        {tried && !valid && (
          <p role="alert" className="text-error">
            {text.required}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>{t.cancel}</Button>
          <Button type="submit" variant="primary">
            {text.save}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="grid gap-1">
    <span className="text-xs text-muted">{label}</span>
    {children}
  </label>
);
