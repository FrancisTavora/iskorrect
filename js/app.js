// App shell: hash router, theme, shared-link import.
import { store } from './store.js';
import { readShareData } from './share.js';
import * as library from './ui/library.js';
import * as create from './ui/create.js';
import * as reviewer from './ui/reviewer.js';
import * as htmlView from './ui/htmlpack.js';
import * as cover from './ui/cover.js';
import * as settings from './ui/settings.js';
import { setTop, setTabs } from './ui/chrome.js';
import { toast } from './ui/util.js';

const view = document.getElementById('view');

async function route() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map((x) => { try { return decodeURIComponent(x); } catch { return x; } });
  const [where, id] = parts;
  window.scrollTo(0, 0);
  view.classList.toggle('wide', where === 'h');
  setTop({ back: where ? '#/' : '' });
  setTabs(null);
  try {
    if (!where) library.render(view);
    else if (where === 'new') create.render(view, { bot: id === 'chatbot' });
    else if (where === 'add' && id) create.render(view, { addTo: id });
    else if (where === 'h' && id) htmlView.render(view, id);
    else if (where === 'cover' && id) cover.render(view, id);
    else if (where === 'settings') settings.render(view);
    else if (where === 's' && id) {
      const pack = await readShareData(id);
      store.save(pack);
      toast('Added "' + pack.title + '" to your reviewers');
      location.replace('#/r/' + pack.id);
    } else if (where === 'r' && id) reviewer.render(view, id, parts[2], parts[3]);
    else location.replace('#/');
  } catch (e) {
    console.error(e);
    toast(e.message || 'Something went wrong');
    if (where) location.replace('#/');
  }
}
addEventListener('hashchange', () => store.ready().then(route));
settings.applyTheme();
// On-device AI was removed in v1.8. Anyone who had turned it on gets the space back.
if (localStorage.getItem('iskorrect:ai')) {
  Promise.resolve(globalThis.caches?.keys()).then((keys) => Promise.all((keys || []).filter((k) => k.startsWith('webllm/')).map((k) => caches.delete(k))))
    .then(() => localStorage.removeItem('iskorrect:ai'), () => {});
}
addEventListener('iskorrect:savefail', () => toast('Could not save: this device is out of space.'));
store.ready().then(route);
