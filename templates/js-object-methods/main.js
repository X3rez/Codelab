const settings = { theme: 'dark', fontSize: 14, wordWrap: true };

console.log(Object.keys(settings));
console.log(Object.values(settings));

for (const [key, value] of Object.entries(settings)) {
  console.log(`${key}: ${value}`);
}

// Spread copies an object. Later properties win.
const updated = { ...settings, fontSize: 16 };
console.log(updated, settings);

// entries + fromEntries transform every property.
const prices = { coffee: 3, tea: 2 };
const doubled = Object.fromEntries(
  Object.entries(prices).map(([drink, price]) => [drink, price * 2]),
);
console.log(doubled);

console.log(Object.hasOwn(settings, 'theme'), Object.hasOwn(settings, 'color'));

// A spread copy is shallow; structuredClone copies nested values too.
const team = { name: 'Core', members: ['Ada'] };
const copy = structuredClone(team);
copy.members.push('Alan');
console.log(team.members, copy.members);

const frozen = Object.freeze({ id: 1 });
try {
  frozen.id = 2;
} catch (error) {
  console.warn(error.message);
}
