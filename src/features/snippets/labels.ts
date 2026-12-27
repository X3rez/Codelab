import type { SnippetLanguage } from '@/core/snippets/types';

const LABELS: Record<SnippetLanguage, string> = { javascript: 'JavaScript', typescript: 'TypeScript', html: 'HTML', css: 'CSS', json: 'JSON', markdown: 'Markdown' };
export const languageLabel = (language: SnippetLanguage): string => LABELS[language];
