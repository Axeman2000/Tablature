// Writes the starter songs and exercises into tabs/. Only needed if you want to regenerate them.
import fs from 'node:fs';
const OUT = new URL('../tabs/', import.meta.url);
const I = {
  guitar: { t: ['E4', 'B3', 'G3', 'D3', 'A2', 'E2'], s: 'acousticguitarsteel', c: 'G2' },
  bass: { t: ['G2', 'D2', 'A1', 'E1'], s: 'electricbassfinger', c: 'F4' },
  ukulele: { t: ['A4', 'E4', 'C4', 'G4'], s: 'acousticguitarnylon', c: 'G2' },
};
const pc = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = n => pc[n[0]] + (n[1] === '#' ? 1 : n[1] === 'b' ? -1 : 0) + 12 * (+n.at(-1) + 1);
const DUR = { w: '1', h: '2', q: '4', e: '8', s: '16' };
// "C4:h." pitch and length, "r:q" rest, "2/3:e" fret 2 on string 3
function beat(tok, inst, chord) {
  const [n, d] = tok.split(':'); let note;
  if (n === 'r') note = 'r';
  else if (n.includes('/')) note = n.replace('/', '.');
  else {
    const c = I[inst].t.map((o, i) => [midi(n) - midi(o), i + 1]).filter(([f, s]) => f >= 0 && !(inst === 'ukulele' && s === 4)).sort((a, b) => a[0] - b[0])[0];
    if (!c) throw Error(`${n} is too low for ${inst}`);
    note = c.join('.');
  }
  const fx = [d.endsWith('.') && 'd', chord && `ch "${chord}"`].filter(Boolean).join(' ');
  return `${note}.${DUR[d[0]]}${fx ? ` {${fx}}` : ''}`;
}
const LIST = [];
function tab(o) {
  const bars = o.music.split('|').map(b => b.trim().split(/\s+/)), ch = (o.chords || '').split(/\s+/);
  const len = b => b.reduce((a, t) => a + ({ w: 16, h: 8, q: 4, e: 2, s: 1 })[t.split(':')[1][0]] * (t.endsWith('.') ? 1.5 : 1), 0);
  const full = o.time[0] * 16 / o.time[1];
  let k = 0;
  const lines = bars.map((b, i) => {
    const pick = i === 0 && len(b) < full;
    if (!pick && len(b) !== full && i !== bars.length - 1) throw Error(`${o.file} bar ${i}: ${len(b)} of ${full}`);
    if (len(b) > full) throw Error(`${o.file} bar ${i} too long`);
    const c = pick ? '' : ch[k++];
    return (i === 0 ? `\\ts (${o.time.join(' ')}) ${pick ? '\\ac ' : ''}` : '') + b.map((t, j) => beat(t, o.instrument, j ? '' : c)).join(' ');
  });
  if (o.chords && k !== ch.length) throw Error(`${o.file}: ${k} bars, ${ch.length} chords`);
  const names = [...new Set(ch.filter(Boolean))].map(c => `\\chord ("${c}" ${I[o.instrument].t.map(() => 'x').join(' ')})`);
  fs.writeFileSync(new URL(o.file, OUT), [`\\title "${o.title}"`, `\\subtitle "${o.note}"`, `\\tempo ${o.tempo}`, `\\track "${o.instrument[0].toUpperCase() + o.instrument.slice(1)}" {instrument ${I[o.instrument].s}}`, '\\staff {score tabs}', `\\tuning (${I[o.instrument].t.join(' ')})`, ...names, `\\clef ${I[o.instrument].c}`, lines.join(' |\n')].join('\n') + '\n');
  LIST.push({ file: o.file, title: o.title, note: o.note, instrument: o.instrument, level: o.level, kind: o.kind });
}
const song = { kind: 'Song' }, ex = { kind: 'Exercise' }, G = { instrument: 'guitar' }, B = { instrument: 'bass' }, U = { instrument: 'ukulele' };
const ode1 = 'E4:q E4:q F4:q G4:q | G4:q F4:q E4:q D4:q | C4:q C4:q D4:q E4:q |';
LIST.push({ file: 'house-of-the-rising-sun.gp', title: 'House of the Rising Sun', note: 'Traditional, melody with bass notes', instrument: 'guitar', level: 'Easy', kind: 'Song' });
tab({ ...song, ...G, file: 'ode-to-joy.alphatex', title: 'Ode to Joy', note: 'Beethoven, melody', level: 'Beginner', tempo: 100, time: [4, 4],
  chords: 'C G C G C G C C G G G G C G C C',
  music: `${ode1} E4:q. D4:e D4:h | ${ode1} D4:q. C4:e C4:h | D4:q D4:q E4:q C4:q | D4:q E4:e F4:e E4:q C4:q | D4:q E4:e F4:e E4:q D4:q | C4:q D4:q G3:h | ${ode1} D4:q. C4:e C4:h` });
const gs = 'C4:h D4:q | E4:q. F#4:e E4:q | D4:h B3:q | G3:q. A3:e B3:q |', turn = 'C4:h A3:q | A3:q. G#3:e A3:q | B3:h G#3:q |', end = 'C4:q. B3:e A3:q | G#3:q. F#3:e G#3:q | A3:h. | A3:h.', cho = 'G4:h. | G4:q. F#4:e E4:q | D4:h B3:q | G3:q. A3:e B3:q |';
tab({ ...song, ...G, file: 'greensleeves.alphatex', title: 'Greensleeves', note: 'Traditional English, melody', level: 'Easy', tempo: 120, time: [3, 4],
  chords: 'Am Am G G Am Am E E Am Am G G Am E Am Am C C G G Am Am E E C C G G Am E Am Am',
  music: `A3:q | ${gs} ${turn} E3:h A3:q | ${gs} ${end} | ${cho} ${turn} E3:h. | ${cho} ${end}` });
