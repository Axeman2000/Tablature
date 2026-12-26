import { h, loadTabs, tabBytes, parseScore, store } from './util.js';
import { INSTRUMENTS, svg } from './music.js';

// The opening bars of a score, drawn on as many lines as the instrument has strings.
export function opening(score) {
  const staff = score.tracks[0].staves[0], n = staff.tuning.length || 6;
  const W = 420, gap = 11, top = 9, H = top * 2 + (n - 1) * gap, q = 50;
  const g = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'opening', 'aria-hidden': 'true', preserveAspectRatio: 'xMinYMid slice' });
  for (let i = 0; i < n; i++) g.append(svg('line', { x1: 0, x2: W, y1: top + i * gap, y2: top + i * gap }));
  let x = 14;
  for (const bar of staff.bars) {
    if (x > W) break;
    let end = 0;
    for (const v of bar.voices) for (const b of v.beats) {
      const px = x + (b.playbackStart / 960) * q;
      end = Math.max(end, b.playbackStart + b.playbackDuration);
      if (px > W - 8) continue;
      for (const note of b.notes) {
        const y = top + (n - note.string) * gap, t = String(note.fret);
        g.append(svg('rect', { x: px - 4 * t.length, y: y - 6, width: 8 * t.length, height: 12 }), svg('text', { x: px, y: y + 4.5, 'text-anchor': 'middle' }, t));
      }
    }
    x += (end / 960) * q;
    if (x < W) g.append(svg('line', { x1: x - 14, x2: x - 14, y1: top, y2: H - top, class: 'barline' }));
  }
  return g;
}

export async function library(root, { openFile }) {
  const tabs = await loadTabs();
  const saved = store.get('filters') || {};
  const state = { q: '', instrument: saved.instrument || '', kind: saved.kind || '' };
  const list = h('ul', { class: 'catalogue' }), count = h('p', { class: 'count', role: 'status' });
  const seen = new IntersectionObserver(es => es.forEach(async e => {
    if (!e.isIntersecting) return;
    seen.unobserve(e.target);
    try { e.target.append(opening(parseScore(await tabBytes(e.target.dataset.file), e.target.dataset.file))); } catch { /* the row still links to the tab */ }
  }), { rootMargin: '300px' });
  const rows = tabs.map(t => {
    const pic = h('span', { class: 'strip', 'data-file': t.file });
    seen.observe(pic);
    return { t, el: h('li', {}, h('a', { href: '#/tab/' + encodeURIComponent(t.id), class: 'row ' + t.instrument },
      h('span', { class: 'what' }, h('strong', {}, t.title), h('span', { class: 'note' }, t.note || '')),
      pic,
      h('span', { class: 'facts' }, h('span', { class: 'inst' }, INSTRUMENTS[t.instrument]?.name || t.instrument), h('span', {}, t.level || '')))) };
  });
  const draw = () => {
    const words = state.q.toLowerCase().split(/\s+/).filter(Boolean);
    const hit = rows.filter(({ t }) => (!state.instrument || t.instrument === state.instrument) && (!state.kind || t.kind === state.kind)
      && words.every(w => [t.title, t.note, t.instrument, t.level, t.kind].join(' ').toLowerCase().includes(w)));
    list.replaceChildren(...hit.map(r => r.el));
    count.textContent = hit.length ? `${hit.length} ${hit.length === 1 ? 'tab' : 'tabs'}` : 'No tabs match. Clear the search or choose All.';
    store.set('filters', { instrument: state.instrument, kind: state.kind });
  };
  const group = (key, label, opts) => h('fieldset', { class: 'pick' }, h('legend', {}, label), ...opts.map(([v, text]) =>
    h('label', {}, h('input', { type: 'radio', name: key, value: v, checked: state[key] === v, onchange: () => { state[key] = v; draw(); } }), h('span', {}, text))));
  const file = h('input', { type: 'file', accept: '.gp,.gp3,.gp4,.gp5,.gpx,.musicxml,.mxl,.xml,.alphatex,.atex', hidden: true, onchange: e => { if (e.target.files[0]) openFile(e.target.files[0]); } });
  root.append(
    h('section', { class: 'intro' }, h('h1', {}, 'Find a tab, slow it down, play along'),
      h('label', { class: 'search' }, h('span', {}, 'Search tabs'), h('input', { type: 'search', oninput: e => { state.q = e.target.value; draw(); } })),
      group('instrument', 'Instrument', [['', 'All'], ...Object.entries(INSTRUMENTS).map(([k, v]) => [k, v.name])]),
      group('kind', 'Type', [['', 'All'], ['Song', 'Songs'], ['Exercise', 'Exercises']])),
    count, list,
    h('section', { class: 'own' }, h('h2', {}, 'Have a tab file already?'), h('p', {}, 'Open a Guitar Pro or MusicXML file to play it here. It stays on your device.'), h('button', { type: 'button', class: 'btn', onclick: () => file.click() }, 'Open a file'), file));
  draw();
  return () => seen.disconnect();
}
