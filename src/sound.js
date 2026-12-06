// Sound: synthesized effects + a quiet lounge loop (WebAudio, no files yet).
// Any effect can later be replaced by a recorded file: setSample(name, url).
let ctx = null, master = null, sfxBus = null, musicBus = null, verb = null;
let muted = (() => { try { return localStorage.getItem('khold-mute') === '1'; } catch { return false; } })();
let musicOn = (() => { try { return localStorage.getItem('khold-music') !== '0'; } catch { return true; } })();
const samples = {};
// recorded sounds: the asset pack's cues (some replace a synthesized sound, some play on top),
// and real chips + cards, cut into short pieces for single bets, gathers and sweeps
import sTap from '../assets/sounds/01_soft_ui_tap.wav';
import sConfirm from '../assets/sounds/02_confirm.wav';
import sNotify from '../assets/sounds/03_notification.wav';
import sAlert from '../assets/sounds/04_attention_alert.wav';
import sWhoosh from '../assets/sounds/05_ui_transition_whoosh.wav';
import sSuccess from '../assets/sounds/06_success_cue.wav';
import sChips from '../assets/sounds/chips.wav';
import sShuffle from '../assets/sounds/shuffle.wav';
const FILES = { turn: [sNotify, 'replace'], check: [sTap, 'replace'], allin: [sAlert, 'layer'], river: [sWhoosh, 'layer'], win: [sSuccess, 'layer'], confirm: [sConfirm, 'replace'], chipsRaw: [sChips, 'raw'], shuffleRaw: [sShuffle, 'raw'] };
const CHIP_SEGS = [[.08, .5], [.58, .5], [1.12, .55], [1.72, .25]];       // the four clusters of chip clicks in the recording
const SHUF_SEGS = [[.1, .25], [.45, .25], [.72, .38], [1.28, .3], [1.62, .3], [1.98, .3]];
const decoded = {};
function loadFiles() { for (const [k, [bytes]] of Object.entries(FILES)) ctx.decodeAudioData(bytes.slice().buffer).then(b => { decoded[k] = b; }).catch(() => { }); }
// play part of a recording, with short fades so a cut never clicks
function seg(buf, t, off, dur, vol = .8, rate = 1) {
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = buf; s.playbackRate.value = rate;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.setValueAtTime(vol, t + Math.max(.01, dur / rate - .04)); g.gain.linearRampToValueAtTime(0, t + dur / rate);
  s.connect(g).connect(sfxBus); const w = ctx.createGain(); w.gain.value = .15; g.connect(w).connect(verb);
  s.start(t, off, dur + .02); return true;
}
const pick = a => a[Math.floor(Math.random() * a.length)];
const rec = {
  shuffle: t => decoded.shuffleRaw && seg(decoded.shuffleRaw, t, 0, decoded.shuffleRaw.duration, .7),
  card: t => decoded.shuffleRaw && (([o]) => seg(decoded.shuffleRaw, t, o, .13, .45, 1.15 + Math.random() * .15))(pick(SHUF_SEGS)),
  flip: t => decoded.shuffleRaw && (([o]) => seg(decoded.shuffleRaw, t, o + .05, .09, .35, 1.3))(pick(SHUF_SEGS)),
  chip: t => decoded.chipsRaw && (([o, d]) => seg(decoded.chipsRaw, t, o, d * .6, .7, 1 + Math.random() * .1))(pick(CHIP_SEGS)),
  call: t => rec.chipPush(t),
  chipPush: t => decoded.chipsRaw && (([o, d]) => seg(decoded.chipsRaw, t + .2, o, d, .8))(pick(CHIP_SEGS.slice(0, 3))),
  allinPush: t => decoded.chipsRaw && seg(decoded.chipsRaw, t + .3, 0, decoded.chipsRaw.duration, 1),
  chipCollect: t => decoded.chipsRaw && seg(decoded.chipsRaw, t, .08, 1.0, .75),
  sweep: t => decoded.chipsRaw && seg(decoded.chipsRaw, t, 0, decoded.chipsRaw.duration, .9, .95),
};

