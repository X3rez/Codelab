const button = document.querySelector('#toggle');
const main = document.querySelector('main');

button.addEventListener('click', () => {
  const paused = main.classList.toggle('paused');
  button.textContent = paused ? 'Play' : 'Pause';
});
