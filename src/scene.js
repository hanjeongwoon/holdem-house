// First-person 3D poker room: a dim, upscale card room with a dealer.
import * as THREE from 'three';
import { buildAvatar, avatarKey } from './avatar.js';
import { poseFor } from './poses.js';

const TABLE_Y = .76, FELT_R = 1.22, SEAT_R = 1.86, AV_R = 1.64, EYE_Y = 1.36, MAX = 6;
// the dealer sits right at the rail (like a poker-room dealer) so the hands work on the felt; to reach the board
// he comes half up off the stool and leans over
const DEALER_R = 1.45, DEALER_LEAN = .3, DEALER_SIT = 1;
const REACH_POSE = { lean: .6, sit: .6, rise: 0, back: .1 };
const SEAT_DEG = [0, 52, 102, 146, 236, 298];   // by seat order from mine; the dealer is at 180
const SUIT = { s: '♠', h: '♥', d: '♦', c: '♣' };
const RANK = r => r === 'T' ? '10' : r;
const HOLE = [.15, .21], BOARD = [.17, .238];           // card sizes (w, h)
// the board is laid out in front of the dealer, within reach of his hands (as on a real oval table); the pot sits
// between the board and the middle of the table
const BOARD_Z = -.66, POT_AT = new THREE.Vector3(0, TABLE_Y, -.22);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TS = Math.min(8, +new URLSearchParams(location.search).get('ts') || 1);   // test-only time scale (slow software rendering)
const PITCH = { hold: .2 };   // how long a card rides in the dealer's hand before it is let go
const ease = p => 1 - (1 - p) ** 3, easeIO = p => p < .5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2;

// ---------- cards ----------
const texCache = new Map();
function cardTex(card) {
  if (texCache.has(card)) return texCache.get(card);
  const c = document.createElement('canvas'); c.width = 180; c.height = 252;
  const x = c.getContext('2d');
  x.fillStyle = '#fbfaf6'; x.beginPath(); x.roundRect(0, 0, 180, 252, 14); x.fill();
  if (card === '??') {
    x.fillStyle = '#7d1420'; x.beginPath(); x.roundRect(9, 9, 162, 234, 9); x.fill();
    x.strokeStyle = 'rgba(232,196,120,.5)'; x.lineWidth = 2;
    for (let i = -260; i < 260; i += 14) { x.beginPath(); x.moveTo(9 + i, 9); x.lineTo(171 + i, 243); x.stroke(); x.beginPath(); x.moveTo(171 - i, 9); x.lineTo(9 - i, 243); x.stroke(); }
    x.strokeStyle = '#e8c478'; x.lineWidth = 4; x.strokeRect(20, 20, 140, 212);
    x.fillStyle = '#7d1420'; x.beginPath(); x.ellipse(90, 126, 34, 44, 0, 0, Math.PI * 2); x.fill(); x.stroke();
    x.fillStyle = '#e8c478'; x.font = 'bold 40px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('H', 90, 128);
  } else {
    const red = card[1] === 'h' || card[1] === 'd';
    const idx = () => { x.font = 'bold 44px Georgia, serif'; x.textAlign = 'center'; x.fillText(RANK(card[0]), 28, 50); x.font = '36px serif'; x.fillText(SUIT[card[1]], 28, 88); };
    x.fillStyle = red ? '#c8102e' : '#16161a';
    idx(); x.save(); x.translate(180, 252); x.rotate(Math.PI); idx(); x.restore();   // index in both corners
    x.font = '110px serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(SUIT[card[1]], 90, 130);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  texCache.set(card, t); return t;
}
const cardMats = new Map();
const cardMat = card => { if (!cardMats.has(card)) cardMats.set(card, new THREE.MeshStandardMaterial({ map: cardTex(card), roughness: .5 })); return cardMats.get(card); };
// a card lying flat: face up at rotation 0, top edge toward -z. `pivot` puts the origin on the top edge (for peeking).
function flatCard(card, [w, h], pivot = false) {
  const g = new THREE.Group(), inner = new THREE.Group(), geo = new THREE.PlaneGeometry(w, h);
  const front = new THREE.Mesh(geo, cardMat(card)), back = new THREE.Mesh(geo, cardMat('??'));
  back.rotation.y = Math.PI; inner.add(front, back); inner.rotation.x = -Math.PI / 2;
  front.castShadow = back.castShadow = true;
  const hold = new THREE.Group(); hold.add(inner); if (pivot) inner.position.z = h / 2;
  g.add(hold); g.userData = { card, hold, inner, front, pivot }; if (pivot) front.material = peekMat(card); return g;
}
function setCardFace(g, card) { g.userData.card = card; g.userData.front.material = g.userData.pivot ? peekMat(card) : cardMat(card); }
// my own cards: the face catches a little light when I lift them (it faces the shadowed side)
function peekMat(card) { const m = cardMat(card).clone(); m.emissive = new THREE.Color(0xffffff); m.emissiveMap = m.map; m.emissiveIntensity = 0; m.userData.peek = true; return m; }

function textSprite(lines, opts = {}) {
  const W = 512, H = opts.h || 160;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = opts.bg || 'rgba(12,16,14,.78)';
  x.beginPath(); x.roundRect(6, 6, W - 12, H - 12, 28); x.fill();
  if (opts.border) { x.strokeStyle = opts.border; x.lineWidth = 8; x.stroke(); }
  x.textAlign = 'center'; x.textBaseline = 'middle';
  const n = lines.length;
  lines.forEach((l, i) => {
    x.font = `${l.b ? 'bold ' : ''}${l.s || 48}px "Noto Sans KR", "Apple SD Gothic Neo", sans-serif`;
    x.fillStyle = l.c || '#fff';
    x.fillText(l.t, W / 2, H * (i + .5) / n + 2);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  s.renderOrder = 10;
  const sc = opts.scale || .62; s.scale.set(sc, sc * H / W, 1);
  return s;
}
function glowSprite(color, size, op = .8) {
  if (!glowSprite.tex) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64); glowSprite.tex = new THREE.CanvasTexture(c);
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite.tex, color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.setScalar(size); return s;
}

// ---------- chips ----------
const DENOMS = [[25000, '#2f8fb5'], [5000, '#c23a7a'], [1000, '#d4a017'], [500, '#6a2fa8'], [100, '#1b1b1d'], [25, '#1d7f46'], [5, '#b5202a'], [1, '#e9e5da']];
// how many chips an amount should look like: grows with the amount (in big blinds), so 10,000 looks clearly bigger than 1,000
// (big amounts get bigger chips rather than ever more of them, so a stack stays a few neat columns)
const chipCount = (amount, bb, cap) => Math.max(1, Math.min(cap, Math.round(3 * Math.pow(Math.max(1, amount / Math.max(1, bb)), .45))));
const CHIP_R = .026, CHIP_H = .0062;
const chipGeo = new THREE.CylinderGeometry(CHIP_R, CHIP_R, CHIP_H, 28);
const chipMatCache = new Map();
function chipMats(col) {
  if (chipMatCache.has(col)) return chipMatCache.get(col);
  const light = col === '#e9e5da', ins = light ? '#2a63c9' : '#f3efe6';
  const side = document.createElement('canvas'); side.width = 256; side.height = 16; let x = side.getContext('2d');
  x.fillStyle = col; x.fillRect(0, 0, 256, 16); x.fillStyle = ins; for (let i = 0; i < 8; i++) x.fillRect(i * 32 + 8, 0, 14, 16);
  const top = document.createElement('canvas'); top.width = top.height = 128; x = top.getContext('2d');
  x.fillStyle = col; x.fillRect(0, 0, 128, 128);
  x.strokeStyle = ins; x.lineWidth = 12; x.setLineDash([16, 14]); x.beginPath(); x.arc(64, 64, 56, 0, Math.PI * 2); x.stroke();
  x.setLineDash([]); x.lineWidth = 3; x.beginPath(); x.arc(64, 64, 36, 0, Math.PI * 2); x.stroke();
  x.fillStyle = light ? '#d8d2c4' : 'rgba(255,255,255,.12)'; x.beginPath(); x.arc(64, 64, 34, 0, Math.PI * 2); x.fill();
  const mk = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshStandardMaterial({ map: t, roughness: .42, metalness: .05 }); };
  const m = [mk(side), mk(top), mk(top)]; chipMatCache.set(col, m); return m;
}
// break an amount into a good-looking pile of chips (enough chips to read as a stack, not thousands)
function breakdown(amount, target = 26, cap = 90) {
  const n = DENOMS.map(() => 0); let rest = Math.max(0, Math.floor(amount));
  DENOMS.forEach(([d], i) => { n[i] = Math.floor(rest / d); rest -= n[i] * d; });
  let total = n.reduce((a, b) => a + b, 0);
  for (let guard = 0; guard < 200 && total < target; guard++) {
    const i = n.findIndex((c, j) => c > 0 && j < DENOMS.length - 1);
    if (i < 0) break;
    const k = DENOMS[i][0] / DENOMS[i + 1][0];
    if (total - 1 + k > cap) break;
    n[i]--; n[i + 1] += k; total += k - 1;
  }
  return n;
}
// columns of chips; layout 'row' (player stack: 2 rows of columns) or 'pile' (pot: a cluster)
function chipPile(amount, layout = 'row', opts = {}) {
  const g = new THREE.Group(); g.userData.amount = amount;
  if (amount <= 0) return g;
  const cap = opts.cap ?? (layout === 'pile' ? 90 : 64);
  const n = breakdown(amount, chipCount(amount, opts.bb || 20, cap), cap);
  // columns of one colour each; the few odd chips of small denominations go together on one short mixed column
  const cols = []; const H = opts.colH ?? 20, odds = [];
  DENOMS.forEach(([, c], i) => { let k = n[i]; if (k > 0 && k < 4 && layout === 'row') { for (let j = 0; j < k; j++) odds.push(c); return; } while (k > 0) { const m = Math.min(H, k); cols.push(Array(m).fill(c)); k -= m; } });
  for (let i = 0; i < odds.length; i += H) cols.push(odds.slice(i, i + H));
  const pos = [], sp = CHIP_R * 2.15;
  if (layout === 'row') { const per = Math.max(2, Math.ceil(cols.length / 2)); cols.forEach((_, i) => pos.push([((i % per) - (per - 1) / 2) * sp, Math.floor(i / per) * sp])); }
  else { let ring = 0, idx = 0; cols.forEach(() => { if (idx === 0 && ring === 0) { pos.push([0, 0]); ring = 1; idx = 0; return; } const m = 6 * ring, a = idx / m * Math.PI * 2 + ring * .3; pos.push([Math.cos(a) * sp * ring, Math.sin(a) * sp * ring]); if (++idx >= m) { ring++; idx = 0; } }); }
  const byCol = new Map();   // colour -> [[x, z, height index]]
  cols.forEach((col, i) => col.forEach((c, h) => { if (!byCol.has(c)) byCol.set(c, []); byCol.get(c).push([pos[i][0], pos[i][1], h]); }));
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), s1 = V(1, 1, 1);
  for (const [c, list] of byCol) {
    const im = new THREE.InstancedMesh(chipGeo, chipMats(c), list.length); let j = 0;
    for (const [px, pz, h] of list) {
      q.setFromAxisAngle(V(0, 1, 0), Math.random() * 6.28);
      M.compose(V(px + (Math.random() - .5) * .0016, CHIP_H / 2 + h * CHIP_H, pz + (Math.random() - .5) * .0016), q, s1); im.setMatrixAt(j++, M);
    }
    im.castShadow = true; im.receiveShadow = true; g.add(im);
  }
  return g;
}

