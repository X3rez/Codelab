export const SNIPPET_CATEGORIES = ['Strings', 'Arrays', 'Objects', 'Numbers', 'Dates', 'Functions', 'Promises', 'TypeScript', 'DOM', 'CSS'] as const;
export type SnippetCategory = (typeof SNIPPET_CATEGORIES)[number];

export const SNIPPET_LANGUAGES = ['javascript', 'typescript', 'html', 'css', 'json', 'markdown'] as const;
export type SnippetLanguage = (typeof SNIPPET_LANGUAGES)[number];

export interface Snippet {
  id: string;
  name: string;
  description: string;
  code: string;
  language: SnippetLanguage;
  category: SnippetCategory;
}

/** Whether a snippet makes sense in a file. JavaScript is also valid in TypeScript files. */
export function fitsIn(snippet: SnippetLanguage, file: string | undefined): boolean {
  return snippet === file || (snippet === 'javascript' && file === 'typescript');
}

export function searchSnippets(snippets: readonly Snippet[], query: string): Snippet[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return snippets.filter((snippet) => {
    const text = `${snippet.name} ${snippet.description} ${snippet.category} ${snippet.language} ${snippet.code}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}
