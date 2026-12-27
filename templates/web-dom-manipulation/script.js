const form = document.querySelector('#new-task');
const list = document.querySelector('#tasks');
const template = document.querySelector('#task-template');
const summary = document.querySelector('#summary');

function addTask(title, done = false) {
  const item = template.content.cloneNode(true).querySelector('li');
  // textContent shows what the user typed as text, never as HTML.
  item.querySelector('span').textContent = title;
  item.querySelector('input').checked = done;
  item.classList.toggle('done', done);
  list.append(item);
  updateSummary();
}

function updateSummary() {
  const total = list.children.length;
  const done = list.querySelectorAll('.done').length;
  summary.textContent = total ? `${done} of ${total} done` : 'Nothing to do';
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  addTask(new FormData(form).get('title').trim());
  form.reset();
});

// The list handles the events of all its items, including future ones.
list.addEventListener('change', ({ target }) => {
  target.closest('li').classList.toggle('done', target.checked);
  updateSummary();
});

list.addEventListener('click', ({ target }) => {
  if (!target.matches('button')) return;
  target.closest('li').remove();
  updateSummary();
});

addTask('Read the code', true);
addTask('Add a task of your own');