const walk = r => r.map(x => x + ':e').join(' ');
const sp = []; for (let s = 6; s >= 1; s--) for (let f = 1; f <= 4; f++) sp.push(`${f}/${s}`);
const eights = a => { const r = []; for (let i = 0; i < a.length; i += 8) r.push(walk(a.slice(i, i + 8))); return r.join(' | '); };
tab({ ...ex, ...G, file: 'finger-walk.alphatex', title: 'Finger Walk', note: 'One finger per fret, every string', level: 'Beginner', tempo: 70, time: [4, 4], music: `${eights(sp)} | ${eights([...sp].reverse())} | 1/6:w` });
const box = [[6, 5, 8], [5, 5, 7], [4, 5, 7], [3, 5, 7], [2, 5, 8], [1, 5, 8]].flatMap(([s, a, b]) => [`${a}/${s}`, `${b}/${s}`]);
tab({ ...ex, ...G, file: 'a-minor-pentatonic.alphatex', title: 'A Minor Pentatonic', note: 'The first solo shape, at fret 5', level: 'Easy', tempo: 80, time: [4, 4], music: `${eights([...box, ...[...box].reverse()])} | 5/6:w` });
tab({ ...song, ...B, file: 'when-the-saints.alphatex', title: 'When the Saints Go Marching In', note: 'Traditional, melody on bass', level: 'Easy', tempo: 120, time: [4, 4],
  chords: 'G G G G G G D D7 G G7 C C G D7 G',
  music: 'G1:q B1:q C2:q | D2:w | r:q G1:q B1:q C2:q | D2:w | r:q G1:q B1:q C2:q | D2:h B1:h | G1:h B1:h | A1:w | r:q B1:q B1:q A1:q | G1:h. G1:q | B1:h D2:q D2:q | C2:w | r:h B1:q C2:q | D2:h B1:h | G1:h A1:h | G1:w' });
const A1 = 'A1:q C#2:q E2:q F#2:q', A2 = 'G2:q F#2:q E2:q C#2:q', D1 = 'D2:q F#2:q A2:q B2:q', D2 = 'C3:q B2:q A2:q F#2:q', E1 = 'E1:q G#1:q B1:q C#2:q';
tab({ ...ex, ...B, file: 'twelve-bar-walk.alphatex', title: 'Twelve-Bar Walk in A', note: 'Walking bass over a blues', level: 'Medium', tempo: 110, time: [4, 4], chords: 'A7 D7 A7 A7 D7 D7 A7 A7 E7 D7 A7 E7 A7',
  music: [A1, D1, A1, A2, D1, D2, A1, A2, E1, D1, A1, E1, 'A1:w'].join(' | ') });
const rfo = (s, f) => walk([`${f}/${s}`, `${f}/${s}`, `${f + 2}/${s - 1}`, `${f + 2}/${s - 1}`, `${f + 2}/${s - 2}`, `${f + 2}/${s - 2}`, `${f + 2}/${s - 1}`, `${f + 2}/${s - 1}`]);
tab({ ...ex, ...B, file: 'root-fifth-octave.alphatex', title: 'Root, Fifth, Octave', note: 'One hand shape, three chords', level: 'Beginner', tempo: 90, time: [4, 4], chords: 'G G C C D C G G', music: [rfo(4, 3), rfo(4, 3), rfo(3, 3), rfo(3, 3), rfo(3, 5), rfo(3, 3), rfo(4, 3), '3/4:w'].join(' | ') });
tab({ ...song, ...U, file: 'amazing-grace.alphatex', title: 'Amazing Grace', note: 'Traditional, melody', level: 'Easy', tempo: 90, time: [3, 4],
  chords: 'F F Bb F F F C C7 F F7 Bb F F C7 F F',
  music: 'C4:q | F4:h A4:e F4:e | A4:h G4:q | F4:h D4:q | C4:h C4:q | F4:h A4:e F4:e | A4:h G4:q | C5:h. | C5:h A4:q | C5:h A4:e F4:e | A4:h G4:q | F4:h D4:q | C4:h C4:q | F4:h A4:e F4:e | A4:h G4:q | F4:h. | F4:h.' });
const tw = 'C4:q C4:q G4:q G4:q | A4:q A4:q G4:h | F4:q F4:q E4:q E4:q | D4:q D4:q C4:h', tm = 'G4:q G4:q F4:q F4:q | E4:q E4:q D4:h';
tab({ ...song, ...U, file: 'twinkle-twinkle.alphatex', title: 'Twinkle, Twinkle, Little Star', note: 'Traditional, melody', level: 'Beginner', tempo: 100, time: [4, 4], chords: 'C F F G7 C C C C F F G7 C', music: [tw, tm, tm, tw].join(' | ') });
const roll = s => { const f = [...s]; return walk([4, 3, 2, 1, 4, 3, 2, 1].map(n => `${f[4 - n]}/${n}`)); };
tab({ ...ex, ...U, file: 'four-chord-roll.alphatex', title: 'Four-Chord Roll', note: 'Thumb and three fingers, one per string', level: 'Beginner', tempo: 70, time: [4, 4], chords: 'C Am F G7 C Am F G7 C', music: [...['0003', '2000', '2010', '0212', '0003', '2000', '2010', '0212'].map(roll), '3/1:w'].join(' | ') });
fs.writeFileSync(new URL('index.json', OUT), '[\n' + LIST.map(x => '  ' + JSON.stringify(x)).join(',\n') + '\n]\n');
console.log(LIST.length, 'tabs');
