// T stands for whatever type the caller passes.
function first<T>(items: readonly T[]): T | undefined {
  return items[0];
}
console.log(first([10, 20])?.toFixed(1), first(['a', 'b'])?.toUpperCase());

// "extends" limits which types are accepted.
function longest<T extends { length: number }>(a: T, b: T): T {
  return a.length >= b.length ? a : b;
}
console.log(longest('short', 'much longer'), longest([1], [1, 2]));

// K must be a key of T, so the result has the exact type of that property.
function pluck<T, K extends keyof T>(items: T[], key: K): T[K][] {
  return items.map((item) => item[key]);
}
const users = [
  { name: 'Ada', age: 36 },
  { name: 'Alan', age: 41 },
];
const ages: number[] = pluck(users, 'age');
console.log(pluck(users, 'name'), Math.max(...ages));

class Stack<T> {
  #items: T[] = [];

  push(item: T): this {
    this.#items.push(item);
    return this;
  }

  pop(): T | undefined {
    return this.#items.pop();
  }

  get size(): number {
    return this.#items.length;
  }
}
const stack = new Stack<string>().push('one').push('two');
console.log(stack.pop(), stack.size);

type Result<T, E = Error> = { ok: true; value: T } | { ok: false; error: E };
function parse<T>(json: string): Result<T> {
  try {
    return { ok: true, value: JSON.parse(json) as T };
  } catch (error) {
    return { ok: false, error: error as Error };
  }
}
console.log(parse<{ id: number }>('{ "id": 1 }'), parse('oops').ok);
