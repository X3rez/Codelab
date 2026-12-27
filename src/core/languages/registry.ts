/**
 * Everything CodeLab knows about a language lives in one definition.
 * `script` tells the toolchain how to turn a file into runnable JavaScript;
 * languages without it can be edited but not executed.
 */
export interface LanguageDefinition {
  id: string;
  label: string;
  extensions: readonly string[];
  monacoId: string;
  prettierParser?: string;
  /** Names a compiler registered in the toolchain worker (see `toolchain/compilers.ts`). */
  compiler?: string;
}

const definitions = new Map<string, LanguageDefinition>();
const byExtension = new Map<string, LanguageDefinition>();

export function registerLanguage(definition: LanguageDefinition): void {
  definitions.set(definition.id, definition);
  for (const extension of definition.extensions) byExtension.set(extension, definition);
}

registerLanguage({ id: 'javascript', label: 'JavaScript', extensions: ['js'], monacoId: 'javascript', prettierParser: 'babel', compiler: 'javascript' });
registerLanguage({ id: 'typescript', label: 'TypeScript', extensions: ['ts'], monacoId: 'typescript', prettierParser: 'typescript', compiler: 'typescript' });
registerLanguage({ id: 'html', label: 'HTML', extensions: ['html'], monacoId: 'html', prettierParser: 'html' });
registerLanguage({ id: 'css', label: 'CSS', extensions: ['css'], monacoId: 'css', prettierParser: 'css' });
registerLanguage({ id: 'json', label: 'JSON', extensions: ['json'], monacoId: 'json', prettierParser: 'json', compiler: 'json' });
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

/** Files that can be the starting point of a run. */
export const isRunnable = (name: string): boolean => ['js', 'ts'].includes(extensionOf(name));
