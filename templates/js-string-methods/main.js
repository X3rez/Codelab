const title = '  Learning JavaScript, one step at a time  ';
const clean = title.trim();

console.log(clean.toUpperCase());
console.log(
  clean.includes('step'),
  clean.startsWith('Learn'),
  clean.indexOf('one'),
);

// slice takes a range; negative numbers count from the end.
console.log(clean.slice(0, 8), '|', clean.slice(-4), '|', clean.at(-1));

// split and join turn text into a list and back.
const slug = clean.toLowerCase().replaceAll(',', '').split(' ').join('-');
console.log(slug);

// replaceAll accepts a function that computes each replacement.
const capitalized = clean.replaceAll(/\b\w/g, (letter) => letter.toUpperCase());
console.log(capitalized);

console.log('7'.padStart(3, '0'), 'ab'.repeat(3));

// Strings never change: every method returns a new one.
console.log(title.length, clean.length);
