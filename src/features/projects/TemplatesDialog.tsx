import { useState } from 'react';
import { loadTemplate, TEMPLATES, type Template } from '@/core/templates/catalog';
import { openDialog, useDialogs } from '@/state/dialogs';
import { errorMessage, notify } from '@/state/notices';
import { createAndOpen } from '@/state/workspace';
import { SearchField } from '@/ui/controls';
import { Modal } from '@/ui/Modal';
import { t } from '@/ui/strings';
import { MODES } from './modes';

export function TemplatesDialog() {
  const open = useDialogs((s) => s.open === 'templates');
  return (
    <Modal open={open} onClose={() => openDialog(null)} title={t.templates.title} description={t.templates.description} wide>
      <Gallery />
    </Modal>
  );
}

function Gallery() {
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = TEMPLATES.filter(({ name, description, mode }) => {
    const text = `${name} ${description} ${t.projects.modes[mode]}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });

  const choose = async (template: Template) => {
    setLoading(true);
    try {
      const seed = await loadTemplate(template).catch(() => {
        throw new Error(t.templates.failed);
      });
      await createAndOpen(seed);
      openDialog(null);
    } catch (error) {
      notify(errorMessage(error), 'error');
      setLoading(false);
    }
  };

  return (
    <>
      <div className="px-5 pb-3">
        <SearchField label={t.templates.search} value={search} onChange={setSearch} autoFocus />
      </div>
      <div className="min-h-0 overflow-y-auto border-t border-line px-3 pb-4" aria-busy={loading}>
        {!matches.length && <p className="px-2 pt-4 text-muted">{t.templates.noMatches}</p>}
        {MODES.map(({ id, icon: Icon }) => {
          const group = matches.filter((template) => template.mode === id);
          if (!group.length) return null;
          return (
            <section key={id} aria-labelledby={`templates-${id}`} className="pt-4">
              <h3 id={`templates-${id}`} className="flex items-center gap-2 px-2 pb-1 font-semibold">
                <Icon size={14} strokeWidth={1.75} aria-hidden className="text-muted" />
                {t.projects.modes[id]}
              </h3>
              <ul className="grid sm:grid-cols-2">
                {group.map((template) => (
                  <li key={template.id}>
                    <button type="button" disabled={loading} onClick={() => void choose(template)} className="h-full w-full rounded px-2 py-1.5 text-left hover:bg-selection hover:[--c-muted:var(--c-text)]">
                      <span className="block font-medium">{template.name}</span>
                      <span className="block text-xs text-muted">{template.description}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}
