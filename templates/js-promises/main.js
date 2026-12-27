const after = (ms, value) =>
  new Promise((resolve) => setTimeout(() => resolve(value), ms));
const failAfter = (ms, message) =>
  new Promise((_, reject) => setTimeout(() => reject(new Error(message)), ms));

// Promise callbacks run after the current code, even when already resolved.
Promise.resolve('second').then(console.log);
console.log('first');

after(100, 20)
  .then((number) => number + 1)
  .then((number) => console.log('chained:', number))
  .finally(() => console.log('chain finished'));

// all: every result, or the first failure.
const results = await Promise.all([after(50, 'a'), after(20, 'b')]);
console.log('all:', results);

// allSettled: the outcome of each one. It never rejects.
const outcomes = await Promise.allSettled([
  after(20, 'ok'),
  failAfter(10, 'broken'),
]);
console.log('allSettled:', outcomes);

// race: the first to finish. any: the first to succeed.
console.log(
  'race:',
  await Promise.race([after(80, 'slow'), after(10, 'fast')]),
);
console.log('any:', await Promise.any([failAfter(5, 'no'), after(30, 'yes')]));

const { promise, resolve } = Promise.withResolvers();
setTimeout(resolve, 50, 'resolved from outside');
console.log(await promise);
