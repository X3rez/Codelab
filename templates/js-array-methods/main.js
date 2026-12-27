const products = [
  { name: 'Keyboard', price: 80, stock: 4 },
  { name: 'Mouse', price: 25, stock: 0 },
  { name: 'Monitor', price: 210, stock: 7 },
  { name: 'Cable', price: 9, stock: 40 },
];

const names = products.map((product) => product.name);
console.log('map', names);

const available = products.filter((product) => product.stock > 0);
console.log('filter', available);

const value = products.reduce(
  (total, { price, stock }) => total + price * stock,
  0,
);
console.log('reduce', value);

console.log('find', products.find((product) => product.price > 100)?.name);
console.log(
  'some',
  products.some((product) => product.stock === 0),
);
console.log(
  'every',
  products.every((product) => product.price > 0),
);

// toSorted returns a new array. The older sort method changes the original.
const byPrice = products.toSorted((a, b) => a.price - b.price);
console.table(byPrice);
console.log('original order', names);

const groups = Object.groupBy(products, ({ stock }) =>
  stock ? 'inStock' : 'soldOut',
);
console.log('groupBy', groups);
