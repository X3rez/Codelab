const stage = document.querySelector('.stage');

document.querySelector('.controls').addEventListener('change', ({ target }) => {
  stage.style.setProperty(target.name, target.value);
  console.log(`${target.name}: ${target.value};`);
});

// One listener on the parent handles every box.
stage.addEventListener('click', ({ target }) => {
  if (target !== stage) target.classList.toggle('grow');
});
