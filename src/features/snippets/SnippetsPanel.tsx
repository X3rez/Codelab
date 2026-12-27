import clsx from 'clsx';
import { Check, ChevronRight, Copy, CornerDownLeft, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { languageOf } from '@/core/languages/registry';
import { fitsIn, searchSnippets, SNIPPET_CATEGORIES, SNIPPET_LANGUAGES, type Snippet, type SnippetCategory, type SnippetLanguage } from '@/core/snippets/types';
import { getEngine } from '@/state/actions';
import { useLayout } from '@/state/layout';
import { errorMessage, notify } from '@/state/notices';
import { allSnippets, deleteSnippet, isCustom, loadSnippets, saveSnippet, toggleFavorite, useSnippets } from '@/state/snippets';
import { useWorkspace } from '@/state/workspace';
import { ConfirmDialog, FIELD, IconButton, SearchField } from '@/ui/controls';
import { t } from '@/ui/strings';
import { ErrorBoundary } from '@/ui/ErrorBoundary';
import { languageLabel } from './labels';
import type { SnippetDraft } from './SnippetForm';

const SnippetForm = lazy(() => import('./SnippetForm'));

type Scope = 'all' | 'favorites' | 'mine' | SnippetCategory;

const fail = (error: unknown) => notify(errorMessage(error), 'error');

function useActiveLanguage(): string | undefined {
  return useWorkspace((s) => {
    const active = s.project?.activeId ? s.project.nodes[s.project.activeId] : undefined;
    return active && languageOf(active.name)?.id;
  });
}

export function SnippetsPanel() {
  const { custom, favorites } = useSnippets();
  const language = useActiveLanguage();
  const [search, setSearch] = useState('');
  const [scope, setScope] = useState<Scope>('all');
  const [draft, setDraft] = useState<SnippetDraft | null>(null);
  const [deleting, setDeleting] = useState<Snippet | null>(null);

  useEffect(() => void loadSnippets().catch(fail), []);

  const visible = useMemo(() => {
    const scoped = allSnippets(custom).filter((snippet) => {
      if (scope === 'all') return true;
      if (scope === 'favorites') return favorites.includes(snippet.id);
      return scope === 'mine' ? isCustom(snippet) : snippet.category === scope;
    });
    return searchSnippets(scoped, search);
  }, [custom, favorites, scope, search]);

  const startNew = () => {
    const known = SNIPPET_LANGUAGES.find((id) => id === language) ?? 'javascript';
    const category: SnippetCategory = scope !== 'all' && scope !== 'favorites' && scope !== 'mine' ? scope : known === 'css' ? 'CSS' : known === 'typescript' ? 'TypeScript' : 'Functions';
    setDraft({ name: '', description: '', category, language: known as SnippetLanguage, code: getEngine()?.selection() ?? '' });
  };
  const empty = search.trim() ? t.snippets.noMatches : scope === 'favorites' ? t.snippets.noFavorites : scope === 'mine' ? t.snippets.empty : t.snippets.noMatches;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 flex-col gap-1.5 border-b border-line p-2">
        <SearchField label={t.snippets.search} value={search} onChange={setSearch} className="h-7!" />
        <div className="flex gap-1">
          <select aria-label={t.snippets.category} value={scope} onChange={(event) => setScope(event.target.value as Scope)} className={clsx(FIELD, 'h-7! flex-1')}>
            <option value="all">{t.snippets.all}</option>
            <option value="favorites">{t.snippets.favorites}</option>
            <option value="mine">{t.snippets.mine}</option>
            <hr />
            {SNIPPET_CATEGORIES.map((category) => (
              <option key={category}>{category}</option>
            ))}
          </select>
          <IconButton icon={Plus} label={t.snippets.new} onClick={startNew} />
        </div>
      </div>
      <ul aria-label={t.snippets.title} className="min-h-0 flex-1 overflow-y-auto py-1">
        {!visible.length && <li className="px-3 py-2 text-muted">{empty}</li>}
        {visible.map((snippet) => (
          <Item key={snippet.id} snippet={snippet} favorite={favorites.includes(snippet.id)} language={language} onEdit={() => setDraft(snippet)} onDelete={() => setDeleting(snippet)} />
        ))}
      </ul>
      {draft && (
        <ErrorBoundary fallback={<p role="alert" className="p-3 text-error">{t.snippets.formFailed}</p>}>
          <Suspense fallback={null}>
            <SnippetForm draft={draft} onClose={() => setDraft(null)} onSave={(snippet) => saveSnippet(snippet).then(() => setDraft(null), fail)} />
          </Suspense>
        </ErrorBoundary>
      )}
      <ConfirmDialog
        open={deleting !== null}
        title={t.snippets.deleteTitle(deleting?.name ?? '')}
        description={t.snippets.deleteText}
        action={t.snippets.delete}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && void deleteSnippet(deleting.id).catch(fail)}
      />
    </div>
  );
}

function Item({ snippet, favorite, language, onEdit, onDelete }: { snippet: Snippet; favorite: boolean; language: string | undefined; onEdit(): void; onDelete(): void }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const readOnly = useWorkspace((s) => s.readOnly);
  const fits = fitsIn(snippet.language, language);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(snippet.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      notify(t.console.copyFailed, 'error');
    }
  };
  const insert = () => {
    useLayout.getState().set({ mobileView: 'editor' });
    if (getEngine()?.insert(snippet.code)) notify(t.snippets.inserted(snippet.name));
  };

  return (
    <li className="border-b border-line/60 last:border-0">
      <div className="flex items-start pr-1 hover:bg-raised/60">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-w-0 flex-1 items-start gap-1 py-1.5 pl-2 text-left">
          <ChevronRight size={13} aria-hidden className={clsx('mt-[3.5px] shrink-0 text-muted transition-transform duration-100', open && 'rotate-90')} />
          <span className="min-w-0">
            <span className="block truncate font-medium">{snippet.name}</span>
            <span className="block text-xs text-muted">{snippet.description || snippet.category}</span>
          </span>
        </button>
        <IconButton
          icon={Star}
          size={14}
          active={favorite}
          className={clsx('mt-1', favorite && '[&>svg]:fill-current')}
          label={favorite ? t.snippets.unfavorite : t.snippets.favorite}
          onClick={() => toggleFavorite(snippet.id)}
        />
      </div>
      {open && (
        <div className="px-2 pb-2">
          <pre tabIndex={0} className="max-h-64 overflow-auto rounded border border-line bg-bg p-2 font-mono text-xs [font-variant-ligatures:none]">{snippet.code}</pre>
          <div className="flex items-center pt-1">
            {/* aria-disabled keeps the tooltip that explains why it cannot be inserted. */}
            <IconButton
              icon={CornerDownLeft}
              label={fits ? t.snippets.insert : t.snippets.cannotInsert(snippet.language === 'javascript' ? 'JavaScript or TypeScript' : languageLabel(snippet.language))}
              aria-disabled={!fits || readOnly}
              className="aria-disabled:opacity-40"
              onClick={() => fits && !readOnly && insert()}
            />
            <IconButton icon={copied ? Check : Copy} label={copied ? t.console.copied : t.snippets.copy} onClick={() => void copy()} />
            {isCustom(snippet) && (
              <>
                <IconButton icon={Pencil} label={t.snippets.edit} onClick={onEdit} />
                <IconButton icon={Trash2} label={t.snippets.delete} onClick={onDelete} />
              </>
            )}
            <span className="ml-auto pr-1 text-xs text-muted">{languageLabel(snippet.language)}</span>
          </div>
        </div>
      )}
    </li>
  );
}
