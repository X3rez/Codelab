export interface Searchable {
  label: string;
  /** Other words people may type to find it. */
  keywords?: string;
}

/** Best match first: labels that start with the search, then words that do, then anything that contains it. */
function rank({ label, keywords = '' }: Searchable, words: readonly string[]): number {
  const name = label.toLowerCase();
  const text = `${name} ${keywords.toLowerCase()}`;
  if (!words.every((word) => text.includes(word))) return 0;
  if (name.startsWith(words.join(' '))) return 3;
  return words.every((word) => ` ${name}`.includes(` ${word}`)) ? 2 : 1;
}

export function search<T extends Searchable>(items: readonly T[], query: string): T[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [...items];
  return items
    .map((item) => ({ item, score: rank(item, words) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ item }) => item);
}
