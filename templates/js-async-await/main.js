const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Stands in for a server, because network requests are blocked by default.
async function getUser(id) {
  await wait(200);
  if (id > 2) throw new Error(`User ${id} not found`);
  return { id, name: ['Ada', 'Alan'][id - 1] };
}

console.log('Loading…');

// Modules can use await at the top level.
const user = await getUser(1);
console.log(user);

try {
  await getUser(9);
} catch (error) {
  console.warn('Handled:', error.message);
} finally {
  console.log('The request is over, with or without errors');
}

console.time('one after another');
await getUser(1);
await getUser(2);
console.timeEnd('one after another');

console.time('at the same time');
const users = await Promise.all([getUser(1), getUser(2)]);
console.timeEnd('at the same time');
console.log(users.map(({ name }) => name));
