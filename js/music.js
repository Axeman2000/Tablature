// Instruments, chord shapes and transposing.
export const INSTRUMENTS = {
  guitar:  { name: 'Guitar',  tuning: [64, 59, 55, 50, 45, 40], tex: 'E4 B3 G3 D3 A2 E2', sound: 'acousticguitarsteel', clef: 'G2', maxFret: 20 },
  bass:    { name: 'Bass',    tuning: [43, 38, 33, 28],         tex: 'G2 D2 A1 E1',       sound: 'electricbassfinger',  clef: 'F4', maxFret: 20 },
  ukulele: { name: 'Ukulele', tuning: [69, 64, 60, 67],         tex: 'A4 E4 C4 G4',       sound: 'acousticguitarnylon', clef: 'G2', maxFret: 15 },
};

export function guessInstrument(tuning) {
  if (tuning.length === 4) return Math.max(...tuning) < 55 ? 'bass' : 'ukulele';
  return Math.max(...tuning) < 55 && tuning.length <= 6 ? 'bass' : 'guitar';
}

const LETTER = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const MAJOR = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const MINOR = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
const TONES = {
  '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], 5: [0, 7],
  dim: [0, 3, 6], dim7: [0, 3, 6, 9], m7b5: [0, 3, 6, 10], aug: [0, 4, 8], '+': [0, 4, 8], sus2: [0, 2, 7], sus4: [0, 5, 7],
  6: [0, 4, 7, 9], m6: [0, 3, 7, 9], 9: [0, 4, 7, 10, 2], add9: [0, 4, 7, 2], '7sus4': [0, 5, 7, 10],
};
const ALIAS = { min: 'm', '-': 'm', maj: '', M: '', M7: 'maj7', min7: 'm7', '°': 'dim', sus: 'sus4' };

