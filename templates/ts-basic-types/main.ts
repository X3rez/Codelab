let title: string = 'TypeScript';
const version: number = 5.9;
const isTyped: boolean = true;

// TypeScript infers most types, so annotations are often optional.
let count = 1;
count += 1;

const tags: string[] = ['typed', 'compiled'];
const point: [x: number, y: number] = [10, 20];

// unknown accepts anything, but must be checked before use.
const input: unknown = JSON.parse('{ "id": 1 }');
if (typeof input === 'object' && input !== null && 'id' in input) {
  console.log('id is', input.id);
}

function describe(value: string | null): string {
  return value ?? 'nothing';
}

// "as const" keeps the exact values as types.
const sizes = ['small', 'medium', 'large'] as const;
type Size = (typeof sizes)[number];
const size: Size = 'medium';

console.log(title, version, isTyped, count);
console.log(tags, point, size, describe(null));

// Remove the slashes to see a type error in the Problems tab:
// title = 42;
