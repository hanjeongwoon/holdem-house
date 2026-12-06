// Body-language poses for the realistic characters.
// Arm targets use "outward-positive" x: the rig mirrors them for the right arm.
// sp: 'chest' = relative to the upper chest, 'head' = relative to the head, default = character root.
// f / pn = finger direction / palm normal (optional; otherwise the hand follows the forearm).

const TABLE = { t: [.17, .875, .33], pole: [.6, -.5, -.7], f: [-.35, -.05, 1], pn: [0, -1, 0], curl: .3 };
const LAP = { t: [.13, .66, .22], pole: [.5, -.6, -.6], f: [-.3, -.5, 1], pn: [0, -1, .2], curl: .45 };

export function poseFor({ st = 0, e = null, tau = 0, rc = null, rt = 9, look = null, t = 0, seed = 0, self = false }) {
  const P = { shrug: 0, face: {}, sitSpeed: st > .5 ? 7 : 2.5, sit: 1 - st, lean: .16, rise: 0, back: 0, yaw: 0, pitch: .12, roll: 0, sway: 0, l: TABLE, r: TABLE, speed: 9 };
  const env = Math.min(1, tau * 3), I = e ? e.i : 0;
  // standing (all-in kick, or a big win): lean over the table on both fists
  if (st > .5) {
    P.lean = .42; P.pitch = .05; P.face = { ang: .7, frown: .25, bu: -.2 };
    P.l = P.r = { t: [.24, .9, .36], pole: [.7, 0, -.7], f: [-.2, 0, 1], pn: [0, -1, 0], curl: 1 };
  }
  // idle: breathing + glancing
  P.rise += Math.sin(t * 1.4 + seed) * .004;
  if (look) { P.yaw = -look[0]; P.pitch = .12 + look[1] * .9; }
  else P.yaw = Math.sin(t * .4 + seed) * .25;
  if (e) {
    P.yaw *= 1 - env * .7;
    if (e.type === 'win') {
      const f = 6 + 6 * I, pump = Math.sin(tau * f);
      if (I < .4) { // small fist pump
        P.r = { sp: 'chest', t: [.2, .12 + pump * .08, .3], pole: [.7, -.7, -.2], curl: 1, f: [-.3, 1, .2], pn: [-1, 0, -.2], speed: 14 };
        P.pitch -= .1 * env; P.face = { sl: .9, sr: .9, bu: .3, open: .15 };
      } else {       // both fists up in a V
        P.l = P.r = { sp: 'chest', t: [.33 + pump * .03, .72 + pump * .05, .12], pole: [1, -.2, -.3], curl: 1, f: [.2, 1, 0], pn: [0, 0, 1], speed: 14 };
        P.rise += Math.abs(Math.sin(tau * f * .6)) * .06 * I * env;
        P.lean -= .2 * I * env; P.pitch -= .4 * I * env;
        P.roll = Math.sin(tau * 5) * .15 * I * env; P.face = { sl: 1, sr: 1, open: .15 + .1 * Math.abs(Math.sin(tau * 7)), cl: .55, cr: .55, bu: .5 };
      }
    } else if (e.type === 'lose') {
      P.lean += (.12 + .3 * I) * env; P.pitch += (.3 + .35 * I) * env;
      if (I > .5) P.yaw = Math.sin(tau * 3.2) * .45 * (I - .3) * env;   // shaking head
      if (I > .65) { // hands on head
        P.l = P.r = { sp: 'head', t: [.13, .17, .0], pole: [1, .3, -.2], curl: .25, f: [-1, .45, 0], pn: [-.3, -1, 0], speed: 7 };
        P.face = { frown: 1, open: .12, ang: -1, cl: .7, cr: .7 };
      } else if (I > .35) { // face-palm
        P.r = { sp: 'head', t: [.04, .0, .16], pole: [.6, -.8, 0], curl: .2, f: [-.25, 1, 0], pn: [0, 0, -1], speed: 7 };
        P.face = { frown: .8, ang: -.8, cl: .4, cr: .4 };
      } else { // sigh, hands drop to the lap
        P.rise -= Math.max(0, Math.sin(tau * 1.5)) * .02;
        P.l = P.r = LAP; P.face = { frown: .55, ang: -.5, cl: .2, cr: .2 };
      }
    }
  }
  if (rc && rt < 3.2) {
    const sw = Math.sin(rt * 9), out = Math.min(1, (3.2 - rt) * 3); // out: ease back at the end
    switch (rc) {
      case 'laugh': { // head thrown back, belly held, fist pounding the table
        const b = Math.abs(Math.sin(rt * 13)), pound = Math.max(0, Math.sin(rt * 7.5));
        P.l = { sp: 'chest', t: [.1, -.34, .2], pole: [.8, -.6, -.3], f: [-1, -.2, .2], pn: [0, 0, -1], curl: .45 };
        P.r = { t: [.2, .9 + pound * .14, .34], pole: [.7, -.4, -.6], curl: 1, f: [-.3, -.2, 1], pn: [0, -1, 0], speed: 18 };
        P.lean = -.28 + Math.max(0, Math.sin(rt * 2.2)) * .45; P.pitch = -.45 + Math.max(0, Math.sin(rt * 2.2)) * .5;
        P.rise = b * .022; P.roll = Math.sin(rt * 3) * .12; P.shrug = b * .5;
        P.face = { sl: 1, sr: 1, open: .2 + .1 * b, cl: .8, cr: .8, bu: .5 }; break;
      }
      case 'thumbs': { // thumb pushed forward twice with a nod and a wink
        const push = Math.max(0, Math.sin(Math.min(rt, 1.6) * Math.PI * 2.5)) * .08;
        P.r = { sp: 'chest', t: [.13, .17, .4 + push], pole: [.8, -.6, -.2], f: [-1, 0, .15], pn: [0, 0, -1], curl: 1, thumb: true, speed: 14 };
        P.roll = -.14; P.pitch = -.05 + push * 1.5; P.lean = .05 + push; P.shrug = .25;
        P.face = { sl: 1, sr: .6, cl: 1, bu: .35 }; break;
      }
      case 'taunt': { // chin up, beckoning with the fingers, other hand on the hip
        const c = (Math.sin(rt * 9) + 1) / 2;
        P.r = { sp: 'chest', t: [.15, -.04, .44], pole: [.7, -.7, -.2], f: [-.1, .15, 1], pn: [0, 1, 0], fc: [c * .95, c * .95, c * .95, c * .95], curl: c, speed: 16 };
        P.l = { sp: 'chest', t: [.24, -.42, .0], pole: [1, 0, -.4], f: [-.3, -.8, .4], pn: [-1, 0, 0], curl: .8 };
        P.lean = -.18; P.pitch = -.3 + Math.sin(rt * 4.5) * .05; P.roll = .14; P.yaw = Math.sin(rt * 2) * .12; P.shrug = .3;
        P.face = { sl: 1, sr: -.3, ang: .9, bu: -.35, cr: .4 }; break;
      }
      case 'cry': { // sobbing into both hands, shoulders heaving, then a sniffly eye wipe
        const sob = Math.max(0, Math.sin(rt * 7));
        if (rt < 2.2) P.l = P.r = { sp: 'head', t: [.045, -.005, .17], pole: [.6, -.8, 0], curl: .15, f: [-.2, 1, 0], pn: [0, 0, -1], speed: 9 };
        else { P.r = { sp: 'head', t: [.03, .03, .16], pole: [.6, -.8, 0], curl: .7, f: [-1, .3, 0], pn: [0, 0, -1], speed: 10 }; }
        P.pitch = .38 + sob * .06; P.lean = .3; P.rise = sob * .014; P.shrug = .3 + sob * .5; P.yaw = Math.sin(rt * 2.3) * .1;
        P.face = { frown: 1, open: .12, ang: -1, cl: .9, cr: .9 }; break;
      }
      case 'point': { // pointing at the table, laughing
        const b = Math.abs(Math.sin(rt * 12));
        P.r = { sp: 'chest', t: [.1, .12, .56], pole: [.8, -.5, -.3], f: [-.1, .05, 1], pn: [0, -1, 0], fc: [0, 1, 1, 1], curl: 1, speed: 16 };
        P.l = { sp: 'chest', t: [.1, -.34, .2], pole: [.8, -.6, -.3], f: [-1, -.2, .2], pn: [0, 0, -1], curl: .45 };
        P.lean = .05 - b * .05; P.pitch = -.2; P.rise = b * .02; P.shrug = b * .4;
        P.face = { sl: 1, sr: 1, open: .2, cl: .7, cr: .7, bu: .5 }; break;
      }
      case 'yawn': { // big stretch, then a lazy hand over the mouth
        if (rt < 1.4) { P.l = P.r = { sp: 'chest', t: [.18, .78, .04], pole: [1, .2, -.4], f: [-.6, 1, 0], pn: [0, 1, 0], curl: .3, speed: 7 }; P.lean = -.25; P.pitch = -.45; P.shrug = .6; }
        else { P.r = { sp: 'head', t: [.02, -.06, .15], pole: [.7, -.7, 0], f: [-1, .25, 0], pn: [0, 0, -1], curl: .25, speed: 8 }; P.lean = -.1; P.pitch = -.2; P.roll = .12; }
        P.face = { open: .3, cl: 1, cr: 1, bu: .6, frown: .2 }; break;
      }
      case 'shush': { // index finger to the lips, eyes narrowed
        P.r = { sp: 'head', t: [.012, -.1, .16], pole: [.6, -.8, 0], f: [-.1, 1, .1], pn: [-1, 0, .2], fc: [0, 1, 1, 1], curl: 1, speed: 12 };
        P.lean = .12; P.pitch = .05; P.roll = -.08;
        P.face = { sl: .6, sr: .2, cl: .35, cr: .35, bu: .5 }; break;
      }
      case 'slowclap': { // sarcastic, very slow clap with a bored face
        const c = (Math.sin(rt * 4.2 - 1.6) + 1) / 2;
        P.l = P.r = { sp: 'chest', t: [.03 + c * .14, .14, .36], pole: [.8, -.6, -.3], f: [0, .55, 1], pn: [-1, 0, 0], curl: .1, speed: 14 };
        P.lean = -.12; P.pitch = -.12; P.roll = .16; P.yaw = .1;
        P.face = { sl: .25, sr: -.15, cl: .5, cr: .5, bu: -.1 }; break;
      }
      case 'money': { // rubbing thumb and fingers: "pay up"
        const r = Math.sin(rt * 14);
        P.r = { sp: 'chest', t: [.13, .06, .4], pole: [.8, -.6, -.3], f: [-.2, .5, 1], pn: [0, 1, 0], fc: [.5, .55, .6, .65], curl: .55, tuck: [.6 + r * .25, .35, -.6], tb: 0, speed: 16 };
        P.lean = .06; P.pitch = -.12; P.roll = -.1;
        P.face = { sl: 1, sr: .5, bu: .4 + Math.max(0, Math.sin(rt * 6)) * .6, cr: .25 }; break;
      }
      case 'shrug': { // palms up, shoulders up, "so what?"
        const sh = Math.min(1, rt * 3) * out;
        P.l = P.r = { sp: 'chest', t: [.33, .03, .3], pole: [1, -.5, -.3], f: [.5, .15, 1], pn: [0, 1, 0], curl: .15, speed: 9 };
        P.shrug = .9 * sh; P.roll = .2 * sh; P.pitch = -.1; P.lean = -.05;
        P.face = { sl: .4, sr: -.3, bu: 1, frown: .15 }; break;
      }
    }
  }
  // first person: my own win/lose emotions never put a hand where my eyes are (hands on head, face-palm)
  if (self && e && !(rc && rt < 3.2)) for (const k of ['l', 'r']) if (P[k].sp === 'head' || (P[k].sp === 'chest' && P[k].t[1] > .5)) P[k] = TABLE;
  // first person: lift my own gesturing hands into the camera's view
  if (self && rc && rt < 3.2 && ['thumbs', 'point', 'money', 'slowclap', 'shrug'].includes(rc)) for (const k of ['l', 'r']) if (P[k].sp === 'chest') P[k] = { ...P[k], t: [P[k].t[0] * .8, P[k].t[1] + .3, P[k].t[2] + .12] };
  return P;
}
