import { h, toast } from './util.js';
import { chordsIn, chordDiagram, guessInstrument, transposeScore } from './music.js';

const ICON = { play: 'M8 5v14l11-7z', pause: 'M7 5h4v14H7zM13 5h4v14h-4z', stop: 'M6 6h12v12H6z' };
const icon = n => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', ICON[n]); s.append(p); return s; };

// Sheet music, chord shapes and playback for one score. getScore() must return a fresh copy each time.
export function mountPlayer(root, { getScore, compact = false }) {
  const chords = h('div', { class: 'chords' }), sheet = h('div', { class: 'sheet' }), warn = h('p', { class: 'warn', role: 'status', hidden: true });
  let by = 0, track = 0, base = 120, score = null, dead = false, ready = false;
  const api = new alphaTab.AlphaTabApi(sheet, {
    core: { fontDirectory: new URL('vendor/alphatab/font/', document.baseURI).href, scriptFile: new URL('vendor/alphatab/alphaTab.min.js', document.baseURI).href, includeNoteBounds: false },
    display: { scale: innerWidth < 600 ? 0.85 : 1, resources: { secondaryGlyphColor: '#1a2036', mainGlyphColor: '#1a2036', staffLineColor: '#9aa3b8', barSeparatorColor: '#1a2036', barNumberColor: '#5a637c' } },
    player: { enablePlayer: true, soundFont: new URL('vendor/alphatab/soundfont/sonivox.sf3', document.baseURI).href, scrollElement: 'html,body', scrollOffsetY: -90, scrollMode: alphaTab.ScrollMode.Off },
  });
  const play = h('button', { type: 'button', class: 'play', disabled: true, 'aria-label': 'Play', onclick: () => { setScroll(false); api.playPause(); } }, icon('play'));
  const stop = h('button', { type: 'button', class: 'icon', 'aria-label': 'Stop and go to the start', onclick: () => api.stop() }, icon('stop'));
  const speedOut = h('output', {}, '');
  const speed = h('input', { type: 'range', min: '25', max: '150', step: '5', value: '100', 'aria-label': 'Speed', oninput: () => { api.playbackSpeed = speed.value / 100; showSpeed(); } });
  const showSpeed = () => { speedOut.textContent = `${Math.round(base * speed.value / 100)} bpm`; speed.setAttribute('aria-valuetext', speedOut.textContent); };
  const toggle = (text, fn, title) => { const b = h('button', { type: 'button', class: 'tog', 'aria-pressed': 'false', title, onclick: () => { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); fn(on); } }, text); return b; };
  const metro = toggle('Click', on => { api.metronomeVolume = on ? 1 : 0; }, 'Play a metronome click');
  const count = toggle('Count in', on => { api.countInVolume = on ? 1 : 0; }, 'Count one bar before playing');
  const loop = toggle('Loop', on => { api.isLooping = on; if (on) toast('Looping. Drag across the notes to loop just that part.'); }, 'Repeat the song or the part you select');
  const byOut = h('output', {}, '0');
  const shift = d => { const n = by + d; if (Math.abs(n) > 11) return; by = n; byOut.textContent = by > 0 ? '+' + by : String(by); api.stop(); refresh(); };
  // Hands-free scrolling, for playing without the sound
  let raf = 0, scrolling = false;
  const rate = h('input', { type: 'range', min: '5', max: '80', value: '20', 'aria-label': 'Scroll speed', hidden: true });
  const scrollBtn = h('button', { type: 'button', class: 'tog', 'aria-pressed': 'false', title: 'Scroll the page while you play', onclick: () => setScroll(!scrolling) }, 'Auto-scroll');
  function setScroll(on) {
    scrolling = on; scrollBtn.setAttribute('aria-pressed', on); rate.hidden = !on; cancelAnimationFrame(raf);
    if (!on) return;
    if (api.playerState === 1) api.pause();
    let last = performance.now(), y = scrollY;
    const step = now => {
      if (Math.abs(scrollY - y) > 4) y = scrollY; // the person scrolled, so carry on from there
      y += (now - last) / 1000 * rate.value; last = now; scrollTo({ top: y, behavior: 'instant' });
      if (y >= document.documentElement.scrollHeight - innerHeight - 1) return setScroll(false);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }
  const trackPick = h('select', { 'aria-label': 'Part', hidden: true, onchange: () => { track = +trackPick.value; refresh(); } });
  const bar = h('div', { class: 'bar', role: 'group', 'aria-label': 'Player' },
    h('div', { class: 'grp' }, play, stop),
    h('label', { class: 'grp speed' }, h('span', {}, 'Speed'), speed, speedOut),
    h('div', { class: 'grp' }, metro, count, loop),
    !compact && h('div', { class: 'grp' }, scrollBtn, rate),
    !compact && h('div', { class: 'grp', role: 'group', 'aria-label': 'Transpose' }, h('span', {}, 'Transpose'), h('button', { type: 'button', class: 'icon', 'aria-label': 'Down one semitone', onclick: () => shift(-1) }, '−'), byOut, h('button', { type: 'button', class: 'icon', 'aria-label': 'Up one semitone', onclick: () => shift(1) }, '+')),
    trackPick);
  root.append(warn, chords, sheet, bar);

  async function refresh() {
    try { score = await getScore(); } catch (e) { if (!dead) { warn.hidden = false; warn.textContent = 'This tab could not be read. Check that it is a Guitar Pro, MusicXML or alphaTex file.'; console.warn(e); } return; }
    if (dead) return;
    let lost = transposeScore(score, by), octave = 0;
    if (lost) for (const o of [by < 0 ? 12 : -12, by < 0 ? -12 : 12]) { // out of range, so try the same key an octave away
      const again = await getScore(), miss = transposeScore(again, by + o);
      if (miss < lost) { score = again; lost = miss; octave = o; }
      if (!lost) break;
    }
    if (dead) return;
    warn.hidden = !lost && !octave;
    if (octave) warn.textContent = `This key is too ${by < 0 ? 'low' : 'high'} for the instrument, so the tab is written an octave ${octave > 0 ? 'higher' : 'lower'}.`;
    if (lost) warn.textContent = `${lost} ${lost === 1 ? 'note does' : 'notes do'} not fit on this instrument in this key, so ${lost === 1 ? 'it stays' : 'they stay'} at the original pitch. Try another key.`;
    const { NotationElement } = alphaTab;
    for (const e of [NotationElement.ScoreTitle, NotationElement.ScoreSubTitle, NotationElement.ScoreArtist, NotationElement.ScoreAlbum, NotationElement.ScoreWords, NotationElement.ScoreMusic, NotationElement.ScoreWordsAndMusic, NotationElement.ScoreCopyright, NotationElement.ChordDiagrams, NotationElement.TrackNames, NotationElement.EffectDynamics]) api.settings.notation.elements.set(e, false);
    api.updateSettings();
    base = score.tempo; showSpeed();
    if (score.tracks.length > 1) { trackPick.hidden = false; trackPick.replaceChildren(...score.tracks.map((t, i) => h('option', { value: String(i), selected: i === track }, t.name || `Part ${i + 1}`))); }
    const inst = guessInstrument(score.tracks[track].staves[0].tuning);
    chords.replaceChildren(...chordsIn(score, track).map(c => { const d = chordDiagram(c, inst); return h('figure', {}, h('figcaption', {}, c), d || h('small', {}, 'No shape')); }));
    api.renderScore(score, [track]);
  }
  api.playerReady.on(() => { ready = true; play.disabled = false; root.dataset.ready = '1'; });
  api.playerStateChanged.on(e => { const on = e.state === 1; api.settings.player.scrollMode = on ? alphaTab.ScrollMode.Continuous : alphaTab.ScrollMode.Off; api.updateSettings(); play.replaceChildren(icon(on ? 'pause' : 'play')); play.setAttribute('aria-label', on ? 'Pause' : 'Play'); root.dataset.playing = on ? '1' : ''; });
  api.renderFinished.on(() => { root.dataset.rendered = String(+(root.dataset.rendered || 0) + 1); });
  api.playerPositionChanged.on(e => { root.dataset.time = Math.round(e.currentTime); });
  const key = e => { if (e.code === 'Space' && ready && !e.target.closest('input,select,textarea,button,a,.grid')) { e.preventDefault(); play.click(); } };
  addEventListener('keydown', key);
  refresh();
  return { refresh, destroy() { dead = true; setScroll(false); removeEventListener('keydown', key); api.destroy(); }, get score() { return score; } };
}