// ---------- the scene ----------
export class PokerScene {
  constructor(canvas, { onLook, onSfx, onFx } = {}) {
    this.canvas = canvas; this.onLook = onLook; this.onSfx = onSfx || (() => { }); this.onFx = onFx || (() => { });
    this.tweens = [];
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true });
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.1;
    const s = this.scene = new THREE.Scene();
    s.background = new THREE.Color(0x070605); s.fog = new THREE.Fog(0x070605, 5, 13);
    this.cam = new THREE.PerspectiveCamera(68, 1, .05, 50); this.cam.rotation.order = 'YXZ';
    this.yaw = 0; this.pitch = 0; this.mySeat = -1;
    this.clock = new THREE.Clock(); this.T = 0;   // T: scene time (advances with the animation, even at low frame rates)
    this.buildRoom();
    this.world = new THREE.Group(); s.add(this.world);
    this.seatObjs = [];
    for (let i = 0; i < MAX; i++) { const g = new THREE.Group(); this.world.add(g); this.seatObjs.push({ g, key: '', tagKey: '', avatar: null, tag: null, cards: [], betG: null, bet: 0, stackG: null, shown: -1, act: null }); }
    this.tableG = new THREE.Group(); this.world.add(this.tableG);   // cards + chips on the felt
    this.board = []; this.potG = null; this.pot = 0; this.potShown = 0; this.handNum = -1;
    this.button = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, .012, 32), new THREE.MeshStandardMaterial({ color: 0xf6f3ea, roughness: .3 }));
    const bt = textSprite([{ t: 'D', s: 120, b: true, c: '#111' }], { bg: 'rgba(0,0,0,0)', h: 160, scale: .08 }); bt.position.y = .02; this.button.add(bt);
    this.button.castShadow = true; this.world.add(this.button);
    this.turnRing = new THREE.Mesh(new THREE.TorusGeometry(.2, .006, 8, 64), new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: .7 }));
    this.turnRing.rotation.x = Math.PI / 2; this.turnRing.visible = false; this.world.add(this.turnRing);
    this.potLabel = textSprite([{ t: '', s: 60 }], { h: 100, scale: .4 }); this.potLabel.visible = false; this.world.add(this.potLabel);
    this.looks = {};
    this.scene.add(this.cam);
    // the dealer
    this.dealer = buildAvatar({ body: 'm', skin: '#e8bf9f', hair: 'side', hairColor: '#1b1b1f', outfit: 'suit', top: '#141416', acc: 'bowtie', head: 'oval', facial: 'none', eyeColor: 'dark', brows: 'normal' });
    this.world.add(this.dealer); this.dq = [];
    this.deck = new THREE.Mesh(new THREE.BoxGeometry(HOLE[0], .022, HOLE[1]), [cardSide(), cardSide(), cardMatTop(), cardSide(), cardSide(), cardSide()]);
    this.deck.castShadow = true; this.world.add(this.deck);
    this.burnG = new THREE.Group(); this.world.add(this.burnG);
    // the chip rake: a dark wooden stick with a flat brass-edged head
    const wood = new THREE.MeshStandardMaterial({ color: 0x3a2312, roughness: .5 });
    this.rakeStick = new THREE.Mesh(new THREE.CylinderGeometry(.007, .009, 1, 10), wood); this.rakeStick.castShadow = true;
    this.rakeTip = new THREE.Group();
    const blade = new THREE.Mesh(new THREE.BoxGeometry(.2, .022, .012), wood); blade.position.y = .011; blade.castShadow = true;
    const edge = new THREE.Mesh(new THREE.BoxGeometry(.2, .004, .014), new THREE.MeshStandardMaterial({ color: 0xc9a24a, metalness: .7, roughness: .3 })); edge.position.y = .002;
    this.rakeTip.add(blade, edge); this.world.add(this.rakeStick, this.rakeTip);
    this.rakeHead = V();
    this.bindControls();
    const ro = this.ro = new ResizeObserver(() => this.resize()); ro.observe(canvas);
    this.resize();
    this.placeFixed();
    const loop = () => { this.raf = requestAnimationFrame(loop); this.frame(); };
    loop();
  }

  buildRoom() {
    const s = this.scene;
    s.add(new THREE.HemisphereLight(0xffd9a8, 0x0d0907, .22));
    // the one pool of light over the table
    const spot = this.spot = new THREE.SpotLight(0xffe2b0, 30, 8, .62, .55, 1.5);
    spot.position.set(0, 3.0, 0); spot.target.position.set(0, 0, 0);
    spot.castShadow = true; spot.shadow.mapSize.set(2048, 2048); spot.shadow.bias = -.0004; spot.shadow.radius = 3;
    s.add(spot, spot.target);
    const warm = new THREE.PointLight(0xff9a4a, 3.5, 9, 1.6); warm.position.set(0, 2.2, 3.2); s.add(warm);
    // casino carpet
    const fc = document.createElement('canvas'); fc.width = fc.height = 256; const fx = fc.getContext('2d');
    fx.fillStyle = '#2a0c10'; fx.fillRect(0, 0, 256, 256);
    fx.strokeStyle = 'rgba(201,150,70,.35)'; fx.lineWidth = 3;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { fx.beginPath(); fx.arc(32 + i * 64, 32 + j * 64, 18, 0, Math.PI * 2); fx.stroke(); fx.beginPath(); fx.moveTo(i * 64, j * 64 + 32); fx.lineTo(i * 64 + 32, j * 64); fx.lineTo(i * 64 + 64, j * 64 + 32); fx.lineTo(i * 64 + 32, j * 64 + 64); fx.closePath(); fx.stroke(); }
    const ft = new THREE.CanvasTexture(fc); ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.repeat.set(14, 14); ft.colorSpace = THREE.SRGBColorSpace;
    const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 64), new THREE.MeshStandardMaterial({ map: ft, roughness: .95 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; s.add(floor);
    // dark wood-panelled walls with brass trim and warm sconces
    const wallM = new THREE.MeshStandardMaterial({ color: 0x24140c, roughness: .75 });
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 5, 64, 1, true), new THREE.MeshStandardMaterial({ color: 0x160c07, side: THREE.BackSide, roughness: .9 }));
    wall.position.y = 2.5; s.add(wall);
    const brass = new THREE.MeshStandardMaterial({ color: 0xc9a24a, metalness: .8, roughness: .3 });
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * Math.PI * 2, R = 7.85;
      const pnl = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 2.3), wallM); pnl.position.set(Math.sin(a) * R, 1.6, Math.cos(a) * R); pnl.lookAt(0, 1.6, 0); s.add(pnl);
      const tr = new THREE.Mesh(new THREE.PlaneGeometry(3.4, .04), brass); tr.position.set(Math.sin(a) * (R - .02), 2.85, Math.cos(a) * (R - .02)); tr.lookAt(0, 2.85, 0); s.add(tr);
      if (i % 2) { const sc = glowSprite(0xffb867, .9, .55); sc.position.set(Math.sin(a + .22) * (R - .15), 2.4, Math.cos(a + .22) * (R - .15)); s.add(sc); const b = new THREE.Mesh(new THREE.SphereGeometry(.05, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd9a0 })); b.position.copy(sc.position); s.add(b); }
    }
    // chandeliers
    for (const [x, z] of [[-3.6, -3.4], [3.8, -2.6], [0, -5.4], [-4.6, 2.8], [4.4, 3.6]]) {
      const c = new THREE.Group(); c.position.set(x, 3.6, z); s.add(c);
      { const rod = new THREE.Mesh(new THREE.CylinderGeometry(.006, .006, 1.4), brass); rod.position.y = .7; c.add(rod); }
      for (let k = 0; k < 3; k++) for (let j = 0; j < 8 - k * 2; j++) {
        const a = j / (8 - k * 2) * Math.PI * 2, rr = .5 - k * .15;
        const b = new THREE.Mesh(new THREE.SphereGeometry(.03, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff0d0 })); b.position.set(Math.cos(a) * rr, -k * .18, Math.sin(a) * rr); c.add(b);
      }
      const gl = glowSprite(0xffcf8a, 2.6, .5); gl.position.y = -.15; c.add(gl);
    }
    // the bar: counter + lit shelves of bottles
    const bar = new THREE.Group(); bar.position.set(0, 0, -7.2); s.add(bar);
    const ctr = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.05, .6), new THREE.MeshStandardMaterial({ color: 0x2c160b, roughness: .4 })); ctr.position.set(0, .525, .9); bar.add(ctr);
    const top = new THREE.Mesh(new THREE.BoxGeometry(5.3, .05, .7), new THREE.MeshStandardMaterial({ color: 0x0e0b0a, roughness: .2, metalness: .3 })); top.position.set(0, 1.07, .9); bar.add(top);
    const shelfBack = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.9), new THREE.MeshStandardMaterial({ color: 0x3a1d0e, emissive: 0x5a2a0c, emissiveIntensity: .35 })); shelfBack.position.set(0, 2.1, .02); bar.add(shelfBack);
    const bCols = [0x2f6b2a, 0x7a3b10, 0xc8a050, 0x5a1020, 0x1f3f6a, 0x9a7a40, 0xdedede];
    for (let row = 0; row < 3; row++) {
      const sh = new THREE.Mesh(new THREE.BoxGeometry(4.8, .03, .2), brass); sh.position.set(0, 1.45 + row * .52, .12); bar.add(sh);
      for (let k = 0; k < 18; k++) {
        const hh = .24 + Math.random() * .14, m = new THREE.MeshStandardMaterial({ color: bCols[(k * 3 + row) % bCols.length], roughness: .15, metalness: .1, emissive: bCols[(k * 3 + row) % bCols.length], emissiveIntensity: .35, transparent: true, opacity: .9 });
        const b = new THREE.Mesh(new THREE.CylinderGeometry(.035, .04, hh, 10), m); b.position.set(-2.2 + k * .26 + Math.random() * .04, 1.47 + row * .52 + hh / 2, .12); bar.add(b);
        const nk = new THREE.Mesh(new THREE.CylinderGeometry(.012, .02, .08, 8), m); nk.position.set(b.position.x, b.position.y + hh / 2 + .04, .12); bar.add(nk);
      }
    }
    const bg = glowSprite(0xff9b4a, 4.5, .35); bg.position.set(0, 2.1, .4); bar.add(bg);
    // other tables in the room (dim, with their own lamps and a few players)
    const silM = new THREE.MeshStandardMaterial({ color: 0x0b0a0a, roughness: .9 });
    for (const [x, z, n] of [[-4.8, -1.2, 5], [4.9, .2, 4], [-3.2, 4.6, 3], [3.6, -5.4, 4]]) {
      const g = new THREE.Group(); g.position.set(x, 0, z); s.add(g);
      const fe = new THREE.Mesh(new THREE.CylinderGeometry(.95, .95, .06, 40), new THREE.MeshStandardMaterial({ color: 0x0b4a2c, roughness: .95 })); fe.position.y = .74; g.add(fe);
      const ra = new THREE.Mesh(new THREE.TorusGeometry(1.0, .07, 10, 40), new THREE.MeshStandardMaterial({ color: 0x1a0d07 })); ra.rotation.x = Math.PI / 2; ra.position.y = .77; g.add(ra);
      const lp = glowSprite(0xffd9a0, 2.6, .55); lp.position.y = 2.2; g.add(lp);
      const pool = glowSprite(0x2f9a5a, 2.2, .35); pool.position.y = .8; g.add(pool);
      for (let k = 0; k < n; k++) {   // empty chairs only: the only person working in the room is our dealer
        const a = k / n * Math.PI * 2 + x, ch = new THREE.Mesh(new THREE.BoxGeometry(.42, .9, .08), silM);
        ch.position.set(Math.sin(a) * 1.4, .45, Math.cos(a) * 1.4); ch.rotation.y = a; g.add(ch);
      }
    }
    // pendant lamp over our table
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(.34, .62, .3, 48, 1, true), new THREE.MeshStandardMaterial({ color: 0x2b2010, side: THREE.DoubleSide, roughness: .35, metalness: .7 }));
    shade.position.y = 2.75; s.add(shade);
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(.33, .61, .29, 48, 1, true), new THREE.MeshBasicMaterial({ color: 0xffdca0, side: THREE.BackSide })); inner.position.y = 2.75; s.add(inner);
    const lg = glowSprite(0xffe0a8, 1.6, .7); lg.position.y = 2.62; s.add(lg);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, 2.4), new THREE.MeshBasicMaterial({ color: 0x111111 })); cord.position.y = 4.1; s.add(cord);
    // the table: fine felt, a printed betting line, padded leather rail on a wooden apron
    const fcv = document.createElement('canvas'); fcv.width = fcv.height = 1024; const x = fcv.getContext('2d');
    const gr = x.createRadialGradient(512, 512, 60, 512, 512, 520); gr.addColorStop(0, '#0f6b3d'); gr.addColorStop(1, '#073e24');
    x.fillStyle = gr; x.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 26000; i++) { x.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '255,255,255'},${Math.random() * .05})`; x.fillRect(Math.random() * 1024, Math.random() * 1024, 2, 2); }
    x.strokeStyle = 'rgba(232,196,120,.55)'; x.lineWidth = 4; x.beginPath(); x.arc(512, 512, 330, 0, Math.PI * 2); x.stroke();
    x.lineWidth = 1.5; x.beginPath(); x.arc(512, 512, 318, 0, Math.PI * 2); x.stroke();
    x.fillStyle = 'rgba(232,196,120,.22)'; x.font = 'bold 34px Georgia, serif'; x.textAlign = 'center'; x.fillText('HOLDEM  HOUSE', 512, 300);
    const feltT = new THREE.CanvasTexture(fcv); feltT.colorSpace = THREE.SRGBColorSpace; feltT.anisotropy = 8;
    const felt = new THREE.Mesh(new THREE.CylinderGeometry(FELT_R, FELT_R, .06, 96), [new THREE.MeshStandardMaterial({ color: 0x0a5532, roughness: 1 }), new THREE.MeshStandardMaterial({ map: feltT, roughness: .97 }), new THREE.MeshStandardMaterial({ color: 0x0a5532 })]);
    felt.position.y = TABLE_Y - .03; felt.receiveShadow = true; s.add(felt); this.felt = felt;
    const rail = new THREE.Mesh(new THREE.TorusGeometry(FELT_R + .08, .085, 20, 128), new THREE.MeshStandardMaterial({ color: 0x1a0f0a, roughness: .42, metalness: .05 }));
    rail.rotation.x = Math.PI / 2; rail.scale.z = .75; rail.position.y = TABLE_Y + .02; rail.castShadow = rail.receiveShadow = true; s.add(rail);
    const trim = new THREE.Mesh(new THREE.TorusGeometry(FELT_R - .005, .012, 8, 128), new THREE.MeshStandardMaterial({ color: 0x5a2e14, roughness: .35 }));
    trim.rotation.x = Math.PI / 2; trim.position.y = TABLE_Y + .003; s.add(trim);
    const apron = new THREE.Mesh(new THREE.CylinderGeometry(FELT_R + .12, FELT_R - .05, .18, 96), new THREE.MeshStandardMaterial({ color: 0x2a140a, roughness: .4 }));
    apron.position.y = TABLE_Y - .13; s.add(apron);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(.24, .5, .6, 32), new THREE.MeshStandardMaterial({ color: 0x170b06, roughness: .5 }));
    leg.position.y = .3; leg.castShadow = true; s.add(leg);
    // leather armchairs
    this.chairs = [];
    const lea = new THREE.MeshStandardMaterial({ color: 0x3a1410, roughness: .5 }), wood = new THREE.MeshStandardMaterial({ color: 0x1a0d07, roughness: .4 });
    for (let i = 0; i < MAX; i++) {
      const c = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.BoxGeometry(.56, .12, .52), lea); seat.position.y = .5; c.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(.56, .66, .12), lea); back.position.set(0, .88, -.27); back.rotation.x = -.08; c.add(back);
      for (const sx of [-1, 1]) { const arm = new THREE.Mesh(new THREE.BoxGeometry(.08, .2, .48), lea); arm.position.set(sx * .3, .64, -.01); c.add(arm); }
      for (const [lx, lz] of [[-.24, -.22], [.24, -.22], [-.24, .22], [.24, .22]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(.022, .018, .44), wood); l.position.set(lx, .22, lz); c.add(l); }
      c.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      c.rotation.order = 'YXZ'; s.add(c); this.chairs.push(c);
    }
  }

  // ---- geometry: I always sit at the near side (+Z) and the one dealer stands straight across, in the middle of the
  // seats; the others keep their order around the table (three on the left of the dealer, two on the right)
  seatAngle(seat) { const ref = this.mySeat < 0 ? 0 : this.mySeat, rel = (seat - ref + MAX) % MAX; return SEAT_DEG[rel] * Math.PI / 180; }
  dealerAngle() { return Math.PI; }
  polarA(a, r, y = 0, tang = 0) {
    const v = V(-Math.sin(a) * r, y, Math.cos(a) * r);
    if (tang) v.add(V(-Math.cos(a) * tang, 0, -Math.sin(a) * tang));
    return v;
  }
  polar(seat, r, y = 0, tang = 0) { return this.polarA(this.seatAngle(seat), r, y, tang); }
  faceCenter(obj, seat) { obj.rotation.y = -this.seatAngle(seat) + Math.PI; }
  holeSpot(seat, i) { const me = seat === this.mySeat; return this.polar(seat, me ? 1.06 : .99, TABLE_Y + .001 + i * .0012, (i - .5) * (me ? .17 : .1)); }
  stackSpot(seat) { return this.polar(seat, 1.03, TABLE_Y, -.3); }
  betSpot(seat) { return this.polar(seat, .8, TABLE_Y, -.08); }
  boardSpot(i) { return V((i - 2) * (BOARD[0] + .022), TABLE_Y + .001, BOARD_Z); }
  dealerHand() { return this.polarA(this.dealerAngle(), 1.04, TABLE_Y + .03, .1); }

  placeFixed() {
    for (let i = 0; i < MAX; i++) {
      const c = this.chairs[i]; c.position.copy(this.polar(i, AV_R + .12)); c.userData.base = c.position.clone(); this.faceCenter(c, i);
      c.visible = i !== this.mySeat;
    }
    const da = this.dealerAngle();
    this.dealer.position.copy(this.polarA(da, DEALER_R)); this.dealer.rotation.y = -da + Math.PI;   // seated close, like a poker-room dealer, so the hands work on the felt
    this.deck.position.copy(this.polarA(da, 1.02, TABLE_Y + .011, .14)); this.deck.rotation.y = -da;
    this.burnG.position.copy(this.polarA(da, .98, TABLE_Y + .001, -.26)); this.burnG.rotation.y = -da;
  }

  setLooks(l) { this.looks = l || {}; }

  // ---- tween helper ----
  tween(dur, delay, fn, done) { const tw = { t: -delay, dur, fn, done }; this.tweens.push(tw); return tw; }
  // where the dealer's right hand is right now (the card rides in it until it is let go)
  dealerPalm() {
    const b = this.dealer.userData.rig?.bones?.hand_r;
    if (!b) return this.dealerHand();
    const p = b.getWorldPosition(V()); p.y = Math.max(TABLE_Y + .012, p.y - .03); return p;
  }
  // a pitch, as a dealer does it: the right hand thumbs the top card off the deck, carries it a short way toward the
  // player low over the felt and lets go; the card slides the rest of the way, slowing down, with a quarter turn.
  // `delay` is when the card leaves the hand.
  pitchCard(card, to, rotY, delay, dur = .38, after) {
    const r0 = -this.dealerAngle() + Math.PI / 2;   // held crosswise in the hand
    const hold = PITCH.hold;
    card.visible = false;
    let from = null;
    this.tween(hold, Math.max(0, delay - hold), p => {   // in the hand
      card.visible = true; card.position.copy(this.dealerPalm()); card.rotation.y = r0;
    }, () => { from = card.position.clone(); });
    const dist = this.dealerHand().distanceTo(to), slide = Math.max(dur, .26 + dist * .22);
    this.tween(slide, delay, p => {
      if (!from) from = this.dealerPalm();
      card.visible = true; const e = 1 - (1 - p) ** 2.6;   // fast off the hand, then friction
      card.position.lerpVectors(from, to, e);
      card.position.y = to.y + (from.y - to.y) * Math.max(0, 1 - p * 4) + Math.sin(Math.min(1, p * 3) * Math.PI) * .006;
      card.rotation.y = r0 + (rotY - r0) * Math.min(1, e * 1.15);
    }, after);
    this.dealerDo('pitch', to, delay - hold, hold + .2);
  }
  dealerDo(kind, at, delay = 0, dur = .4) { this.dq.push({ kind, at: at.clone(), t0: this.T + delay, dur }); }

  update(view, me) {
    const players = view.players || [];
    const mine = players.find(p => p.id === me);
    const mySeat = mine ? mine.seat : -1;
    if (mySeat !== this.mySeat) {
      this.mySeat = mySeat; this.placeFixed();
      for (const so of this.seatObjs) { if (so.avatar) so.g.remove(so.avatar); so.avatar = null; so.key = ''; so.tagKey = ''; so.shown = -1; }
      this.resetTable();
    }
    this.view = view; this.myId = me;
    const bb = view.settings?.bb || 20; if (bb !== this.bb) { this.bb = bb; for (const so of this.seatObjs) so.shown = -1; }   // blinds changed: restack
    const h = view.hand;
    this.players = players;
    // a new hand: clear the felt, the dealer pitches two cards to everyone, one at a time
    if (h && h.num !== this.handNum) { this.handNum = h.num; this.resetTable(); this.dealHand(view); }
    if (!h && this.handNum !== -1) { this.handNum = -1; this.resetTable(); }
    for (let seat = 0; seat < MAX; seat++) {
      const so = this.seatObjs[seat];
      const p = players.find(x => x.seat === seat);
      const key = p ? avatarKey(p.avatar) + (seat === mySeat ? '#me' : '') : '';
      if (key !== so.key) {
        if (so.avatar) so.g.remove(so.avatar);
        so.avatar = null; so.key = key;
        if (key) { so.avatar = buildAvatar(p.avatar, { self: seat === mySeat }); so.avatar.position.copy(this.polar(seat, AV_R)); so.base = so.avatar.position.clone(); this.faceCenter(so.avatar, seat); so.g.add(so.avatar); }
      }
      if (so.avatar && p) so.avatar.userData.pid = p.id;
      const hs = h && h.seats[seat];
      so.standT = hs && hs.allIn && h.stage !== 'showdown' && seat !== mySeat ? 1 : 0;   // (in first person I stay seated: my own body would fill the view)
      // hand result -> emotion (winners first rake in their chips)
      const em = h?.results?.emotes?.[seat];
      const emKey = em ? h.num + em.type : '';
      if (emKey !== so.emKey) { so.emKey = emKey; so.emote = null; so.emoteAt = em ? this.T + (em.type === 'win' ? 4.2 : 1.4) : 0; so.emoteNext = em || null; }
      // name tag
      const acting = h && h.toAct === seat;
      const chipsNow = p ? this.chipsShown(seat, p.chips) : 0;   // while the pot is being swept the tag keeps the old count
      const tagKey = p ? [p.nick, chipsNow, hs?.lastAction, acting, p.connected, h?.results?.hands?.[seat]?.name, seat === mySeat].join('|') : 'empty';
      if (tagKey !== so.tagKey) {
        so.tagKey = tagKey;
        if (so.tag) so.g.remove(so.tag);
        so.tag = null;
        if (p && seat !== mySeat) {
          const res = h?.results?.hands?.[seat]?.name;
          const lines = [{ t: p.nick + (p.connected ? '' : ' (나감)'), s: 50, b: true, c: acting ? '#ffd166' : '#fff' }, { t: `${chipsNow.toLocaleString()} 칩`, s: 40, c: '#9fe0b5' }];
          if (res) lines.push({ t: res, s: 40, c: '#ffd166', b: true }); else if (hs?.lastAction) lines.push({ t: hs.lastAction, s: 40, c: hs.lastAction === '올인' ? '#ff6b6b' : '#f4a6a6', b: hs.lastAction === '올인' });
          so.tag = textSprite(lines, { h: 70 * lines.length + 20, border: acting ? '#ffd166' : null, scale: .5 });
          so.tag.position.copy(this.polar(seat, SEAT_R - .02, 1.78 + .03 * lines.length));
          so.g.add(so.tag);
        } else if (!p) {
          so.tag = textSprite([{ t: '빈 자리', s: 56, c: '#ddd' }], { h: 100, scale: .3, bg: 'rgba(0,0,0,.5)' });
          so.tag.position.copy(this.polar(seat, SEAT_R, 1.3)); so.g.add(so.tag);
        }
      }
      // chips in front of each player: stack (what they still have) + this street's bet
      const bet = hs ? hs.bet : 0;
      if (bet !== so.bet) this.betChanged(so, seat, so.bet, bet, hs);
      const showStack = p ? p.chips : 0;
      if (!so.holdStack && !(h?.results && !this.paid && so.shown >= 0) && showStack !== so.shown) this.setStack(so, seat, showStack);
      // hole cards: folds go back to the dealer, tabled / shown hands are turned face up
      if (h && so.cards.length) {
        if (hs?.folded && !so.folded) { so.folded = true; this.muck(so, seat); }
        const up = hs && !hs.folded && hs.hole[0] && hs.hole[0] !== '??' && (h.results?.hands?.[seat] || h.tabled);
        if (up && !so.faceUp && seat !== this.mySeat) { so.faceUp = true; this.turnUp(so, seat, hs.hole); }
        if (up && !so.faceUp && seat === this.mySeat) { so.faceUp = true; this.turnUp(so, seat, hs.hole); }
        if (seat === this.mySeat && hs && hs.hole[0] !== '??') so.cards.forEach((c, i) => c.userData.card !== hs.hole[i] && setCardFace(c, hs.hole[i]));
      }
    }
    // end of a betting round: the dealer gathers the bets into the pot
    if (h) {
      const potNow = h.pot - Object.values(h.seats).reduce((a, s) => a + s.bet, 0);
      if (potNow !== this.pot && h.stage !== 'showdown') this.gather(potNow);
    }
    // community cards: burn one, slide the new ones out face down, then turn them over
    const board = h ? h.board : [];
    if (board.length > this.board.length) this.dealBoard(board, h);
    this.setHi(this.hi);
    // results: the dealer pushes the pot to the winner, who rakes it in with both arms
    if (h?.results && !this.paid) { this.paid = true; this.payout(h, view); }
    // dealer button + turn ring
    this.button.visible = !!h && view.dealerSeat >= 0;
    if (this.button.visible) this.button.position.copy(this.polar(view.dealerSeat, .93, TABLE_Y + .006, .22));
    this.turnRing.visible = !!h && h.toAct >= 0 && h.toAct !== this.mySeat;
    if (this.turnRing.visible) this.turnRing.position.copy(this.polar(h.toAct, 1.0, TABLE_Y + .004));
  }

  resetTable() {
    this.tableG.clear(); this.board = []; this.burnG.clear(); this.tweens = []; this.dq = [];
    this.potG = null; this.pot = 0; this.potShown = 0; this.paid = false; this.peekT = 0;
    for (const so of this.seatObjs) { so.cards = []; so.folded = false; so.faceUp = false; so.betG = null; so.bet = 0; so.act = null; so.holdStack = false; so.peek = null;
      so.betChips = []; if (so.betLabel) { so.g.remove(so.betLabel); so.betLabel = null; }
      so.stackG = null; so.shown = -1; }   // the clear took the stacks too: rebuild them below
  }

  dealHand(view) {
    const h = view.hand;
    const seats = Object.keys(h.seats).map(Number);
    const order = seats.sort((a, b) => ((a - view.dealerSeat + 5) % 6) - ((b - view.dealerSeat + 5) % 6));
    const gap = .3, base = .6;
    this.dealerDo('shuffle', this.dealerHand(), 0, .4); this.onSfx('shuffle', 0);
    for (let r = 0; r < 2; r++) order.forEach((seat, k) => {
      const so = this.seatObjs[seat], hs = h.seats[seat];
      const card = flatCard(seat === this.mySeat ? hs.hole[r] || '??' : '??', HOLE, seat === this.mySeat);
      card.rotation.z = Math.PI; // face down
      const spot = this.holeSpot(seat, r), rotY = -this.seatAngle(seat) + (r - .5) * .06;
      if (seat === this.mySeat) spot.z -= HOLE[1] / 2;        // pivot sits on the far edge
      card.rotation.order = 'YXZ';
      this.tableG.add(card); so.cards[r] = card;
      const d = base + (r * order.length + k) * gap;
      this.pitchCard(card, spot, rotY, d);
      this.onSfx('card', d);
    });
    this.dealEnd = this.T + base + order.length * 2 * gap + .4;
  }

  muck(so, seat) {
    const to = this.burnG.position.clone().add(V(0, .004, 0));
    so.cards.forEach((c, i) => {
      const from = c.position.clone(), r0 = c.rotation.y;
      this.tween(.45, i * .05, p => { const e = easeIO(p); c.position.lerpVectors(from, to, e); c.position.y += Math.sin(p * Math.PI) * .05; c.rotation.y = r0 + e * 1.4; c.rotation.z = Math.PI; if (c.userData.hold) c.userData.hold.rotation.x = 0; }, () => { c.visible = false; });
    });
    this.onSfx('fold', 0);
  }
  turnUp(so, seat, hole) {
    so.cards.forEach((c, i) => {
      if (!c) return;
      setCardFace(c, hole[i]);
      const z0 = c.rotation.z, y0 = c.position.y;
      this.tween(.42, .15 + i * .12, p => { const e = easeIO(p); c.rotation.z = z0 * (1 - e); c.position.y = y0 + Math.sin(p * Math.PI) * .06; });
    });
    this.onSfx('flip', .2); this.onSfx('flip', .32);
  }

  dealBoard(board, h) {
    const start = this.board.length, n = board.length - start;
    const slow = h.tabled, river = start === 4, flop = start === 0;
    let d = Math.max(.1, (this.gatherEnd || 0) - this.T + .15);   // the bets are raked in before the next card comes
    // burn
    const burn = flatCard('??', BOARD); burn.rotation.order = 'YXZ'; burn.rotation.z = Math.PI; this.tableG.add(burn);
    const bto = this.burnG.position.clone().add(V(0, .002 + this.burnG.children.length * .001, 0));
    this.pitchCard(burn, bto, -this.dealerAngle() + .3, d, .3); this.onSfx('card', d);
    d += .35;
    const cards = [];
    for (let i = 0; i < n; i++) {
      const idx = start + i, c = flatCard(board[idx], BOARD); c.rotation.order = 'YXZ'; c.rotation.z = Math.PI;
      this.tableG.add(c); this.board.push(c); cards.push(c);
      const spot = this.boardSpot(idx);
      // the flop comes out as one face-down stack and is spread; turn and river slide out one at a time
      const pre = spot.clone().add(V(-BOARD[0], 0, 0));   // face down one card-width over: the roll lands it on its spot
      if (!flop) { this.pitchCard(c, pre, 0, d, .36); this.onSfx('card', d); continue; }
      // the flop goes out as one face-down stack of three, and the dealer spreads it with the fingertips
      const stackAt = this.boardSpot(0).add(V(-BOARD[0], 0, 0));
      if (!i) { this.pitchCard(c, stackAt, 0, d, .36); this.onSfx('card', d); continue; }
      c.visible = false; const lead = cards[0];
      this.tween(PITCH.hold + .62, d - PITCH.hold, () => { c.visible = lead.visible; c.position.copy(lead.position); c.position.y += i * .0009; c.rotation.y = lead.rotation.y; });
      this.tween(.34, d + .62 + i * .06, p => { c.visible = true; c.position.lerpVectors(stackAt, pre, easeIO(p)); c.position.y = TABLE_Y + .001 + i * .0009 * (1 - p); c.rotation.y = 0; });
      this.dealerDo('spread', pre, d + .6 + i * .06, .42);
    }
    d += flop ? 1.15 : .45;
    // turning them face up: flop quick, turn with a beat, the river slowly (and slower still when all-in)
    const fd = flop ? .3 : river ? (slow ? 1.4 : 1.0) : (slow ? .8 : .5);
    const pause = flop ? 0 : river ? (slow ? .9 : .5) : (slow ? .5 : .25);
    cards.forEach((c, i) => {
      const t0 = d + pause + i * (flop ? .16 : 0);
      // the card is rolled over its long edge, so it comes to rest one card-width over, on its spot
      const spot = this.boardSpot(start + i), hw = BOARD[0] / 2, pivot = spot.clone().add(V(-hw, 0, 0));
      const a = { kind: 'flip', at: spot.clone(), t0: this.T + t0 - .12, dur: fd + .18, card: c, pivot };
      this.tween(.01, t0 - .12, () => { }, () => this.dq.push(a));
      this.tween(fd, t0, p => {
        const e = river ? easeIO(p) : (p < .5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);
        const th = Math.PI * (1 - e);                     // pi: face down, 0: face up
        c.rotation.z = th;
        c.position.set(pivot.x + hw * Math.cos(th), TABLE_Y + .001 + hw * Math.sin(th), spot.z);
      }, () => { c.position.copy(spot); c.rotation.z = 0; c.userData.up = true; this.onFx('board', 0); });
      this.onSfx('flip', t0 + fd * .55);
    });
    if (river) this.onSfx('river', d - .2);
    if (river || slow) this.onFx('suspense', d + pause + fd);
    this.boardDoneAt = this.T + d + pause + fd + (flop ? .32 : 0);   // payout waits for this
  }

  setStack(so, seat, amount) {
    if (so.stackG) this.tableG.remove(so.stackG);
    so.shown = amount;
    so.stackG = chipPile(amount, 'row', { bb: this.bb }); so.stackG.position.copy(this.stackSpot(seat)); so.stackG.rotation.y = -this.seatAngle(seat);
    this.tableG.add(so.stackG);
  }
  // a bet: the player's hand pushes chips from their stack out to the betting line
  betChanged(so, seat, prev, bet, hs) {
    so.bet = bet;
    if (bet <= prev) return;               // a drop to 0 is handled by gather()
    const add = bet - prev, allIn = hs?.allIn;
    const g = chipPile(add, 'pile', { bb: this.bb, cap: allIn ? 80 : 48, colH: allIn ? 16 : 10 });
    const from = this.stackSpot(seat), to = this.betSpot(seat).add(this.polar(seat, 0, 0, (Math.random() - .5) * .06)).setY(TABLE_Y);
    if (so.betG) to.copy(so.betG.position).add(V((Math.random() - .5) * .05, 0, (Math.random() - .5) * .05));
    g.position.copy(from); this.tableG.add(g);
    (so.betChips ||= []).push(g); so.betG = g;
    const dur = allIn ? .9 : .6, start = this.T;
    so.act = { kind: allIn ? 'allin' : 'push', t0: start, dur: dur + .5, from, to, g };
    this.tween(dur, .18, p => { const e = easeIO(p); g.position.lerpVectors(from, to, e); });
    this.onSfx(allIn ? 'allinPush' : 'chipPush', .2);
    // a bet label so you can read it from across the table
    if (so.betLabel) so.g.remove(so.betLabel);
    so.betLabel = textSprite([{ t: allIn ? `올인 ${bet.toLocaleString()}` : bet.toLocaleString(), s: 64, b: true, c: allIn ? '#ff7a6b' : '#ffe9a8' }], { h: 100, scale: allIn ? .42 : .26, bg: 'rgba(0,0,0,.55)', border: allIn ? '#ff7a6b' : null });
    so.betLabel.position.copy(to).setY(TABLE_Y + .16); so.g.add(so.betLabel); so.betLabel.userData.allIn = allIn;
    if (allIn) this.onFx('allin', .2);
  }
  // street over: the dealer sweeps everyone's bets into the middle
  // ---- the dealer's chip rake: a long wooden stick he uses to bring bets in and push pots out. The chips stay
  // in front of its head the whole way, so they never slide on their own.
  rakeRest() { return this.polarA(this.dealerAngle(), 1.0, TABLE_Y + .012, -.5); }
  // steps: [{ to, dur, carry: [groups] }]; returns when (from now) the rake is back at rest
  rakeRun(steps, delay = 0) {
    let t = Math.max(delay, (this.rakeFree || 0) - this.T);   // one rake: queue behind whatever it is doing
    let from = this.rakeRest();
    const all = [...steps, { to: this.rakeRest(), dur: .35 }];
    const start = t;
    for (const st of all) {
      const f = from.clone(), to = st.to.clone().setY(TABLE_Y + .012), carry = st.carry || [];
      let offs = null;
      this.tween(st.dur, t, p => {
        const e = easeIO(p);
        this.rakeHead.lerpVectors(f, to, e);
        if (carry.length) {
          if (!offs) offs = carry.map(g => g.position.clone().sub(f));   // the chips keep their places in front of the head
          carry.forEach((g, i) => { g.visible = true; g.position.copy(this.rakeHead).add(offs[i]).setY(TABLE_Y); });
        }
      }, st.done);
      t += st.dur; from = to;
    }
    if (!(this.T < (this.rakeFree || 0))) this.rakeFrom = this.T + start;   // (a queued run extends the busy window)
    this.rakeFree = this.T + t;
    return t;
  }
  updateRake() {
    const on = this.T >= (this.rakeFrom || 0) - .3 && this.T < (this.rakeFree || 0) + .3;
    if (!on) this.rakeHead.copy(this.rakeRest());
    // the stick runs from the dealer's right hand to the head; at rest it lies on the felt by his right side
    const hand = on ? this.dealerPalm() : this.polarA(this.dealerAngle(), 1.16, TABLE_Y + .014, -.42);
    const head = this.rakeHead.clone(), d = head.clone().sub(hand), L = d.length();
    this.rakeStick.position.copy(hand).addScaledVector(d, .5);
    this.rakeStick.quaternion.setFromUnitVectors(V(0, 1, 0), d.clone().normalize());
    this.rakeStick.scale.set(1, L, 1);
    this.rakeTip.position.copy(head);
    this.rakeTip.rotation.set(0, Math.atan2(d.x, d.z), 0);
    return on;
  }
  // a point just past `at`, seen from `toward` (where the rake goes in behind the chips)
  behind(at, toward, k = .09) { const d = at.clone().sub(toward).setY(0); if (d.lengthSq() < 1e-6) d.set(0, 0, 1); return at.clone().add(d.normalize().multiplyScalar(k)).setY(TABLE_Y); }

  // street over: the dealer rakes each player's bet in to the pot, one player at a time
  gather(potNow) {
    const bySeat = [];
    this.seatObjs.forEach(so => { if (so.betChips?.length) bySeat.push(so.betChips); so.betChips = []; so.betG = null; so.bet = 0; if (so.betLabel) { so.g.remove(so.betLabel); so.betLabel = null; } });
    this.pot = potNow;
    const prevPot = this.potG;
    const build = () => { if (prevPot) this.tableG.remove(prevPot); if (this.potG && this.potG !== prevPot) this.tableG.remove(this.potG); this.potG = chipPile(potNow, 'pile', { bb: this.bb }); this.potG.position.copy(POT_AT); this.tableG.add(this.potG); };
    if (!bySeat.length) { build(); return 0; }
    const steps = this.rakeSteps(bySeat);
    steps[steps.length - 1].done = build;
    const end = this.rakeRun(steps, .15);
    this.gatherEnd = this.T + end - .3;   // the next card may come while the rake goes back to rest
    return end;
  }
  // rake steps that bring each group of chips in to the pot
  rakeSteps(bySeat) {
    const steps = [];
    bySeat.forEach(groups => {
      const c = groups.reduce((a, g) => a.add(g.position), V()).multiplyScalar(1 / groups.length);
      const far = groups.reduce((m, g) => Math.max(m, g.position.distanceTo(c)), 0);
      const reach = this.behind(c, POT_AT, .1 + far);
      steps.push({ to: reach, dur: .2 + reach.distanceTo(this.rakeRest()) * .04 });
      steps.push({ to: this.behind(POT_AT, c, .06), dur: .32, carry: groups, done: () => { groups.forEach(g => this.tableG.remove(g)); this.onSfx('chipCollect', 0); } });
    });
    return steps;
  }
  // showdown: the pot is split into the winners' shares, and the dealer rakes each share out to its winner,
  // who pulls it in with both arms
  payout(h, view) {
    const winners = [...new Set(h.results.pots.flatMap(p => p.winners))];
    const share = {}; for (const p of h.results.pots) for (const w of p.winners) share[w] = (share[w] || 0) + Math.floor(p.amount / p.winners.length);
    // a run-out decides the pot while the last card is still turning: wait for it, and hold the emotions too
    const wait = Math.max(0, (this.boardDoneAt || 0) - this.T, (this.gatherEnd || 0) - this.T);
    this.seatObjs.forEach(so => { if (so.emoteAt) so.emoteAt += wait; });
    let t0 = wait + (h.results.hands && Object.keys(h.results.hands).length ? 1.4 : .5);
    // bets still out on the felt (everyone folded) are raked in first
    const loose = []; this.seatObjs.forEach(so => { if (so.betChips?.length) loose.push(so.betChips); so.betChips = []; if (so.betLabel) { so.g.remove(so.betLabel); so.betLabel = null; } });
    if (loose.length) t0 = Math.max(t0, this.rakeRun(this.rakeSteps(loose), .2));
    // the pot becomes one pile per winner, side by side where the pot was
    const piles = winners.map((w, k) => {
      const g = chipPile(share[w] || 0, 'pile', { bb: this.bb }); g.visible = false; this.tableG.add(g);
      const toW = this.polar(w, .78, TABLE_Y).sub(POT_AT).setY(0).normalize();
      g.position.copy(POT_AT).addScaledVector(toW, winners.length > 1 ? .09 : 0);
      return g;
    });
    // (the street's bets may still be on their way in: take whatever pot pile is there by then)
    this.tween(.01, t0 - .05, () => { }, () => { if (this.potG) this.tableG.remove(this.potG); this.potG = null; piles.forEach(g => g.visible = true); });
    const steps = [], num = h.num;
    let left = winners.filter(w => this.seatObjs[w]).length;
    if (!left) this.onFx('paid', num);
    winners.forEach((w, k) => {
      const so = this.seatObjs[w]; if (!so) return;
      so.holdStack = true;                         // keep the old stack until the chips arrive
      const g = piles[k], near = this.polar(w, .74, TABLE_Y), home = this.stackSpot(w);
      steps.push({ to: this.behind(g.position, near, .1), dur: .35 });
      steps.push({ to: this.behind(near, POT_AT, -.08), dur: .6, carry: [g], done: () => {
        this.onSfx('sweep', .25);
        so.act = { kind: 'rake', t0: this.T, dur: 1.5, from: near, to: home, g };
        this.tween(.8, .45, p => g.position.lerpVectors(near, home, easeIO(p)), () => { this.tableG.remove(g); so.holdStack = false; so.shown = -1; this.update(this.view, this.myId); this.onFx('board', 0); if (--left === 0) this.onFx('paid', num); });
      } });
    });
    if (steps.length) { this.rakeRun(steps, t0); this.onSfx('chipPush', t0 + .4); }
    this.potShown = 0;
  }

  bindControls() {
    const c = this.canvas;
    let drag = null;
    c.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', e => {
      if (!drag) return;
      this.turn((e.clientX - drag.x) * .005, (e.clientY - drag.y) * .005);
      drag = { x: e.clientX, y: e.clientY };
    });
    const end = () => { drag = null; };
    c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
    c.addEventListener('dblclick', () => { this.yaw = 0; this.pitch = 0; this.lookChanged(); });
  }
  turn(dx, dy) {
    this.yaw = Math.max(-2.0, Math.min(2.0, this.yaw + dx));
    this.pitch = Math.max(-.9, Math.min(.75, this.pitch + dy));
    this.lookChanged();
  }
  lookChanged() {
    const now = performance.now();
    if (this.onLook && now - (this.lastLook || 0) > 120) { this.lastLook = now; this.onLook(this.yaw, this.pitch); }
    else if (this.onLook) { clearTimeout(this.lookT); this.lookT = setTimeout(() => this.onLook(this.yaw, this.pitch), 130); }
  }

  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.r.setSize(w, h, false); this.cam.aspect = w / h;
    this.cam.fov = w < h ? 88 : 70;
    this.cam.updateProjectionMatrix();
  }

  react(pid, kind, text) {
    const so = this.seatObjs.find(o => o.avatar && o.avatar.userData.pid === pid);
    if (!so) return false;
    if (kind === 'peek') { so.peek = { t0: this.T, dur: 2.4 }; return true; }
    so.react = { kind, t0: this.T };
    if (so.bubble) so.g.remove(so.bubble);
    const label = text || { laugh: '🤣 하하하!', thumbs: '👍 최고!', taunt: '😤 덤벼!', cry: '😭 흑흑…', point: '👉🤣 너 졌어 ㅋㅋ', yawn: '🥱 하암~ 지루해', shush: '🤫 쉿, 조용~', slowclap: '👏… 자알~ 했네', money: '💸 칩 잘 받을게~', shrug: '🤷 어쩌라고~', clap: '👏 짝짝짝!', wave: '👋 안녕~' }[kind] || '';
    if (label) {
      so.bubble = textSprite([{ t: label, s: 64, b: true, c: '#1d1408' }], { h: 120, scale: .72, bg: 'rgba(255,240,200,.96)', border: '#1d1408' });
      so.bubble.position.copy(so.base).setY(2.06); so.g.add(so.bubble);
      const b = so.bubble; setTimeout(() => { if (so.bubble === b) { so.g.remove(b); so.bubble = null; } }, 3600);
    }
    return true;
  }
  setMySkin() { }
  selfReact(kind) { const so = this.seatObjs[this.mySeat]; if (so) so.react = { kind, t0: this.T }; }
  setHi(cards) {
    this.hi = cards || [];
    this.board.forEach(c => {
      const on = this.hi.includes(c.userData.card);
      if (on && !c.userData.glow) { const gl = new THREE.Mesh(new THREE.PlaneGeometry(BOARD[0] + .03, BOARD[1] + .03), new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: .55 })); gl.rotation.x = -Math.PI / 2; gl.position.y = -.0008; c.add(gl); c.userData.glow = gl; }
      if (c.userData.glow) c.userData.glow.visible = on && c.rotation.z < .1;
    });
  }
  setZoom(v) { this.zoomT = v ? 1 : 0; }
  shownBoard() { const out = []; for (const c of this.board) { if (!c.userData.up) break; out.push(c.userData.card); } return out; }
  // "카드 보기": cup both hands over my cards and lift the near edges
  setPeek(v) { this.peekOn = !!v; }
  chipsShown(seat, chips) { const so = this.seatObjs[seat]; return so && so.shown >= 0 && (so.holdStack || (this.view?.hand?.results && !this.paid)) ? so.shown : chips; }
  canPeek() { const so = this.seatObjs[this.mySeat]; return !!(so && so.cards.length === 2 && !so.folded && !so.faceUp && this.T > (this.dealEnd || 0)); }

  // arm target for a point on the table, in the avatar's own frame
  reach(av, side, world, o = {}) {
    av.updateMatrixWorld();
    const l = av.worldToLocal(world.clone()), sg = side === 'l' ? 1 : -1;
    const f = o.f || [0, -.25, 1];
    return { t: [l.x * sg, l.y + (o.dy ?? .07), l.z], pole: o.pole || [.6, -.5, -.6], f, pn: o.pn || [0, -1, 0], curl: o.curl ?? .2, speed: o.speed ?? 12, tuck: o.tuck, tb: o.tb, fc: o.fc };
  }
  lookAt(av, world) { av.updateMatrixWorld(); const l = av.worldToLocal(world.clone()); const hh = 1.45; return [Math.atan2(l.x, l.z), Math.atan2(hh - l.y, Math.hypot(l.x, l.z))]; }

  dealerPose(t) {
    const av = this.dealer, R = av.userData.rig;
    if (!R) return;
    const P = { shrug: 0, face: { sl: .2, sr: .2 }, sitSpeed: 8, sit: DEALER_SIT, lean: DEALER_LEAN, rise: 0, back: 0, yaw: 0, pitch: .3, roll: 0, sway: 0, speed: 10 };
    const deck = this.deck.position.clone();
    P.l = this.reach(av, 'l', deck.clone().add(this.polarA(this.dealerAngle(), .02, 0, .02)), { curl: .45, dy: .06, f: [-.3, -.3, 1] });
    P.r = this.reach(av, 'r', this.polarA(this.dealerAngle(), 1.12, TABLE_Y, -.14), { curl: .3, dy: .07 });
    // who is acting: look at them
    if (this.raking) {   // working the rake: the right hand holds the stick end and follows the head
      P.r = this.reach(av, 'r', this.rakeHead.clone().setY(TABLE_Y + .14), { curl: .7, dy: .02, speed: 16, f: [0, -.4, 1], pn: [-.3, -.9, 0] });
      const [y, p] = this.lookAt(av, this.rakeHead); Object.assign(P, REACH_POSE, { yaw: y, pitch: p * .8 });
      R.apply(P, this.dt); return;
    }
    const h = this.view?.hand;
    if (h && h.toAct >= 0) { const [y, p] = this.lookAt(av, this.polar(h.toAct, AV_R, 1.3)); P.yaw = y; P.pitch = p * .6; }
    this.dq = this.dq.filter(a => t < a.t0 + a.dur + .2);
    const a = this.dq.find(a => t >= a.t0 && t < a.t0 + a.dur);
    if (a) {
      const p = (t - a.t0) / a.dur;
      const [y, pi] = this.lookAt(av, a.at); P.yaw = y; P.pitch = pi * .8;
      if (a.kind === 'pitch') {
        // thumb the top card off the deck, carry it forward low over the felt, let go with a small flick, come back
        const top = this.deck.position.clone().add(V(0, .02, 0));
        const out = this.deck.position.clone().lerp(a.at, .22).setY(TABLE_Y + .02);
        const hold = PITCH.hold / a.dur;
        let w;
        if (p < hold * .35) w = top;
        else if (p < hold) w = top.clone().lerp(out, easeIO((p - hold * .35) / (hold * .65)));
        else w = out.clone().lerp(top, easeIO((p - hold) / (1 - hold)) * .8).add(V(0, .015 * Math.sin((p - hold) / (1 - hold) * Math.PI), 0));
        P.r = this.reach(av, 'r', w, { curl: .2, dy: .03, speed: 26, f: [0, -.35, 1] });
        P.yaw *= .6;
      } else if (a.kind === 'flip') {
        // fingers under the long edge: lift it, roll the card over, let it fall face up
        const edge = a.card ? a.card.position.clone().multiplyScalar(2).sub(a.pivot) : a.at;
        P.r = this.reach(av, 'r', edge.add(V(0, .015, 0)), { curl: .15, dy: .02, speed: 24, f: [0, -.6, 1], pn: [-.4, -.9, 0] });
        Object.assign(P, REACH_POSE);
      } else if (a.kind === 'spread') {   // fingertips on the stack, sliding the cards apart
        const s0 = this.boardSpot(0).add(V(-BOARD[0], 0, 0));
        P.r = this.reach(av, 'r', s0.lerp(a.at, easeIO(p)).add(V(0, .01, 0)), { curl: .1, dy: .02, speed: 20, f: [0, -.5, 1], pn: [-.4, -.9, 0] });
        Object.assign(P, REACH_POSE);
      } else if (a.kind === 'collect' || a.kind === 'push') {
        const from = a.kind === 'collect' ? a.at : POT_AT, to = a.kind === 'collect' ? POT_AT : a.at;
        const w = from.clone().lerp(to, easeIO(Math.min(1, p * 1.2)));
        P.r = this.reach(av, 'r', w.clone().add(this.polarA(this.dealerAngle(), .06)), { curl: .1, dy: .03, speed: 14, f: [0, -.1, 1], pn: [-.6, -.8, 0] });
        Object.assign(P, REACH_POSE);
      } else if (a.kind === 'shuffle') {
        P.r = this.reach(av, 'r', deck.clone().add(V(0, .04 * Math.abs(Math.sin(p * 18)), 0)), { curl: .45, dy: .07 });
      }
    }
    R.apply(P, this.dt);
  }

  frame() {
    const dt = this.dt = Math.min(.05 * TS, this.clock.getDelta() * TS); this.T += dt; const t = this.T;
    const k = (rate) => Math.min(1, dt * rate);
    const lerp = (a, b, f) => a + (b - a) * f;
    // tweens
    const tws = this.tweens; this.tweens = [];
    const keep = tws.filter(tw => {
      tw.t += dt; if (tw.t < 0) return true;
      const p = Math.min(1, tw.t / tw.dur); tw.fn(p);
      if (p >= 1) { tw.done?.(); return false; }
      return true;
    });
    this.tweens = keep.concat(this.tweens);   // tweens started inside callbacks survive
    // ---- my view ----
    const mine = this.seatObjs[this.mySeat];
    this.myStand = lerp(this.myStand || 0, mine?.standT || 0, k(mine?.standT ? 7 : 3));
    this.zoom = lerp(this.zoom || 0, this.zoomT || 0, k(5));
    const peeking = this.peekOn && this.canPeek();
    this.peekA = lerp(this.peekA || 0, peeking ? 1 : 0, k(peeking ? 5 : 7));
    if (this.mySeat >= 0) {
      let y = EYE_Y + this.myStand * .3, z = AV_R + .02 + this.myStand * .12, pitch = -.3 - this.pitch, yaw = -this.yaw;
      const e = mine?.emote;
      if (e) {
        const tau = t - e.t0, env = Math.min(1, tau * 3);
        if (e.type === 'win') y += Math.abs(Math.sin(tau * (6 + 5 * e.i))) * .05 * e.i * env;
        else pitch -= (.03 + .07 * e.i) * env;   // a small drop of the head: more and you stare at your own lap
      }
      // leaning in for a closer look at the board: still free to turn the head
      const zf = easeIO(Math.min(1, this.zoom)), pf = easeIO(Math.min(1, this.peekA));
      y = lerp(y, 1.2, zf); z = lerp(z, .25, zf); pitch = lerp(pitch, -.5 - this.pitch * .8, zf);
      y = lerp(y, 1.08, pf); z = lerp(z, 1.5, pf); pitch = lerp(pitch, -.62, pf); yaw = lerp(yaw, 0, pf);   // head down low, looking under the lifted edges
      this.cam.position.set(0, y, z);
      this.cam.rotation.set(pitch, yaw, 0);
    } else {
      this.cam.position.set(0, 2.7, 3.6);
      this.cam.rotation.set(-.55 - this.pitch, -this.yaw, 0);
    }
    // my cards: the near edge lifts while peeking
    if (mine && mine.cards.length && !mine.faceUp) mine.cards.forEach((c, i) => { if (c.userData.hold) { c.userData.hold.rotation.x = .9 * this.peekA; const fm = c.userData.front.material; if (fm.userData.peek) fm.emissiveIntensity = .55 * this.peekA; c.userData.hold.rotation.z = (i - .5) * -.12 * this.peekA; } });
    // other players peeking at their cards
    this.seatObjs.forEach((so, i) => {
      if (i === this.mySeat || !so.cards.length || so.faceUp || so.folded) return;
      const pk = so.peek && t - so.peek.t0 < so.peek.dur ? Math.min(1, (t - so.peek.t0) * 4, (so.peek.t0 + so.peek.dur - t) * 4) : 0;
      so.cards.forEach(c => { c.rotation.x = -.28 * pk; c.position.y = TABLE_Y + .001 + .012 * pk; });
    });
    if (peeking && !this.peekSent) { this.peekSent = true; this.onFx('peek', 0); }
    if (!peeking) this.peekSent = false;
    // pot label: counts up smoothly; gets bigger and golder as the pot grows
    const potTarget = this.potG ? this.pot : 0;
    this.potShown = lerp(this.potShown, potTarget, k(4)); if (Math.abs(this.potShown - potTarget) < 1) this.potShown = potTarget;
    const big = this.view?.settings ? Math.min(1, potTarget / (this.view.settings.startChips * 2)) : 0;
    if (potTarget > 0) {
      const txt = '팟 ' + Math.round(this.potShown).toLocaleString();
      if (txt !== this.potTxt) {
        this.potTxt = txt; this.world.remove(this.potLabel);
        this.potLabel = textSprite([{ t: txt, s: 60, b: true, c: big > .5 ? '#ffd166' : '#ffe9a8' }], { h: 100, scale: .34 + .16 * big, bg: 'rgba(0,0,0,.6)', border: big > .5 ? '#ffd166' : null });
        this.world.add(this.potLabel);
      }
      this.potLabel.visible = true; this.potLabel.position.copy(POT_AT).add(V(0, 0, .2)).setY(TABLE_Y + .07 + .05 * big);   // just in front of the pot, below the board
    } else this.potLabel.visible = false;
    this.spot.intensity = lerp(this.spot.intensity, 30 + big * 16, k(2));
    this.seatObjs.forEach(so => { if (so.betLabel?.userData.allIn) so.betLabel.scale.setScalar(.42 * (1 + Math.sin(t * 6) * .06)).setY(.42 * 100 / 512 * (1 + Math.sin(t * 6) * .06)); });
    // ---- the dealer ----
    this.raking = this.updateRake();
    this.dealerPose(t);
    // ---- players ----
    this.seatObjs.forEach((so, i) => {
      const chair = this.chairs[i];
      const a = so.avatar;
      if (!a) { if (chair.userData.base) { chair.position.copy(chair.userData.base); chair.rotation.x = 0; } return; }
      const R = a.userData.rig, l = i === this.mySeat ? [this.yaw, this.pitch] : this.looks[a.userData.pid];
      if (so.emoteNext && t >= so.emoteAt) { so.emote = { ...so.emoteNext, t0: t }; so.emoteNext = null; }
      const e = so.emote, tau = e ? t - e.t0 : 0;
      const win = e && e.type === 'win';
      const standT = Math.max(so.standT || 0, win && e.i > .6 && i !== this.mySeat ? 1 : 0);
      so.st = lerp(so.st || 0, standT, k(standT > (so.st || 0) ? 7 : 2.5));
      const st = so.st;
      const back = V().copy(so.base).setY(0).normalize();
      if (chair.userData.base) { chair.position.copy(chair.userData.base).addScaledVector(back, st * .42); chair.rotation.x = -Math.sin(Math.min(1, st) * Math.PI) * .35 - st * .05; }
      a.position.copy(so.base).addScaledVector(back, st * .08);
      if (!R) return;
      const rc = so.react, rt = rc ? t - rc.t0 : 9;
      const P = poseFor({ st: standT > .5 ? 1 : 0, e, tau, rc: rc?.kind, rt, look: l, t, seed: i * 1.7, self: i === this.mySeat });
      // hands on the cards while peeking
      const pk = i === this.mySeat ? this.peekA : (so.peek && t - so.peek.t0 < so.peek.dur ? 1 : 0);
      if (pk > .05 && so.cards.length === 2 && !so.faceUp && !so.folded) {
        // cards[0] lies on the player's right, cards[1] on the left: each hand cups the outer side of its card
        const me = i === this.mySeat, mid = me ? this.polar(i, HOLE[1] * .55, 0) : V();
        const cR = so.cards[0].position.clone().add(mid).add(this.polar(i, .05, 0, -.07)), cL = so.cards[1].position.clone().add(mid).add(this.polar(i, .05, 0, .07));
        P.l = this.reach(a, 'l', cL, { curl: .3, dy: .05, f: [-.7, -.2, .7], pn: [.3, -1, 0], speed: 10 });
        P.r = this.reach(a, 'r', cR, { curl: .3, dy: .05, f: [-.7, -.2, .7], pn: [.3, -1, 0], speed: 10 });
        P.lean = Math.max(P.lean, .38); P.pitch = .55;
      }
      // pushing a bet / raking in a pot
      const ac = so.act;
      if (ac && t - ac.t0 < ac.dur) {
        const p = (t - ac.t0) / ac.dur, gp = ac.g.position.clone();
        const behind = this.polar(i, .07, 0);
        if (ac.kind === 'push') {
          P.r = this.reach(a, 'r', gp.clone().add(behind), { curl: .15, dy: .045, f: [-.2, -.2, 1], pn: [-.4, -.9, 0], speed: 16 });
          P.lean = Math.max(P.lean, .3 + .2 * Math.sin(p * Math.PI)); P.pitch = .5;
        } else if (ac.kind === 'allin') {
          for (const sd of ['l', 'r']) P[sd] = this.reach(a, sd, gp.clone().add(behind).add(this.polar(i, 0, 0, (sd === 'l' ? -1 : 1) * .09)), { curl: .1, dy: .05, f: [-.5, -.15, 1], pn: [-.7, -.7, 0], speed: 16 });
          P.lean = .5; P.pitch = .4;
        } else if (ac.kind === 'rake') { // both forearms around the chips, pulling them home
          const ph = p < .3 ? p / .3 : 1;
          for (const sd of ['l', 'r']) {
            const side = this.polar(i, 0, 0, (sd === 'l' ? -1 : 1) * .12);
            const tgt = p < .3 ? ac.from.clone().lerp(ac.from.clone().add(this.polar(i, -.12, 0)), ph) : gp.clone().add(this.polar(i, -.06, 0));
            if (i === this.mySeat) { const r = Math.hypot(tgt.x, tgt.z); if (r > .86) { tgt.x *= .86 / r; tgt.z *= .86 / r; } }   // my own hands stop short of my face
            P[sd] = this.reach(a, sd, tgt.add(side), { curl: .2, dy: .045, f: [-.9, -.1, .45], pn: [-.2, -.9, 0], pole: [.9, .1, -.4], speed: 12 });
          }
          P.lean = .55 - .2 * p; P.pitch = .45;
          P.face = { sl: .8, sr: .8, bu: .2 };
        }
      }
      R.apply(P, dt);
    });
    // the winners celebrate once the chips are home
    this.turnRing.material.opacity = .45 + Math.sin(t * 5) * .25;
    this.r.render(this.scene, this.cam);
  }
}

function cardSide() { return new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: .6 }); }
function cardMatTop() { return new THREE.MeshStandardMaterial({ map: cardTex('??'), roughness: .5 }); }
