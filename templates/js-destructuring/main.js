const user = {
  id: 7,
  name: 'Ada',
  address: { city: 'London', zip: 'W1' },
  roles: ['admin', 'editor', 'author'],
};

// Rename with a colon and give defaults with an equals sign.
const { name, id: userId, country = 'unknown' } = user;
console.log(name, userId, country);

const {
  address: { city },
  roles: [mainRole, ...otherRoles],
} = user;
console.log(city, mainRole, otherRoles);

// Take some properties out and keep the rest.
const { address, ...publicUser } = user;
console.log(publicUser);

// Swap two variables without a third one.
let left = 'L';
let right = 'R';
[left, right] = [right, left];
console.log(left, right);

// Destructured parameters document the options a function takes.
function createButton({ label, size = 'medium', disabled = false } = {}) {
  return `${label ?? 'Button'} (${size}${disabled ? ', disabled' : ''})`;
}
console.log(createButton({ label: 'Save', size: 'small' }));
console.log(createButton());

for (const [index, role] of user.roles.entries()) {
  console.log(index, role);
}
