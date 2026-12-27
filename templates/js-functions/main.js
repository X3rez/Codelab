// Function declarations can be called before the line that defines them.
console.log(area(3, 4));

function area(width, height = width) {
  return width * height;
}

const square = (n) => n ** 2;
console.log(square(5), area(6));

// Rest parameters collect the remaining arguments.
const sum = (...numbers) => numbers.reduce((total, n) => total + n, 0);
console.log(sum(1, 2, 3, 4));

// A closure remembers the variables around it.
function createCounter(start = 0) {
  let count = start;
  return {
    increment: () => ++count,
    reset: () => (count = start),
  };
}

const counter = createCounter(10);
counter.increment();
console.log(counter.increment(), counter.reset());

// Functions are values: they can be received and returned.
const compose =
  (...steps) =>
  (input) =>
    steps.reduce((value, step) => step(value), input);

const shout = compose(
  (text) => text.trim(),
  (text) => text.toUpperCase(),
  (text) => `${text}!`,
);
console.log(shout('  functions  '));
