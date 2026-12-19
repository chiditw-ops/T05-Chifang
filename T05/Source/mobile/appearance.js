/* A single local preference for the lobby, cached tool frames and standalone pages.
   Keep the in-memory selection if browser storage is unavailable. */
(() => {
  const key = 'chifang.t05.appearance.1';
  const root = document.documentElement;
  let host, button, current = 'light';
  try { if (window !== parent && parent.cfSuite) host = parent.cfAppearance; } catch {}
  function render(value) {
    current = value === 'dark' ? 'dark' : 'light';
    root.dataset.cfTheme = current;
    if (!button) return;
    const next = current === 'dark' ? '浅色' : '深色';
    button.lastElementChild.textContent = next;
    button.title = '切换至' + next + '模式';
    button.setAttribute('aria-label', button.title);
  }
  function update(value) {
    render(value);
    // The tool frames can already be loaded and hidden. Do not reload their projects.
    if (window.cfSuite) for (const f of document.querySelectorAll('iframe')) {
      try { f.contentWindow.cfAppearance?.render(current); } catch {}
    }
  }
  function set(value) {
    if (host) return host.set(value);
    update(value);
    try { localStorage.setItem(key, current); } catch {}
  }
  window.cfAppearance = { set, render, get: () => current };
  try { render(host ? host.get() : localStorage.getItem(key)); } catch { render('light'); }
  if (!host) window.addEventListener('storage', e => {
    if (e.key === key || e.key === null) update(e.newValue);
  });
  document.addEventListener('DOMContentLoaded', () => {
    const target = document.querySelector('#cfbar > .wrap, #home header > div, .cfRoom header > div, .cfTest > .cfHeading');
    if (!target) return;
    button = document.createElement('button');
    button.type = 'button';
    button.id = 'cfAppearance';
    button.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path class="moon" d="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z"/><g class="sun"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4L19 5"/></g></svg><span></span>';
    button.onclick = () => set(current === 'dark' ? 'light' : 'dark');
    target.append(button);
    render(host ? host.get() : current);
  }, { once: true });
})();
