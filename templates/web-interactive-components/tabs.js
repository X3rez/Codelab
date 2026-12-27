/** Makes a tab list work with the mouse and with the arrow keys. */
export function createTabs(root) {
  const tabs = [...root.querySelectorAll('[role="tab"]')];

  function select(selected) {
    for (const tab of tabs) {
      const active = tab === selected;
      tab.setAttribute('aria-selected', active);
      tab.tabIndex = active ? 0 : -1;
      root.querySelector(`#${tab.getAttribute('aria-controls')}`).hidden =
        !active;
    }
    selected.focus();
  }

  root.addEventListener('click', ({ target }) => {
    if (tabs.includes(target)) select(target);
  });

  root.addEventListener('keydown', ({ key, target }) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[key];
    if (step && tabs.includes(target))
      select(tabs.at((tabs.indexOf(target) + step) % tabs.length));
  });
}
