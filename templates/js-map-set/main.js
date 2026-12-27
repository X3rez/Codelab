// A Map accepts any value as a key and remembers insertion order.
const visits = new Map([
  ['/home', 3],
  ['/about', 1],
]);
visits.set('/home', visits.get('/home') + 1);
console.log(visits, visits.size, visits.has('/contact'));

for (const [path, count] of visits) {
  console.log(`${path} → ${count}`);
}

// Counting is a common use.
const words = 'the cat and the dog and the bird'.split(' ');
const frequency = new Map();
for (const word of words) {
  frequency.set(word, (frequency.get(word) ?? 0) + 1);
}
console.log([...frequency].toSorted(([, a], [, b]) => b - a));

// A Set keeps each value once.
const unique = new Set(words);
console.log(unique, unique.size);

const frontend = new Set(['HTML', 'CSS', 'JavaScript']);
const backend = new Set(['JavaScript', 'SQL']);
console.log('both:', frontend.intersection(backend));
console.log('any:', frontend.union(backend));
console.log('only frontend:', frontend.difference(backend));
