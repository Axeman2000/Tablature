import { h, loadTabs, tabBytes, parseScore, toast, download } from './util.js';
import { INSTRUMENTS } from './music.js';
import { library } from './library.js';
import { mountPlayer } from './player.js';
import { editor, decodeShared, toTex } from './editor.js';

const main = document.getElementById('main');
let leave = null, turn = 0, opened = null, first = true;

function openFile(file) {
  file.arrayBuffer().then(b => {
    const bytes = new Uint8Array(b);
    try { parseScore(bytes, file.name); } catch { return toast('That file could not be read. Use a Guitar Pro, MusicXML or alphaTex file.'); }
    opened = { bytes, name: file.name }; location.hash = '#/opened'; if (location.hash === '#/opened') route();
  });
}

function song(root, { title, note, facts, getScore, actions }) {
  root.append(h('div', { class: 'songhead' }, h('div', {}, h('h1', {}, title), note ? h('p', { class: 'note' }, note) : '', h('p', { class: 'facts' }, facts)), h('div', { class: 'actions' }, ...actions)));
  const p = mountPlayer(root, { getScore });
  return () => p.destroy();
}
const copyLink = () => h('button', { type: 'button', class: 'btn', onclick: () => navigator.clipboard.writeText(location.href).then(() => toast('Link copied'), () => toast('Copy the address from your browser instead')) }, 'Copy link');

async function route() {
  const my = ++turn, [, page = '', ...rest] = location.hash.split('/'), arg = rest.join('/');
  leave?.(); leave = null;
  const root = h('div', { class: 'page ' + (page || 'library') });
  main.replaceChildren(root); scrollTo(0, 0);
  document.querySelectorAll('[data-nav]').forEach(a => a.toggleAttribute('aria-current', a.dataset.nav === (page === 'edit' ? 'edit' : page === '' ? 'library' : '')));
  document.title = 'Tab Library';
  let done;
  try {
    if (page === 'edit') { document.title = 'Write a tab, Tab Library'; done = await editor(root, arg); }
    else if (page === 'shared') {
      const t = await decodeShared(arg);
      document.title = t.title; root.classList.add(t.instrument);
      done = song(root, { title: t.title, note: 'Shared with you', facts: INSTRUMENTS[t.instrument].name, getScore: () => parseScore(new TextEncoder().encode(toTex(t)), 'x.alphatex'), actions: [h('a', { class: 'btn', href: '#/edit/' + arg }, 'Edit a copy'), copyLink()] });
    } else if (page === 'opened' && opened) {
      const s = parseScore(opened.bytes, opened.name);
      done = song(root, { title: s.title || opened.name, note: s.artist, facts: 'From your device', getScore: () => parseScore(opened.bytes, opened.name), actions: [] });
    } else if (page === 'tab') {
      const t = (await loadTabs()).find(x => x.id === decodeURIComponent(arg));
      if (!t) throw Error('That tab is not in the library.');
      const bytes = await tabBytes(t.file);
      if (my !== turn) return;
      document.title = `${t.title}, Tab Library`; root.classList.add(t.instrument);
      done = song(root, { title: t.title, note: t.note, facts: `${INSTRUMENTS[t.instrument]?.name || t.instrument}, ${t.level}`, getScore: () => parseScore(bytes, t.file), actions: [copyLink(), h('button', { type: 'button', class: 'btn', onclick: () => download(t.file, bytes) }, 'Download'), h('button', { type: 'button', class: 'btn', onclick: () => print() }, 'Print')] });
    } else done = await library(root, { openFile });
  } catch (e) {
    console.warn(e);
    if (my === turn) root.replaceChildren(h('div', { class: 'empty' }, h('h1', {}, 'This page did not open'), h('p', {}, e.message), h('a', { class: 'btn', href: '#/' }, 'See all tabs')));
    return;
  }
  if (my !== turn) return done?.();
  leave = done;
  if (!first) main.focus({ preventScroll: true });
  first = false;
}
addEventListener('hashchange', route);
document.querySelector('.skip').addEventListener('click', e => { e.preventDefault(); main.focus(); });
addEventListener('DOMContentLoaded', route);
if (document.readyState === 'complete') route();
