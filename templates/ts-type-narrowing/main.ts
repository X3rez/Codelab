function double(value: string | number): string | number {
  if (typeof value === 'number') return value * 2;
  return value.repeat(2);
}
console.log(double(4), double('ha'));

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}
console.log(toDate('2026-01-15').getUTCFullYear());

type Fish = { swim(): string };
type Bird = { fly(): string };
const move = (animal: Fish | Bird) =>
  'swim' in animal ? animal.swim() : animal.fly();
console.log(move({ swim: () => 'swimming' }), move({ fly: () => 'flying' }));

// A type guard teaches TypeScript what a check proves.
interface User {
  name: string;
}
function isUser(value: unknown): value is User {
  return (
    typeof value === 'object' &&
    value !== null &&
    'name' in value &&
    typeof value.name === 'string'
  );
}

const data: unknown[] = [
  { name: 'Ada' },
  null,
  'text',
  { name: 5 },
  { name: 'Alan' },
];
const users = data.filter(isUser);
console.log(users.map((user) => user.name));

// An assertion function narrows everything after it.
function assertDefined<T>(
  value: T,
  label: string,
): asserts value is NonNullable<T> {
  if (value === null || value === undefined)
    throw new Error(`${label} is missing`);
}
const found = users.find((user) => user.name === 'Alan');
assertDefined(found, 'Alan');
console.log(found.name.length);
