import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { BUILTIN_SNIPPETS } from '@/core/snippets/builtin';
import type { Snippet } from '@/core/snippets/types';
import { preferences } from '@/core/storage/preferences';
import { snippetRepository } from './workspace';

interface SnippetStore {
  custom: Snippet[];
  favorites: string[];
}

export const useSnippets = create<SnippetStore>()(
  persist((): SnippetStore => ({ custom: [], favorites: [] }), {
    name: 'codelab:snippets',
    version: 1,
    storage: createJSONStorage(() => preferences),
    partialize: ({ favorites }) => ({ favorites }),
  }),
);

export const isCustom = (snippet: Snippet): boolean => !snippet.id.startsWith('builtin:');
export const allSnippets = (custom: readonly Snippet[]): Snippet[] => [...custom, ...BUILTIN_SNIPPETS];

const byName = (a: Snippet, b: Snippet) => a.name.localeCompare(b.name);

/** Reads the user's snippets again, so ones saved in another tab show up too. */
export async function loadSnippets(): Promise<void> {
  useSnippets.setState({ custom: (await snippetRepository.list()).sort(byName) });
}

export async function saveSnippet(input: Omit<Snippet, 'id'> & { id?: string }): Promise<void> {
  const snippet: Snippet = { ...input, id: input.id ?? crypto.randomUUID() };
  await snippetRepository.save(snippet);
  useSnippets.setState(({ custom }) => ({ custom: [...custom.filter(({ id }) => id !== snippet.id), snippet].sort(byName) }));
}

export async function deleteSnippet(id: string): Promise<void> {
  await snippetRepository.delete(id);
  useSnippets.setState(({ custom, favorites }) => ({ custom: custom.filter((s) => s.id !== id), favorites: favorites.filter((f) => f !== id) }));
}

export function toggleFavorite(id: string): void {
  useSnippets.setState(({ favorites }) => ({ favorites: favorites.includes(id) ? favorites.filter((f) => f !== id) : [...favorites, id] }));
}