export function parseChord(name) {
  const m = /^([A-G])([#b]?)([^/]*)(?:\/([A-G])([#b]?))?$/.exec((name || '').trim());
  if (!m) return null;
  const pc = (l, a) => (LETTER[l] + (a === '#' ? 1 : a === 'b' ? 11 : 0)) % 12;
  const kind = m[3] in ALIAS ? ALIAS[m[3]] : m[3];
  return { root: pc(m[1], m[2]), kind, bass: m[4] ? pc(m[4], m[5]) : null };
}

export function transposeChord(name, by) {
  const c = parseChord(name);
  if (!c || !by) return name;
  const names = /^m(?!aj)|^dim/.test(c.kind) ? MINOR : MAJOR;
  const at = n => (((n + by) % 12) + 12) % 12;
  return names[at(c.root)] + c.kind + (c.bass === null ? '' : '/' + MAJOR[at(c.bass)]);
}

// Everyday shapes, written low string to high string.
const SHAPES = {
  guitar: { A: 'x02220', Am: 'x02210', A7: 'x02020', Am7: 'x02010', B: 'x24442', B7: 'x21202', Bm: 'x24432', Bb: 'x13331', C: 'x32010', C7: 'x32310', Cmaj7: 'x32000', 'C#m': 'x46654', D: 'xx0232', Dm: 'xx0231', D7: 'xx0212', Dm7: 'xx0211', E: '022100', Em: '022000', E7: '020100', Em7: '020000', F: '133211', Fm: '133111', 'F#': '244322', 'F#m': '244222', G: '320003', Gm: '355333', G7: '320001', Ab: '466544', 'G#m': '466444', Eb: 'x68886', Db: 'x46664' },
  ukulele: { A: '2100', Am: '2000', A7: '0100', Am7: '0000', B: '4322', Bm: '4222', B7: '2322', Bb: '3211', C: '0003', Cm: '0333', C7: '0001', Cmaj7: '0002', D: '2220', Dm: '2210', D7: '2223', E: '4442', Em: '0432', E7: '1202', F: '2010', Fm: '1013', F7: '2310', G: '0232', Gm: '0231', G7: '0212', 'F#m': '2120', Eb: '0331', Ab: '5343' },
};

// Frets per string, high string first. -1 means the string is not played. null when no shape exists.
export function chordShape(name, instrument) {
  const c = parseChord(name);
  if (!c || !TONES[c.kind]) return null;
  const known = c.bass === null && SHAPES[instrument]?.[name];
  if (known) return [...known].map(x => (x === 'x' ? -1 : +x)).reverse();
  const low = [...INSTRUMENTS[instrument].tuning].reverse();
  const tones = TONES[c.kind].map(t => (t + c.root) % 12);
  const bass = c.bass ?? c.root;
  const need = tones.filter((_, i) => !(tones.length > 3 && i === 2));
  const all = new Set([...tones, bass]);
  let best = null, bestCost = 1e9;
  for (let base = 1; base <= 9; base++) {
    const options = low.map(open => {
      const o = instrument === 'guitar' ? [-1] : [];
      if (all.has(open % 12)) o.push(0);
      for (let f = base; f < base + 4; f++) if (all.has((open + f) % 12)) o.push(f);
      return o;
    });
    const walk = (i, s) => {
      if (i === low.length) {
        const on = s.map((f, k) => (f < 0 ? null : (low[k] + f) % 12));
        const first = on.findIndex(x => x !== null);
        if (first < 0 || low.length - first < 4 || on.slice(first).includes(null)) return;
        if (instrument === 'guitar' && on[first] !== bass) return;
        if (!need.every(t => on.includes(t))) return;
        const down = s.filter(f => f > 0), min = Math.min(...down), max = Math.max(0, ...down);
        const barre = down.filter(f => f === min).length > 1 && !s.slice(first).includes(0);
        const fingers = barre ? 1 + down.filter(f => f > min).length : down.length;
        if (fingers > 4) return;
        const cost = max + fingers * 1.5 + (down.length ? max - min : 0) * 1.5 + first * 0.8 + (barre ? 1 : 0);
        if (cost < bestCost) { bestCost = cost; best = s.slice(); }
        return;
      }
      for (const f of options[i]) { s.push(f); walk(i + 1, s); s.pop(); }
    };
    walk(0, []);
  }
  return best && best.reverse();
}

const NS = 'http://www.w3.org/2000/svg';
export function svg(tag, attrs, ...kids) {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  n.append(...kids);
  return n;
}

export function chordDiagram(name, instrument) {
  const { tuning } = INSTRUMENTS[instrument], n = tuning.length, gap = 14, fretH = 16, left = 16, top = 16;
  const x = i => left + (n - 1 - i) * gap; // i = 0 is the highest string
  let dots = [], marks = [], start = 1, label;
  if (instrument === 'bass') { // chord notes near the nut, root filled
    const c = parseChord(name);
    if (!c || !TONES[c.kind]) return null;
    const tones = TONES[c.kind].map(t => (t + c.root) % 12);
    tuning.forEach((open, i) => { for (let f = 0; f <= 4; f++) { const p = (open + f) % 12; if (tones.includes(p)) dots.push([i, f, p === c.root]); } });
    label = `${name} notes on bass: root filled, other chord notes outlined`;
  } else {
    const s = chordShape(name, instrument);
    if (!s) return null;
    const down = s.filter(f => f > 0);
    if (Math.max(0, ...down) > 4) start = Math.min(...down);
    s.forEach((f, i) => (f > 0 ? dots.push([i, f, true]) : marks.push([i, f])));
    label = `${name} on ${instrument}, low string to high: ${[...s].reverse().map(f => (f < 0 ? 'x' : f)).join(' ')}`;
  }
  const w = left * 2 + (n - 1) * gap, h = top + 4 * fretH + 6;
  const g = svg('svg', { viewBox: `0 0 ${w} ${h}`, width: w, height: h, role: 'img', 'aria-label': label, class: 'diagram' });
  for (let f = 0; f <= 4; f++) g.append(svg('line', { x1: x(n - 1), x2: x(0), y1: top + f * fretH, y2: top + f * fretH, 'stroke-width': f === 0 && start === 1 ? 3 : 1 }));
  for (let i = 0; i < n; i++) g.append(svg('line', { x1: x(i), x2: x(i), y1: top, y2: top + 4 * fretH }));
  if (start > 1) g.append(svg('text', { x: 1, y: top + 12, 'font-size': 11 }, String(start)));
  for (const [i, f] of marks) g.append(svg('text', { x: x(i), y: 10, 'text-anchor': 'middle', 'font-size': 11 }, f < 0 ? '×' : '○'));
  for (const [i, f, solid] of dots) g.append(svg('circle', { cx: x(i), cy: f ? top + (f - start + 0.5) * fretH : 7, r: f ? 5 : 4, class: solid ? 'dot' : 'dot hollow' }));
  return g;
}

// Moves every note by `by` semitones and picks new strings where the old one runs out of frets.
// Returns how many notes could not fit on the instrument.
export function transposeScore(score, by) {
  let lost = 0;
  if (!by) return 0;
  for (const track of score.tracks) for (const staff of track.staves) {
    if (staff.isPercussion || !staff.tuning.length) continue;
    const n = staff.tuning.length, max = 19;
    const open = s => staff.tuning[n - s]; // alphaTab counts strings from the lowest
    for (const bar of staff.bars) {
      const events = [];
      for (const v of bar.voices) for (const b of v.beats) if (b.notes.length) events.push({ at: b.playbackStart, end: b.playbackStart + b.playbackDuration, notes: b.notes });
      events.sort((a, b) => a.at - b.at);
      const starts = [...new Set(events.map(e => e.at))], ringing = [];
      for (const t of starts) {
        const now = events.filter(e => e.at === t).flatMap(e => e.notes.map(note => ({ note, end: e.end })));
        const busy = new Set(ringing.filter(r => r.end > t).map(r => r.string));
        const choose = blocked => {
          let best = null, cost = 1e9;
          const go = (i, used, picks, c) => {
            if (c >= cost) return;
            if (i === now.length) { best = picks.slice(); cost = c; return; }
            const { note } = now[i], pitch = open(note.string) + note.fret + by;
            for (let s = 1; s <= n; s++) {
              const f = pitch - open(s);
              if (f < 0 || f > max || used.has(s) || blocked.has(s)) continue;
              used.add(s); picks.push([s, f]);
              go(i + 1, used, picks, c + f + Math.abs(s - note.string) * 1.2 + (f > 5 ? f - 5 : 0));
              used.delete(s); picks.pop();
            }
          };
          go(0, new Set(), [], 0);
          return best;
        };
        const picks = choose(busy) || choose(new Set());
        if (!picks) { lost += now.length; continue; }
        now.forEach((x, i) => { [x.note.string, x.note.fret] = picks[i]; ringing.push({ string: picks[i][0], end: x.end }); });
      }
      for (const v of bar.voices) for (const b of v.beats) if (b.notes.length) {
        b.noteStringLookup?.clear();
        for (const note of b.notes) b.noteStringLookup?.set(note.string, note);
      }
    }
    if (staff.chords) for (const c of staff.chords.values()) c.name = transposeChord(c.name, by);
  }
  return lost;
}

export function chordsIn(score, track = 0) {
  const seen = [];
  for (const staff of score.tracks[track].staves) for (const bar of staff.bars) for (const v of bar.voices) for (const b of v.beats) {
    const name = b.chord?.name;
    if (name && !seen.includes(name)) seen.push(name);
  }
  return seen;
}
