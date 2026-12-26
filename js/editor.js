import { h, toast, download, slug, store, parseScore } from './util.js';
import { INSTRUMENTS, parseChord } from './music.js';
import { mountPlayer } from './player.js';

const LENGTHS = [[1, 'Whole'], [2, 'Half'], [4, 'Quarter'], [8, 'Eighth'], [16, 'Sixteenth']];
const TIMES = ['4/4', '3/4', '2/4', '6/8'];
const ticks = s => (3840 / s.d) * (s.dot ? 1.5 : 1);
const blank = (instrument = 'guitar') => ({ title: 'My tab', instrument, tempo: 90, time: '4/4', steps: Array.from({ length: 8 }, () => ({ d: 4, dot: false, n: {}, c: '' })) });

// Everything from a link or saved draft passes through here, so only valid values get in.
export function clean(x) {
  const t = blank(x?.instrument in INSTRUMENTS ? x.instrument : 'guitar'), ins = INSTRUMENTS[t.instrument];
  t.title = String(x?.title ?? 'My tab').replace(/["\\\n\r]/g, '').slice(0, 80) || 'My tab';
  t.tempo = Math.min(240, Math.max(30, Math.round(+x?.tempo) || 90));
  if (TIMES.includes(x?.time)) t.time = x.time;
  if (Array.isArray(x?.steps) && x.steps.length) t.steps = x.steps.slice(0, 1000).map(s => {
    const n = {};
    for (let i = 1; i <= ins.tuning.length; i++) { const f = s?.n?.[i]; if (Number.isInteger(f) && f >= 0 && f <= ins.maxFret) n[i] = f; }
    return { d: [1, 2, 4, 8, 16].includes(s?.d) ? s.d : 4, dot: !!s?.dot, n, c: parseChord(s?.c) && /^[\w#+/-]{1,10}$/.test(s.c) ? s.c : '' };
  });
  return t;
}

export function toBars(t) {
  const [a, b] = t.time.split('/').map(Number), size = a * 3840 / b, bars = [];
  let bar = [], sum = 0;
  t.steps.forEach((s, i) => { bar.push(i); sum += ticks(s); if (sum >= size) { bars.push({ steps: bar, sum }); bar = []; sum = 0; } });
  if (bar.length) bars.push({ steps: bar, sum });
  return { bars, size };
}

export function toTex(t) {
  const ins = INSTRUMENTS[t.instrument], { bars, size } = toBars(t);
  const step = s => {
    const notes = Object.entries(s.n).map(([i, f]) => `${f}.${i}`), fx = [s.dot && 'd', s.c && `ch "${s.c}"`].filter(Boolean).join(' ');
    return `${notes.length ? `(${notes.join(' ')})` : 'r'}.${s.d}${fx ? ` {${fx}}` : ''}`;
  };
  const body = bars.map((b, i) => {
    const out = b.steps.map(k => step(t.steps[k]));
    let left = size - b.sum;
    for (const d of [1, 2, 4, 8, 16, 32, 64]) while (left >= 3840 / d) { out.push(`r.${d}`); left -= 3840 / d; }
    return (i ? '' : `\\ts (${t.time.replace('/', ' ')}) `) + out.join(' ');
  }).join(' |\n');
  const names = [...new Set(t.steps.map(s => s.c).filter(Boolean))].map(c => `\\chord ("${c}" ${ins.tuning.map(() => 'x').join(' ')})`);
  return [`\\title "${t.title}"`, `\\tempo ${t.tempo}`, `\\track "${ins.name}" {instrument ${ins.sound}}`, '\\staff {score tabs}', `\\tuning (${ins.tex})`, ...names, `\\clef ${ins.clef}`, body].join('\n') + '\n';
}

async function squeeze(bytes, Stream) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new Stream('deflate-raw'))).arrayBuffer()); }
export async function encodeShared(t) {
  const z = await squeeze(new TextEncoder().encode(JSON.stringify(t)), CompressionStream);
  let s = ''; for (const b of z) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export async function decodeShared(code) {
  try {
    if (!code || code.length > 60000) throw 0;
    const z = Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    return clean(JSON.parse(new TextDecoder().decode(await squeeze(z, DecompressionStream))));
  } catch { throw Error('This link is incomplete. Ask for it again and copy the whole address.'); }
}

export async function editor(root, code) {
  let t = code ? await decodeShared(code) : clean(store.get('draft') || {});
  if (code) history.replaceState(null, '', '#/edit');
  let at = 0, str = 1, typed = '', typedAt = 0, timer, player;
  const undo = [];
  const ins = () => INSTRUMENTS[t.instrument];
  const sheetRoot = h('div', { class: 'preview' }), grid = h('div', { class: 'grid', role: 'group', 'aria-label': 'Tab steps' }), msg = h('p', { class: 'warn', role: 'status', hidden: true });
  const snap = () => { undo.push(JSON.stringify(t)); if (undo.length > 100) undo.shift(); };
  const changed = (focus = true) => {
    at = Math.min(at, t.steps.length - 1); str = Math.min(str, ins().tuning.length);
    draw(focus); store.set('draft', t);
    clearTimeout(timer); timer = setTimeout(() => player.refresh(), 350);
  };
  const cur = () => t.steps[at];
  const setFret = f => { snap(); cur().n[str] = f; changed(); };
  const clear = () => { snap(); delete cur().n[str]; changed(); };
  const insert = () => { snap(); t.steps.splice(at + 1, 0, { d: cur().d, dot: cur().dot, n: {}, c: '' }); at++; changed(); };
  const remove = () => { if (t.steps.length < 2) return; snap(); t.steps.splice(at, 1); changed(); };
  const move = d => { if (at + d >= t.steps.length) { snap(); t.steps.push({ d: cur().d, dot: cur().dot, n: {}, c: '' }); at++; changed(); return; } at = Math.max(0, at + d); draw(); };
  const keys = e => {
    if (e.ctrlKey || e.metaKey) { if (e.key.toLowerCase() === 'z' && undo.length) { e.preventDefault(); back(); } return; }
    const go = { ArrowRight: () => move(1), ArrowLeft: () => move(-1), ArrowUp: () => { str = Math.max(1, str - 1); draw(); }, ArrowDown: () => { str = Math.min(ins().tuning.length, str + 1); draw(); }, Backspace: clear, Delete: clear, Insert: insert }[e.key];
    if (go) { e.preventDefault(); typed = ''; return go(); }
    if (/^\d$/.test(e.key)) {
      e.preventDefault();
      const two = Date.now() - typedAt < 900 ? typed + e.key : e.key;
      typed = +two <= ins().maxFret ? two : e.key; typedAt = Date.now(); setFret(+typed);
    }
  };
  const back = () => { if (!undo.length) return; t = clean(JSON.parse(undo.pop())); sync(); changed(); };
  grid.addEventListener('keydown', keys);

  const lengthBtns = LENGTHS.map(([d, name]) => h('button', { type: 'button', class: 'tog', onclick: () => { snap(); cur().d = d; changed(); } }, name));
  const dot = h('button', { type: 'button', class: 'tog', title: 'Makes the step half as long again', onclick: () => { snap(); cur().dot = !cur().dot; changed(); } }, 'Dotted');
  const chord = h('input', { type: 'text', size: 6, maxLength: 10, autocomplete: 'off', placeholder: 'Am', onchange: () => {
    const v = chord.value.trim(); if (v && !(parseChord(v) && /^[\w#+/-]{1,10}$/.test(v))) return toast('Type a chord like Am, G7 or F#m');
    snap(); cur().c = v; changed(false); } });
  const pad = h('div', { class: 'pad', role: 'group', 'aria-label': 'Fret' });

  function draw(focus = true) {
    const { bars, size } = toBars(t), n = ins().tuning.length, names = ins().tex.split(' ').map(x => x[0]);
    grid.style.setProperty('--n', n);
    let target;
    grid.replaceChildren(h('div', { class: 'names', 'aria-hidden': 'true' }, h('span', {}), ...names.map(x => h('span', {}, x))), ...bars.map((b, bi) => h('div', { class: 'gbar' + (b.sum > size ? ' over' : '') }, h('span', { class: 'gnum', 'aria-hidden': 'true' }, String(bi + 1)), ...b.steps.map(k => {
      const s = t.steps[k];
      return h('div', { class: 'gstep' + (k === at ? ' on' : ''), style: `--w:${Math.sqrt(ticks(s) / 960)}` }, h('span', { class: 'gch' }, s.c), ...names.map((_, i) => {
        const f = s.n[i + 1], on = k === at && i + 1 === str;
        const c = h('button', { type: 'button', class: 'cell' + (on ? ' sel' : ''), tabIndex: on ? 0 : -1, 'aria-label': `Bar ${bi + 1}, step ${b.steps.indexOf(k) + 1}, string ${i + 1}, ${f === undefined ? 'empty' : 'fret ' + f}`, onclick: () => { at = k; str = i + 1; typed = ''; draw(); } }, h('span', {}, f === undefined ? '' : String(f)));
        if (on) target = c; return c;
      }), h('span', { class: 'glen', 'aria-hidden': 'true' }, `1/${s.d}${s.dot ? '.' : ''}`));
    }))));
    if (focus) { target.focus({ preventScroll: true }); target.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    LENGTHS.forEach(([d], i) => lengthBtns[i].setAttribute('aria-pressed', cur().d === d));
    dot.setAttribute('aria-pressed', cur().dot); chord.value = cur().c;
    pad.replaceChildren(...Array.from({ length: 13 }, (_, f) => h('button', { type: 'button', 'aria-pressed': cur().n[str] === f, onclick: () => setFret(f) }, String(f))), h('button', { type: 'button', class: 'wide', onclick: clear }, 'Clear'));
    const over = bars.map((b, i) => (b.sum > size ? i + 1 : 0)).filter(Boolean);
    msg.hidden = !over.length; msg.textContent = over.length ? `${over.length > 1 ? 'Bars' : 'Bar'} ${over.join(', ')} ${over.length > 1 ? 'are' : 'is'} too long for ${t.time}. Shorten a step.` : '';
  }
  const title = h('input', { type: 'text', maxLength: 80, oninput: () => { t.title = clean({ title: title.value }).title; store.set('draft', t); } });
  const pickInst = h('select', { onchange: () => {
    snap(); const v = pickInst.value; t = clean({ ...t, instrument: v }); changed(false); toast('Frets kept on the same strings. Listen back, since the notes are different.'); } }, ...Object.entries(INSTRUMENTS).map(([k, v]) => h('option', { value: k }, v.name)));
  const tempo = h('input', { type: 'number', min: '30', max: '240', onchange: () => { snap(); t.tempo = clean({ tempo: tempo.value }).tempo; tempo.value = t.tempo; changed(false); } });
  const time = h('select', { onchange: () => { snap(); t.time = time.value; changed(false); } }, ...TIMES.map(x => h('option', { value: x }, x)));
  const sync = () => { title.value = t.title; pickInst.value = t.instrument; tempo.value = t.tempo; time.value = t.time; };
  const act = (text, fn, cls = 'btn') => h('button', { type: 'button', class: cls, onclick: fn }, text);
  const share = async () => {
    const link = location.href.split('#')[0] + '#/shared/' + await encodeShared(t);
    try { await navigator.clipboard.writeText(link); toast('Link copied. Anyone with it can play this tab.'); } catch { linkBox.hidden = false; linkBox.value = link; linkBox.select(); toast('Copy the link from the box'); }
  };
  const linkBox = h('input', { type: 'text', readOnly: true, hidden: true, 'aria-label': 'Share link', class: 'linkbox' });
  root.append(
    h('div', { class: 'songhead' }, h('h1', {}, 'Write a tab'), h('div', { class: 'actions' }, act('Copy share link', share, 'btn main'),
      act('Download for the library', () => { download(slug(t.title) + '.alphatex', toTex(t), 'text/plain'); }), act('Download Guitar Pro', () => { const s = new alphaTab.Settings(); download(slug(t.title) + '.gp', new alphaTab.exporter.Gp7Exporter().export(parseScore(new TextEncoder().encode(toTex(t)), 'x.alphatex'), s)); }),
      act('Start over', () => { snap(); t = blank(t.instrument); at = 0; sync(); changed(); toast('Cleared. Undo brings it back.'); }))),
    linkBox,
    h('div', { class: 'fields' }, h('label', {}, 'Title', title), h('label', {}, 'Instrument', pickInst), h('label', {}, 'Beats per minute', tempo), h('label', {}, 'Time', time)),
    h('p', { class: 'hint' }, 'Choose a spot on a string and type a fret number. Arrow keys move around, and the right arrow adds a step at the end. Your draft saves in this browser.'),
    grid, msg,
    h('div', { class: 'tools' }, pad, h('div', { class: 'grp', role: 'group', 'aria-label': 'Step length' }, ...lengthBtns, dot),
      h('div', { class: 'grp' }, h('label', { class: 'inline' }, 'Chord', chord), act('Add step', insert), act('Remove step', remove), act('Undo', back))),
    h('h2', {}, 'Listen back'), sheetRoot);
  sync();
  player = mountPlayer(sheetRoot, { compact: true, getScore: () => parseScore(new TextEncoder().encode(toTex(t)), 'x.alphatex') });
  draw(false);
  return () => { clearTimeout(timer); store.set('draft', t); player.destroy(); };
}
