// h('button', {class: 'x', onclick: fn}, 'Text') builds an element. Text is always inserted as text, never HTML.
export function h(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k in n && !['list', 'form'].includes(k) && typeof v !== 'string') n[k] = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false));
  return n;
}
let timer;
export function toast(text) {
  const t = document.getElementById('toast');
  t.textContent = text; t.classList.add('show');
  clearTimeout(timer); timer = setTimeout(() => t.classList.remove('show'), 4000);
}
export function download(name, data, type = 'application/octet-stream') {
  const url = URL.createObjectURL(new Blob([data], { type }));
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
export const slug = s => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'my-tab';
export const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window */ } },
};
export async function loadTabs() {
  loadTabs.cache ??= fetch('tabs/index.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw Error('The tab list did not load.'); return r.json(); })
    .then(list => list.map(t => ({ ...t, id: t.file.replace(/\.[^.]+$/, '') }))).catch(e => { loadTabs.cache = null; throw e; });
  return loadTabs.cache;
}
const files = new Map();
export function tabBytes(file) {
  if (!files.has(file)) files.set(file, fetch('tabs/' + encodeURIComponent(file)).then(r => { if (!r.ok) throw Error('This tab file is missing.'); return r.arrayBuffer(); }).then(b => new Uint8Array(b)).catch(e => { files.delete(file); throw e; }));
  return files.get(file);
}
export function parseScore(bytes, name = '') {
  const s = new alphaTab.Settings(), L = alphaTab.importer.ScoreLoader;
  if (/\.(alphatex|atex|tex|txt)$/i.test(name)) return L.loadAlphaTex(new TextDecoder().decode(bytes), s);
  return L.loadScoreFromBytes(bytes, s);
}
