// App shell: hash router, theme toggle, shared-link import.
import { store } from './store.js';
import { readShareData } from './share.js';
import { normalizePack } from './schema.js';
import * as library from './ui/library.js';
import * as create from './ui/create.js';
import * as reviewer from './ui/reviewer.js';
import * as htmlView from './ui/htmlpack.js';
import * as cover from './ui/cover.js';
import * as aiSettings from './ui/ai-settings.js'; // Phase 7: optional on-device AI
import { toast } from './ui/util.js';

const view = document.getElementById('view');

function applyTheme() {
  const t = store.getTheme();
  if (t === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', t);
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.getElementById('theme').textContent = dark ? '☀️' : '🌙';
  document.getElementById('theme').setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
}
document.getElementById('theme').addEventListener('click', () => {
  const dark = document.documentElement.getAttribute('data-theme') === 'dark' || (!document.documentElement.getAttribute('data-theme') && matchMedia('(prefers-color-scheme: dark)').matches);
  store.setTheme(dark ? 'light' : 'dark');
  applyTheme();
});
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

async function route() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  window.scrollTo(0, 0);
  view.classList.toggle('wide', parts[0] === 'h');
  try {
    if (!parts.length) library.render(view);
    else if (parts[0] === 'new') create.render(view);
    else if (parts[0] === 'add' && parts[1]) create.render(view, { addTo: decodeURIComponent(parts[1]) });
    else if (parts[0] === 'h' && parts[1]) htmlView.render(view, decodeURIComponent(parts[1]));
    else if (parts[0] === 'cover' && parts[1]) cover.render(view, decodeURIComponent(parts[1]));
    else if (parts[0] === 'ai') aiSettings.render(view);
    else if (parts[0] === 's' && parts[1]) {
      const pack = await readShareData(parts[1]);
      store.save(pack);
      toast('Added "' + pack.title + '" to your library');
      location.replace('#/r/' + pack.id);
    } else if (parts[0] === 'r' && parts[1]) reviewer.render(view, decodeURIComponent(parts[1]), parts[2]);
    else location.replace('#/');
  } catch (e) {
    toast(e.message || 'Something went wrong');
    location.replace('#/');
  }
  document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('on', a.dataset.nav === (parts[0] === 'new' ? 'new' : 'lib')));
}
addEventListener('hashchange', () => store.ready().then(route));
applyTheme();
aiSettings.init(); // registers the tweak fallback only; loads no AI
addEventListener('iskorrect:savefail', () => toast('Could not save: this device is out of space.'));
store.ready().then(route);
