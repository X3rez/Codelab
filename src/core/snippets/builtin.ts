import type { Snippet, SnippetCategory, SnippetLanguage } from './types';

const define = (category: SnippetCategory, language: SnippetLanguage, items: [id: string, name: string, description: string, code: string][]): Snippet[] =>
  items.map(([id, name, description, code]) => ({ id: `builtin:${id}`, name, description, code: `${code.trim()}\n`, category, language }));

export const BUILTIN_SNIPPETS: readonly Snippet[] = [
  ...define('Strings', 'javascript', [
    ['capitalize', 'Capitalize', 'Uppercase the first letter.', `const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);`],
    ['slugify', 'Slug from text', 'Turn a title into a URL-friendly name.', `
const slugify = (text) =>
  text
    .normalize('NFD')
    .replace(/\\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');`],
    ['truncate', 'Truncate', 'Shorten text and add an ellipsis.', `
const truncate = (text, max) => (text.length > max ? \`\${text.slice(0, max - 1).trimEnd()}…\` : text);`],
    ['template', 'Fill a template', 'Replace {name} placeholders with values.', `
const fill = (template, values) =>
  template.replace(/\\{(\\w+)\\}/g, (match, key) => values[key] ?? match);`],
  ]),
  ...define('Arrays', 'javascript', [
    ['unique', 'Remove duplicates', 'Keep each value once.', `const unique = (items) => [...new Set(items)];`],
    ['chunk', 'Split into chunks', 'Divide an array into groups of a given size.', `
const chunk = (items, size) =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, i) =>
    items.slice(i * size, (i + 1) * size),
  );`],
    ['sort-by', 'Sort by property', 'Sort a copy by any computed value.', `
const sortBy = (items, getValue) =>
  items.toSorted((a, b) => {
    const [x, y] = [getValue(a), getValue(b)];
    return x < y ? -1 : x > y ? 1 : 0;
  });`],
    ['range', 'Range of numbers', 'List the numbers from start up to end.', `
const range = (start, end, step = 1) =>
  Array.from({ length: Math.max(0, Math.ceil((end - start) / step)) }, (_, i) => start + i * step);`],
    ['shuffle', 'Shuffle', 'Random order, every order equally likely.', `
function shuffle(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}`],
  ]),
  ...define('Objects', 'javascript', [
    ['pick', 'Pick properties', 'Copy only the listed properties.', `
const pick = (object, keys) =>
  Object.fromEntries(keys.filter((key) => key in object).map((key) => [key, object[key]]));`],
    ['omit', 'Omit properties', 'Copy everything except the listed properties.', `
const omit = (object, keys) =>
  Object.fromEntries(Object.entries(object).filter(([key]) => !keys.includes(key)));`],
    ['map-values', 'Transform values', 'Apply a function to every value.', `
const mapValues = (object, transform) =>
  Object.fromEntries(Object.entries(object).map(([key, value]) => [key, transform(value, key)]));`],
    ['deep-clone', 'Deep copy', 'Copy nested objects, dates, maps and sets.', `const copy = structuredClone(original);`],
  ]),
  ...define('Numbers', 'javascript', [
    ['clamp', 'Clamp', 'Keep a number between two limits.', `const clamp = (value, min, max) => Math.min(Math.max(value, min), max);`],
    ['random-int', 'Random integer', 'Both limits included.', `
const randomInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;`],
    ['currency', 'Format currency', 'Uses the rules of each language.', `
const formatCurrency = (amount, currency = 'USD', locale = 'en-US') =>
  new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount);`],
    ['average', 'Average', 'Mean of a list, or 0 when it is empty.', `
const average = (numbers) =>
  numbers.length ? numbers.reduce((total, n) => total + n, 0) / numbers.length : 0;`],
  ]),
  ...define('Dates', 'javascript', [
    ['format-date', 'Format a date', 'Readable date in any language.', `
const formatDate = (date, locale = 'en-US') =>
  new Intl.DateTimeFormat(locale, { dateStyle: 'long' }).format(date);`],
    ['add-days', 'Add days', 'Returns a new date.', `
function addDays(date, days) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}`],
    ['days-between', 'Days between dates', 'Whole calendar days, safe with clock changes.', `
function daysBetween(start, end) {
  const day = (date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return (day(end) - day(start)) / 86_400_000;
}`],
    ['relative-time', 'Relative time', '"in 3 days", "yesterday".', `
const relativeDays = (days, locale = 'en') =>
  new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(days, 'day');`],
  ]),
  ...define('Functions', 'javascript', [
    ['debounce', 'Debounce', 'Wait until calls stop before running.', `
function debounce(callback, delay = 300) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => callback(...args), delay);
  };
}`],
    ['throttle', 'Throttle', 'Run at most once per interval.', `
function throttle(callback, interval = 200) {
  let last = -Infinity;
  return (...args) => {
    const now = performance.now();
    if (now - last < interval) return;
    last = now;
    callback(...args);
  };
}`],
    ['memoize', 'Memoize', 'Remember results by argument.', `
function memoize(callback) {
  const cache = new Map();
  return (key) => {
    if (!cache.has(key)) cache.set(key, callback(key));
    return cache.get(key);
  };
}`],
    ['pipe', 'Pipe', 'Pass a value through several functions.', `
const pipe =
  (...steps) =>
  (input) =>
    steps.reduce((value, step) => step(value), input);`],
  ]),
  ...define('Promises', 'javascript', [
    ['wait', 'Wait', 'Pause an async function.', `const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));`],
    ['retry', 'Retry', 'Try again with growing pauses.', `
async function retry(task, { attempts = 3, delay = 200 } = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await task();
    } catch (error) {
      if (attempt >= attempts) throw error;
      await new Promise((resolve) => setTimeout(resolve, delay * 2 ** (attempt - 1)));
    }
  }
}`],
    ['timeout', 'Time limit', 'Reject when a promise takes too long.', `
function withTimeout(promise, ms) {
  let timer;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(\`Took longer than \${ms} ms\`)), ms);
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}`],
    ['fetch-json', 'Fetch JSON', 'Request data and check the response. Needs network access.', `
async function fetchJson(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) throw new Error(\`Request failed: \${response.status}\`);
  return response.json();
}`],
  ]),
  ...define('TypeScript', 'typescript', [
    ['result-type', 'Result type', 'Success or failure without exceptions.', `
type Result<T, E = Error> = { ok: true; value: T } | { ok: false; error: E };`],
    ['type-guard', 'Type guard', 'Check unknown data and get its type.', `
function hasKey<K extends string>(value: unknown, key: K): value is Record<K, unknown> {
  return typeof value === 'object' && value !== null && key in value;
}`],
    ['assert-never', 'Exhaustive check', 'Compile error when a case is missing.', `
function assertNever(value: never): never {
  throw new Error(\`Unexpected value: \${String(value)}\`);
}`],
    ['deep-readonly', 'Deep readonly', 'Make nested properties read-only.', `
type DeepReadonly<T> = T extends (...args: never[]) => unknown
  ? T
  : { readonly [K in keyof T]: DeepReadonly<T[K]> };`],
    ['group-by', 'Typed group by', 'Group items and keep their type.', `
function groupBy<T, K extends PropertyKey>(items: readonly T[], getKey: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const key = getKey(item);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return groups;
}`],
  ]),
  ...define('DOM', 'javascript', [
    ['create-element', 'Create element', 'Element with properties and children.', `
function createElement(tag, properties = {}, ...children) {
  const element = Object.assign(document.createElement(tag), properties);
  element.append(...children);
  return element;
}`],
    ['delegate', 'Delegate events', 'One listener for current and future items.', `
function delegate(root, type, selector, handler) {
  root.addEventListener(type, (event) => {
    const target = event.target.closest(selector);
    if (target && root.contains(target)) handler(event, target);
  });
}`],
    ['form-data', 'Read a form', 'Get its values as an object on submit.', `
document.querySelector('form').addEventListener('submit', (event) => {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(event.currentTarget));
  console.log(values);
});`],
    ['on-visible', 'Run when visible', 'React when an element enters the screen.', `
function onVisible(element, callback) {
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    callback(element);
  });
  observer.observe(element);
}`],
  ]),
  ...define('CSS', 'css', [
    ['center', 'Center content', 'Both directions, with grid.', `
.center {
  display: grid;
  place-items: center;
  min-height: 100vh;
}`],
    ['auto-grid', 'Automatic columns', 'As many columns as fit, no media queries.', `
.auto-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
  gap: 1rem;
}`],
    ['line-clamp', 'Limit lines', 'Cut text after three lines.', `
.line-clamp {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  overflow: hidden;
}`],
    ['visually-hidden', 'Visually hidden', 'Hide from view, keep for screen readers.', `
.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}`],
    ['fluid-type', 'Fluid type', 'Text that grows with the screen, with limits.', `
.fluid-title {
  font-size: clamp(1.75rem, 1.25rem + 2.5vw, 3.25rem);
  line-height: 1.1;
}`],
  ]),
];