export function unlock() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    master = ctx.createGain(); master.gain.value = muted ? 0 : .6; master.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.connect(master);
    musicBus = ctx.createGain(); musicBus.gain.value = musicOn ? .5 : 0; musicBus.connect(master);
    // small room reverb for the felt-and-wood feel
    verb = ctx.createConvolver(); const len = ctx.sampleRate * 1.2, b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3; }
    verb.buffer = b; const vg = ctx.createGain(); vg.gain.value = .18; verb.connect(vg).connect(master);
    startMusic(); loadFiles();
  }
  if (ctx.state === 'suspended') ctx.resume();
}
export const isMuted = () => muted;
export function setMuted(v) { muted = v; try { localStorage.setItem('khold-mute', v ? '1' : '0'); } catch { } if (master) master.gain.setTargetAtTime(v ? 0 : .6, ctx.currentTime, .05); }
export const isMusicOn = () => musicOn;
export function setMusic(v) { musicOn = v; try { localStorage.setItem('khold-music', v ? '1' : '0'); } catch { } if (musicBus) musicBus.gain.setTargetAtTime(v ? .5 : 0, ctx.currentTime, .3); }
// music dips (all-in, the river) and comes back
export function duck(level = .3, hold = 2, delay = 0) {
  if (!ctx || !musicOn) return;
  const t = ctx.currentTime + delay, g = musicBus.gain;
  g.cancelScheduledValues(t); g.setTargetAtTime(.5 * level, t, .08); g.setTargetAtTime(.5, t + hold, .6);
}
export function setSample(name, url) {
  fetch(url).then(r => r.arrayBuffer()).then(a => ctx && ctx.decodeAudioData(a)).then(b => { if (b) samples[name] = b; }).catch(() => { });
}

function noise(dur) {
  const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = ctx.createBufferSource(); s.buffer = b; return s;
}
function env(g, t, a, peak, dec) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + dec); }
function out(node, wet = 0) { node.connect(sfxBus); if (wet) { const w = ctx.createGain(); w.gain.value = wet; node.connect(w).connect(verb); } }
function tone(freq, t, dur, type = 'sine', vol = .3, slide = 0, wet = .3, bus) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  env(g, t, .005, vol, dur); o.connect(g); if (bus) g.connect(bus); else out(g, wet); o.start(t); o.stop(t + dur + .05);
}
function hiss(t, dur, freq, vol, q = 1, type = 'bandpass', wet = .2) {
  const n = noise(dur + .05), f = ctx.createBiquadFilter(), g = ctx.createGain();
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  env(g, t, .003, vol, dur); n.connect(f).connect(g); out(g, wet); n.start(t); n.stop(t + dur + .05);
}
// one clay chip landing on another: a short bright click with a woody body
function clack(t, v = 1) {
  const f = 3000 + Math.random() * 1600;
  tone(f, t, .035, 'sine', .1 * v, .92); tone(f * 1.47, t, .02, 'sine', .05 * v);
  hiss(t, .018, 5200, .22 * v, 3); hiss(t, .03, 1400, .08 * v, 2);
}

const S = {
  card: t => { hiss(t, .05, 3600, .55, .9); hiss(t + .012, .09, 1800, .18, .7, 'bandpass', .1); tone(180, t + .03, .05, 'sine', .08); },   // crisp snap + slide
  flip: t => { hiss(t, .04, 2800, .4, 1.2); hiss(t + .05, .03, 4200, .3, 1.5); tone(240, t + .05, .04, 'sine', .07); },
  shuffle: t => { for (let i = 0; i < 18; i++) hiss(t + i * .028, .035, 2600 + Math.random() * 1800, .2, 1); hiss(t + .55, .08, 900, .25, .8); },
  chip: (t, n = 3) => { for (let i = 0; i < n; i++) clack(t + i * .05 + Math.random() * .02, .9); },
  chipPush: t => { hiss(t, .32, 900, .12, .6, 'bandpass', .05); for (let i = 0; i < 4; i++) clack(t + .28 + i * .035 + Math.random() * .015, .8); },
  allinPush: t => { hiss(t, .55, 700, .2, .5, 'bandpass', .05); for (let i = 0; i < 10; i++) clack(t + .45 + i * .03 + Math.random() * .02, 1); },
  chipCollect: t => { hiss(t, .45, 800, .14, .5, 'bandpass', .05); for (let i = 0; i < 7; i++) clack(t + .15 + i * .06 + Math.random() * .03, .7); },
  sweep: t => { hiss(t, .7, 650, .2, .45, 'bandpass', .05); for (let i = 0; i < 14; i++) clack(t + .1 + i * .045 + Math.random() * .03, .8); },
  check: t => { // two knuckle knocks on the felt
    for (const d of [0, .13]) { tone(120, t + d, .09, 'sine', .5, .7, .2); hiss(t + d, .03, 600, .35, 1.2, 'lowpass'); }
  },
  fold: t => { hiss(t, .25, 1500, .25, .5); },
  allin: t => { // heavy low hit
    tone(55, t, 1.4, 'sine', .55, .55, .5); tone(82, t, 1.0, 'triangle', .25, .6, .5); hiss(t, .5, 180, .5, .7, 'lowpass', .4);
    tone(110, t + .02, .6, 'sawtooth', .06, .5, .3);
  },
  river: t => { // short musical tension: low pulse + rising string-ish swell
    for (let i = 0; i < 4; i++) tone(65.4, t + i * .42, .3, 'sine', .3, 1, .3);
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = o2.type = 'sawtooth'; o.frequency.setValueAtTime(196, t); o2.frequency.setValueAtTime(207.6, t);
    f.type = 'lowpass'; f.frequency.setValueAtTime(400, t); f.frequency.linearRampToValueAtTime(2200, t + 1.7);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.06, t + 1.5); g.gain.linearRampToValueAtTime(0, t + 1.9);
    o.connect(f); o2.connect(f); f.connect(g); out(g, .6); o.start(t); o2.start(t); o.stop(t + 2); o2.stop(t + 2);
  },
  call: t => { S.chip(t, 2); },
  turn: t => { tone(880, t, .1, 'sine', .12); tone(1320, t + .09, .16, 'sine', .1); },
  win: t => { // fanfare + chips (the recorded success cue plays on top)
    [[523, 0], [659, .12], [784, .24], [1047, .4]].forEach(([f, d]) => { tone(f, t + d, .5, 'sawtooth', .07, 1, .5); tone(f / 2, t + d, .5, 'triangle', .08, 1, .5); });
    [523, 659, 784, 1047].forEach(f => tone(f, t + .62, 1.1, 'triangle', .07, 1, .6));
    play('sweep', t - ctx.currentTime + .5);
  },
  lose: t => { [392, 349, 311].forEach((f, i) => tone(f, t + i * .28, .6, 'triangle', .1, 1, .6)); tone(196, t + .84, 1.2, 'sine', .12, 1, .6); },
  pop: t => { tone(600, t, .08, 'sine', .15, 1.8); },
};

