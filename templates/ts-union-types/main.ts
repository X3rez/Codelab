type Size = 'small' | 'large';
type Id = number | string;

const format = (id: Id, size: Size): string =>
  size === 'large' ? `ID ${id}` : `${id}`;
console.log(format(5, 'large'), format('x5', 'small'));

// In a discriminated union, one shared property tells the cases apart.
type Request =
  | { status: 'loading' }
  | { status: 'success'; items: string[] }
  | { status: 'error'; message: string };

function render(request: Request): string {
  switch (request.status) {
    case 'loading':
      return 'Loading…';
    case 'success':
      return `${request.items.length} items: ${request.items.join(', ')}`;
    case 'error':
      return `Failed: ${request.message}`;
    default:
      return assertNever(request);
  }
}

// Fails to compile if a new status is added and not handled above.
function assertNever(value: never): never {
  throw new Error(`Unexpected value: ${JSON.stringify(value)}`);
}

const states: Request[] = [
  { status: 'loading' },
  { status: 'success', items: ['a', 'b'] },
  { status: 'error', message: 'Offline' },
];
for (const state of states) console.log(render(state));
