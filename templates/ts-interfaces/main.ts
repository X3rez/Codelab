interface Entity {
  readonly id: number;
}

interface User extends Entity {
  name: string;
  email?: string;
  greet(other: User): string;
}

const ada: User = {
  id: 1,
  name: 'Ada',
  greet(other) {
    return `Hi ${other.name}, I am ${this.name}`;
  },
};

const alan: User = { ...ada, id: 2, name: 'Alan', email: 'alan@example.com' };

console.log(ada.greet(alan));
console.log(ada.email?.length ?? 'No email');

// Interfaces can describe functions and dictionaries too.
interface Formatter {
  (value: number): string;
}
const currency: Formatter = (value) => `$${value.toFixed(2)}`;

interface Prices {
  [product: string]: number;
}
const prices: Prices = { coffee: 3.5, tea: 2 };

for (const [product, price] of Object.entries(prices)) {
  console.log(product, currency(price));
}
