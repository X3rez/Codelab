const grid = document.querySelector('.grid');
const columns = document.querySelector('#columns');
const gap = document.querySelector('#gap');
const dense = document.querySelector('#dense');

function update() {
  // An item that spans two columns would add a column of its own to a one-column grid.
  for (const item of grid.querySelectorAll('.wide')) {
    item.style.gridColumn = columns.value === '1' ? 'auto' : '';
  }
  grid.style.setProperty('--columns', columns.value);
  grid.style.setProperty('--gap', `${gap.value}px`);
  grid.style.gridAutoFlow = dense.checked ? 'dense' : 'row';

  document.querySelector('#columns-value').textContent = columns.value;
  document.querySelector('#gap-value').textContent = `${gap.value}px`;
  document.querySelector('#css').textContent = `.grid {
  display: grid;
  grid-template-columns: repeat(${columns.value}, 1fr);
  grid-auto-flow: ${dense.checked ? 'dense' : 'row'};
  gap: ${gap.value}px;
}`;
}

document.querySelector('.controls').addEventListener('input', update);
update();
