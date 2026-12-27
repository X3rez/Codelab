import { createTabs } from './tabs.js';

createTabs(document.querySelector('.tabs'));

const dialog = document.querySelector('dialog');
const choice = document.querySelector('#choice');

document.querySelector('#open-dialog').addEventListener('click', () => {
  dialog.returnValue = '';
  dialog.showModal();
});

// A form with method="dialog" closes it and keeps the value of the button.
dialog.addEventListener('close', () => {
  if (dialog.returnValue)
    choice.textContent = `You chose ${dialog.returnValue}`;
});