export function play(name, delay = 0, arg) {
  if (muted || !ctx || ctx.state !== 'running') return;
  try {
    const t = ctx.currentTime + delay;
    if (samples[name]) { const s = ctx.createBufferSource(); s.buffer = samples[name]; s.connect(sfxBus); s.start(t); return; }
    if (rec[name]?.(t)) return;                          // real chips / cards
    const f = FILES[name];
    if (f && decoded[name]) { const s = ctx.createBufferSource(), g = ctx.createGain(); g.gain.value = .7; s.buffer = decoded[name]; s.connect(g).connect(sfxBus); s.start(t); if (f[1] === 'replace') return; }
    S[name]?.(t, arg);
  } catch { }
}

// ---- a quiet lounge loop: soft electric-piano chords, upright-ish bass, brushed hats ----
function startMusic() {
  if (samples.music) return;
  const bpm = 84, beat = 60 / bpm, bar = beat * 4;
  const prog = [ // ii-V-I-VI in D minor-ish, jazzy voicings (Hz)
    { b: 73.4, c: [261.6, 349.2, 440, 523.3] }, { b: 98, c: [246.9, 349.2, 392, 493.9] },
    { b: 65.4, c: [246.9, 329.6, 392, 493.9] }, { b: 110, c: [277.2, 349.2, 392, 466.2] },
  ];
  let next = ctx.currentTime + .3, i = 0;
  const ep = (f, t, d, v) => { // electric piano: sine + soft bell partial with tremolo
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), tr = ctx.createOscillator(), tg = ctx.createGain();
    o.frequency.value = f; o2.frequency.value = f * 3.01; o2.type = 'sine';
    const g2 = ctx.createGain(); g2.gain.value = .12; o2.connect(g2).connect(g);
    tr.frequency.value = 4.5; tg.gain.value = v * .25; tr.connect(tg).connect(g.gain);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .02); g.gain.exponentialRampToValueAtTime(v * .35, t + .5); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    o.connect(g); g.connect(musicBus); const w = ctx.createGain(); w.gain.value = .5; g.connect(w).connect(verb);
    for (const x of [o, o2, tr]) { x.start(t); x.stop(t + d + .05); }
  };
  const sched = () => {
    while (next < ctx.currentTime + 1.5) {
      const ch = prog[i % prog.length], t = next;
      ch.c.forEach((f, k) => ep(f, t + k * .012, bar * .9, .028));
      if (i % 2) ch.c.slice(1).forEach((f, k) => ep(f, t + beat * 2.5 + k * .01, beat * 1.2, .018));
      // walking bass
      const walk = [ch.b, ch.b * 1.26, ch.b * 1.5, ch.b * 1.33];
      walk.forEach((f, k) => tone(f, t + k * beat, beat * .9, 'triangle', .09, 1, 0, musicBus));
      // brushes: swung ride/hat
      for (let k = 0; k < 4; k++) for (const sw of [0, .66]) {
        const tt = t + (k + sw) * beat, n = noise(.12), f = ctx.createBiquadFilter(), g = ctx.createGain();
        f.type = 'highpass'; f.frequency.value = 6000; env(g, tt, .004, sw ? .012 : .02, sw ? .06 : .1);
        n.connect(f).connect(g).connect(musicBus); n.start(tt); n.stop(tt + .15);
      }
      next += bar; i++;
    }
  };
  sched(); setInterval(sched, 500);
}
