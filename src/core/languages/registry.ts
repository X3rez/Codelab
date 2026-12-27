/** What the interface knows about a language. The README explains the steps to add another one. */
export interface LanguageDefinition {
  id: string;
  label: string;
  extensions: readonly string[];
  monacoId: string;
  prettierParser?: string;
  /** Whether Run can start from a file of this language. */
  runnable?: boolean;
}

const definitions = new Map<string, LanguageDefinition>();
const byExtension = new Map<string, LanguageDefinition>();

export function registerLanguage(definition: LanguageDefinition): void {
  definitions.set(definition.id, definition);
  for (const extension of definition.extensions) byExtension.set(extension, definition);
}

registerLanguage({ id: 'javascript', label: 'JavaScript', extensions: ['js'], monacoId: 'javascript', prettierParser: 'babel', runnable: true });
registerLanguage({ id: 'typescript', label: 'TypeScript', extensions: ['ts'], monacoId: 'typescript', prettierParser: 'typescript', runnable: true });
registerLanguage({ id: 'html', label: 'HTML', extensions: ['html'], monacoId: 'html', prettierParser: 'html' });
registerLanguage({ id: 'css', label: 'CSS', extensions: ['css'], monacoId: 'css', prettierParser: 'css' });
registerLanguage({ id: 'json', label: 'JSON', extensions: ['json'], monacoId: 'json', prettierParser: 'json' });
registerLanguage({ id: 'markdown', label: 'Markdown', extensions: ['md'], monacoId: 'markdown', prettierParser: 'markdown' });

export function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
}

export function languageOf(name: string): LanguageDefinition | undefined {
  return byExtension.get(extensionOf(name));
}

export const languages = (): LanguageDefinition[] => [...definitions.values()];

export const supportedExtensions = (): string[] => [...byExtension.keys()];

export const isRunnable = (name: string): boolean => languageOf(name)?.runnable === true;
