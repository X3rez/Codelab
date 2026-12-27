type ID = string | number;
type Point = { x: number; y: number };

// Intersections combine types.
type Named = { name: string };
type Place = Point & Named;

const office: Place = { name: 'Office', x: 3, y: 4 };

type Distance = (from: Point, to: Point) => number;
const distance: Distance = (from, to) =>
  Math.hypot(to.x - from.x, to.y - from.y);
console.log(office.name, distance({ x: 0, y: 0 }, office));

const showId = (id: ID) => console.log(`#${id}`);
showId(7);
showId('a7');

// Template literal types build strings from other types.
type Side = 'top' | 'bottom';
type Property = `margin-${Side}`;
const property: Property = 'margin-top';
console.log(property);

// Types can be derived from values.
const theme = { background: '#14171a', text: '#d9dee3' };
type ThemeKey = keyof typeof theme;
const readColor = (key: ThemeKey) => theme[key];
console.log(readColor('text'));

// An alias can refer to itself.
type Tree = { value: number; children?: Tree[] };
const total = ({ value, children = [] }: Tree): number =>
  children.reduce((sum, child) => sum + total(child), value);
console.log(
  total({
    value: 1,
    children: [{ value: 2 }, { value: 3, children: [{ value: 4 }] }],
  }),
);
