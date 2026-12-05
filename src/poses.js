// Body-language poses for the realistic characters.
// Arm targets use "outward-positive" x: the rig mirrors them for the right arm.
// sp: 'chest' = relative to the upper chest, 'head' = relative to the head, default = character root.
// f / pn = finger direction / palm normal (optional; otherwise the hand follows the forearm).

const TABLE = { t: [.17, .875, .33], pole: [.6, -.5, -.7], f: [-.35, -.05, 1], pn: [0, -1, 0], curl: .3 };
const LAP = { t: [.13, .66, .22], pole: [.5, -.6, -.6], f: [-.3, -.5, 1], pn: [0, -1, .2], curl: .45 };

export function poseFor({ st = 0, e = null, tau = 0, rc = null, rt = 9, look = null, t = 0, seed = 0, self = false }) {
  const P = { face: {}, sitSpeed: st > .5 ? 7 : 2.5, sit: 1 - st, lean: .16, rise: 0, back: 0, yaw: 0, pitch: .12, roll: 0, sway: 0, l: TABLE, r: TABLE, speed: 9 };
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
    const sw = Math.sin(rt * 9);
    switch (rc) {
      case 'clap': { const c = (Math.sin(rt * 16) + 1) / 2; P.l = P.r = { sp: 'chest', t: [.03 + c * .09, .18, .36], pole: [.8, -.6, -.3], f: [0, .55, 1], pn: [-1, 0, 0], curl: .1, speed: 22 }; P.pitch = 0; P.face = { sl: 1, sr: 1, open: .1, bu: .4, cl: .2, cr: .2 }; break; }
      case 'wave': P.r = { sp: 'chest', t: [.33, .46, .16], pole: [.9, -.6, -.2], f: [sw * .45, 1, 0], pn: [0, 0, 1], curl: 0, speed: 14 }; P.roll = .12; P.pitch = -.05; P.face = { sl: .8, sr: .8, bu: .6, open: .2 }; break;
      case 'thumbs': P.r = { sp: 'chest', t: [.13, .16, .42], pole: [.8, -.6, -.2], f: [-1, 0, .15], pn: [0, 0, -1], curl: 1, thumb: true, speed: 12 }; P.roll = -.1; P.pitch = -.05; P.face = { sl: .9, sr: .5, cl: 1, bu: .2 }; break;
      case 'taunt': {
        const c = (Math.sin(rt * 9) + 1) / 2;
        P.r = { sp: 'chest', t: [.16, -.06, .42], pole: [.7, -.7, -.2], f: [-.1, .1, 1], pn: [0, 1, 0], curl: c * .95, speed: 14 };
        P.l = { sp: 'chest', t: [.22, -.42, .02], pole: [1, 0, -.4], f: [-.3, -.8, .4], pn: [-1, 0, 0], curl: .8 };
        P.lean = -.15; P.pitch = -.25; P.roll = .12; P.face = { sl: 1, sr: -.2, ang: .9, bu: -.3, cr: .35 }; break;
      }
      case 'cry': P.face = { frown: 1, open: .12, ang: -1, cl: .9, cr: .9 }; P.l = P.r = { sp: 'head', t: [.045, -.005, .17], pole: [.6, -.8, 0], curl: .15, f: [-.2, 1, 0], pn: [0, 0, -1], speed: 9 }; P.pitch = .35; P.lean = .25; P.rise = Math.sin(rt * 22) * .006; break;
      case 'laugh': P.l = P.r = { sp: 'chest', t: [.1, -.36, .2], pole: [.8, -.6, -.3], f: [-1, -.2, .2], pn: [0, 0, -1], curl: .4 }; P.lean = -.2 + Math.abs(Math.sin(rt * 7)) * .25; P.pitch = -.35; P.rise = Math.abs(Math.sin(rt * 14)) * .02; P.face = { sl: 1, sr: 1, open: .15 + .12 * Math.abs(Math.sin(rt * 14)), cl: .75, cr: .75, bu: .4 }; break;
    }
  }
  // first person: lift my own gesturing hands into the camera's view
  if (self && rc && rt < 3.2 && ['thumbs', 'wave', 'clap'].includes(rc)) for (const k of ['l', 'r']) if (P[k].sp === 'chest') P[k] = { ...P[k], t: [P[k].t[0] * .8, P[k].t[1] + .3, P[k].t[2] + .12] };
  return P;
}
