// Synthesized sound effects (WebAudio, no files)
let ctx = null, master = null;
let muted = (() => { try { return localStorage.getItem('khold-mute') === '1'; } catch { return false; } })();

export function unlock() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    master = ctx.createGain(); master.gain.value = .55; master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
}
export const isMuted = () => muted;
export function setMuted(v) { muted = v; try { localStorage.setItem('khold-mute', v ? '1' : '0'); } catch { } }

function noise(dur) {
  const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = ctx.createBufferSource(); s.buffer = b; return s;
}
function env(g, t, a, peak, dec) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + dec); }
function tone(freq, t, dur, type = 'sine', vol = .3, slide = 0) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  env(g, t, .005, vol, dur); o.connect(g).connect(master); o.start(t); o.stop(t + dur + .05);
}
function hiss(t, dur, freq, vol, q = 1) {
  const n = noise(dur + .05), f = ctx.createBiquadFilter(), g = ctx.createGain();
  f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  env(g, t, .004, vol, dur); n.connect(f).connect(g).connect(master); n.start(t); n.stop(t + dur + .05);
}

const S = {
  card: t => { hiss(t, .07, 3200, .5, .8); hiss(t + .02, .05, 1500, .25); },
  flip: t => { hiss(t, .05, 2600, .45); tone(900, t + .01, .04, 'triangle', .06); },
  chip: (t, n = 3) => { for (let i = 0; i < n; i++) { const tt = t + i * .045 + Math.random() * .02; tone(2400 + Math.random() * 900, tt, .06, 'sine', .12); hiss(tt, .03, 6000, .12, 2); } },
  check: t => { tone(160, t, .08, 'sine', .45); hiss(t, .04, 800, .3, 1.5); tone(150, t + .13, .08, 'sine', .4); hiss(t + .13, .04, 800, .25, 1.5); },
  fold: t => { hiss(t, .22, 1800, .35, .5); },
  allin: t => { tone(110, t, .5, 'sawtooth', .18, .5); hiss(t, .4, 400, .4, .7); S.chip(t + .05, 9); tone(220, t + .1, .35, 'square', .06, 1.5); },
  turn: t => { tone(880, t, .12, 'sine', .18); tone(1320, t + .1, .18, 'sine', .15); },
  win: t => { [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * .09, .3, 'triangle', .18)); S.chip(t + .3, 8); },
  lose: t => { [392, 370, 330, 262].forEach((f, i) => tone(f, t + i * .16, .32, 'triangle', .14)); },
  pop: t => { tone(600, t, .08, 'sine', .2, 1.8); },
  shuffle: t => { for (let i = 0; i < 10; i++) hiss(t + i * .035, .04, 2500 + Math.random() * 1500, .25); },
};

export function play(name, delay = 0, arg) {
  if (muted || !ctx || ctx.state !== 'running' || !S[name]) return;
  try { S[name](ctx.currentTime + delay, arg); } catch { }
}
