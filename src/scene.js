// First-person 3D poker room
import * as THREE from 'three';
import { buildAvatar, avatarKey } from './avatar.js';

const TABLE_Y = .76, FELT_R = 1.22, SEAT_R = 1.86, EYE_Y = 1.34, MAX = 6;
const SUIT = { s: '♠', h: '♥', d: '♦', c: '♣' };
const RANK = r => r === 'T' ? '10' : r;

const texCache = new Map();
function cardTex(card) {
  if (texCache.has(card)) return texCache.get(card);
  const c = document.createElement('canvas'); c.width = 180; c.height = 252;
  const x = c.getContext('2d');
  x.fillStyle = '#fbfaf6'; x.beginPath(); x.roundRect(0, 0, 180, 252, 16); x.fill();
  if (card === '??') {
    x.fillStyle = '#9b1c24'; x.beginPath(); x.roundRect(10, 10, 160, 232, 10); x.fill();
    x.strokeStyle = 'rgba(255,220,180,.55)'; x.lineWidth = 3;
    for (let i = -260; i < 260; i += 18) { x.beginPath(); x.moveTo(10 + i, 10); x.lineTo(170 + i, 242); x.stroke(); x.beginPath(); x.moveTo(170 - i, 10); x.lineTo(10 - i, 242); x.stroke(); }
    x.strokeStyle = '#fbfaf6'; x.lineWidth = 6; x.strokeRect(22, 22, 136, 208);
  } else {
    const red = card[1] === 'h' || card[1] === 'd';
    x.fillStyle = red ? '#c8102e' : '#16161a';
    x.font = 'bold 54px Georgia, serif'; x.textAlign = 'center';
    x.fillText(RANK(card[0]), 40, 62);
    x.font = '46px serif'; x.fillText(SUIT[card[1]], 40, 108);
    x.font = '120px serif'; x.fillText(SUIT[card[1]], 106, 205);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  texCache.set(card, t); return t;
}

function makeCard(card, w = .19, h = .266) {
  const g = new THREE.Group();
  const geo = new THREE.PlaneGeometry(w, h);
  const front = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: cardTex(card), roughness: .55 }));
  const back = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: cardTex('??'), roughness: .55 }));
  back.rotation.y = Math.PI;
  g.add(front, back);
  g.userData.card = card;
  return g;
}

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

const CHIP_COLORS = [0xf4f1ea, 0xd6332b, 0x2a6fdb, 0x1f9d55, 0x222222, 0x7d3cc8];
function chipStack(amount) {
  const g = new THREE.Group();
  if (amount <= 0) return g;
  const n = Math.min(14, 2 + Math.floor(Math.log2(amount)));
  const geo = new THREE.CylinderGeometry(.038, .038, .013, 20);
  for (let i = 0; i < n; i++) {
    const col = Math.floor(i / 3) % CHIP_COLORS.length;
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: CHIP_COLORS[col], roughness: .45 }));
    const st = i % 2; m.position.set(st ? .045 : -.01, .0065 + Math.floor(i / 2) * .0135, st ? .02 : 0);
    m.castShadow = true; g.add(m);
  }
  return g;
}

export class PokerScene {
  constructor(canvas, { onLook } = {}) {
    this.canvas = canvas; this.onLook = onLook;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true });
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    const s = this.scene = new THREE.Scene();
    s.background = new THREE.Color(0x120d0b); s.fog = new THREE.Fog(0x120d0b, 6, 14);
    this.cam = new THREE.PerspectiveCamera(68, 1, .05, 50); this.cam.rotation.order = 'YXZ';
    this.yaw = 0; this.pitch = 0; this.mySeat = -1;
    this.buildRoom();
    this.world = new THREE.Group(); s.add(this.world);   // rotated so my seat is in front
    this.seatObjs = [];
    for (let i = 0; i < MAX; i++) { const g = new THREE.Group(); this.world.add(g); this.seatObjs.push({ g, key: '', tagKey: '', avatar: null, tag: null, cards: null, cardKey: '', bet: null, betKey: '' }); }
    this.board = new THREE.Group(); this.world.add(this.board); this.boardKey = '';
    this.potG = new THREE.Group(); this.world.add(this.potG); this.potKey = '';
    this.button = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, .02, 24), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .3 }));
    const bt = textSprite([{ t: 'D', s: 120, b: true, c: '#111' }], { bg: 'rgba(0,0,0,0)', h: 160, scale: .12 }); bt.position.y = .03; this.button.add(bt);
    this.button.castShadow = true; this.world.add(this.button);
    this.blinds = ['SB', 'BB'].map((t, i) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, .018, 24), new THREE.MeshStandardMaterial({ color: i ? 0xffd166 : 0x5aa9ff, roughness: .35 }));
      const l = textSprite([{ t, s: 96, b: true, c: '#111' }], { bg: 'rgba(0,0,0,0)', h: 160, scale: .13 }); l.position.y = .03; m.add(l);
      m.castShadow = true; this.world.add(m); return m;
    });
    this.turnRing = new THREE.Mesh(new THREE.TorusGeometry(.26, .014, 8, 48), new THREE.MeshBasicMaterial({ color: 0xffd166 }));
    this.turnRing.rotation.x = Math.PI / 2; this.turnRing.visible = false; this.world.add(this.turnRing);
    this.looks = {};
    this.bindControls();
    const ro = this.ro = new ResizeObserver(() => this.resize()); ro.observe(canvas);
    this.resize();
    this.clock = new THREE.Clock();
    const loop = () => { this.raf = requestAnimationFrame(loop); this.frame(); };
    loop();
  }

  buildRoom() {
    const s = this.scene;
    s.add(new THREE.HemisphereLight(0xffe2c0, 0x1a1210, .55));
    const spot = new THREE.SpotLight(0xffe6c2, 38, 9, .78, .55, 1.6);
    spot.position.set(0, 3.4, 0); spot.target.position.set(0, 0, 0);
    spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -.0005;
    s.add(spot, spot.target);
    const fill = new THREE.PointLight(0xff9f5a, 6, 12); fill.position.set(0, 2.2, 3.5); s.add(fill);
    // floor
    const floorC = document.createElement('canvas'); floorC.width = floorC.height = 256;
    const fx = floorC.getContext('2d'); fx.fillStyle = '#3a1f17'; fx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 8; i++) { fx.fillStyle = i % 2 ? '#43251b' : '#341b13'; fx.fillRect(0, i * 32, 256, 30); }
    const ft = new THREE.CanvasTexture(floorC); ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.repeat.set(6, 6); ft.colorSpace = THREE.SRGBColorSpace;
    const floor = new THREE.Mesh(new THREE.CircleGeometry(12, 48), new THREE.MeshStandardMaterial({ map: ft, roughness: .8 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; s.add(floor);
    const rug = new THREE.Mesh(new THREE.CircleGeometry(3.4, 64), new THREE.MeshStandardMaterial({ color: 0x5b1420, roughness: 1 }));
    rug.rotation.x = -Math.PI / 2; rug.position.y = .005; rug.receiveShadow = true; s.add(rug);
    // walls
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 5, 48, 1, true), new THREE.MeshStandardMaterial({ color: 0x1d3a2c, side: THREE.BackSide, roughness: .9 }));
    wall.position.y = 2.5; s.add(wall);
    for (let i = 0; i < 10; i++) { // wall panels with brass trim
      const a = i / 10 * Math.PI * 2;
      const pnl = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.4), new THREE.MeshStandardMaterial({ color: 0x24483a, roughness: .8 }));
      pnl.position.set(Math.sin(a) * 6.9, 2.1, Math.cos(a) * 6.9); pnl.lookAt(0, 2.1, 0); s.add(pnl);
      const trim = new THREE.Mesh(new THREE.PlaneGeometry(2.3, .05), new THREE.MeshStandardMaterial({ color: 0xc9a24a, metalness: .7, roughness: .3 }));
      trim.position.set(Math.sin(a) * 6.88, 3.4, Math.cos(a) * 6.88); trim.lookAt(0, 3.4, 0); s.add(trim);
    }
    // lamp
    const shade = new THREE.Mesh(new THREE.ConeGeometry(.75, .45, 40, 1, true), new THREE.MeshStandardMaterial({ color: 0x0f3d2a, side: THREE.DoubleSide, roughness: .5, metalness: .3 }));
    shade.position.y = 2.95; s.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(.12, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff1d6 })); bulb.position.y = 2.82; s.add(bulb);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(.01, .01, 2), new THREE.MeshBasicMaterial({ color: 0x111111 })); cord.position.y = 4.1; s.add(cord);
    // table
    const felt = new THREE.Mesh(new THREE.CylinderGeometry(FELT_R, FELT_R, .06, 72), new THREE.MeshStandardMaterial({ color: 0x0d6b3f, roughness: .95 }));
    felt.position.y = TABLE_Y - .03; felt.receiveShadow = true; s.add(felt);
    const line = new THREE.Mesh(new THREE.TorusGeometry(.84, .006, 6, 96), new THREE.MeshBasicMaterial({ color: 0xd9c27a }));
    line.rotation.x = Math.PI / 2; line.position.y = TABLE_Y + .002; s.add(line);
    const rail = new THREE.Mesh(new THREE.TorusGeometry(FELT_R + .06, .1, 18, 96), new THREE.MeshStandardMaterial({ color: 0x2a140c, roughness: .35, metalness: .1 }));
    rail.rotation.x = Math.PI / 2; rail.position.y = TABLE_Y + .01; rail.castShadow = rail.receiveShadow = true; s.add(rail);
    const apron = new THREE.Mesh(new THREE.CylinderGeometry(FELT_R + .05, FELT_R - .1, .16, 72), new THREE.MeshStandardMaterial({ color: 0x3b1e10, roughness: .6 }));
    apron.position.y = TABLE_Y - .12; s.add(apron);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(.22, .5, .62, 32), new THREE.MeshStandardMaterial({ color: 0x241109, roughness: .6 }));
    leg.position.y = .31; leg.castShadow = true; s.add(leg);
    // chairs (static ring)
    this.chairs = [];
    for (let i = 0; i < MAX; i++) {
      const c = new THREE.Group();
      const m = new THREE.MeshStandardMaterial({ color: 0x6e1b23, roughness: .7 });
      const wood = new THREE.MeshStandardMaterial({ color: 0x2a140c, roughness: .5 });
      const seat = new THREE.Mesh(new THREE.BoxGeometry(.52, .1, .5), m); seat.position.y = .5; c.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(.52, .62, .09), m); back.position.set(0, .86, -.26); c.add(back);
      for (const [x, z] of [[-.22, -.2], [.22, -.2], [-.22, .2], [.22, .2]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, .46), wood); l.position.set(x, .23, z); c.add(l); }
      c.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      s.add(c); this.chairs.push(c);
    }
  }

  // world angle for a seat (my seat is always at the near side, +Z)
  seatAngle(seat) { const rel = this.mySeat < 0 ? seat : (seat - this.mySeat + MAX) % MAX; return rel * Math.PI / 3; }
  polar(seat, r, y = 0, tang = 0) {
    const a = this.seatAngle(seat);
    const v = new THREE.Vector3(-Math.sin(a) * r, y, Math.cos(a) * r);
    if (tang) v.add(new THREE.Vector3(-Math.cos(a) * tang, 0, -Math.sin(a) * tang));
    return v;
  }
  faceCenter(obj, seat) { const a = this.seatAngle(seat); obj.rotation.y = -a + Math.PI; }

  placeChairs() {
    for (let i = 0; i < MAX; i++) {
      const c = this.chairs[i]; c.position.copy(this.polar(i, SEAT_R + .05)); this.faceCenter(c, i);
      c.visible = i !== this.mySeat;
    }
  }

  setLooks(l) { this.looks = l || {}; }

  update(view, me) {
    const players = view.players || [];
    const mine = players.find(p => p.id === me);
    const mySeat = mine ? mine.seat : -1;
    if (mySeat !== this.mySeat) {
      this.mySeat = mySeat; this.placeChairs();
      for (const so of this.seatObjs) { so.key = ''; so.tagKey = ''; so.cardKey = ''; so.betKey = ''; }
      this.boardKey = ''; this.potKey = '';
    }
    const h = view.hand;
    for (let seat = 0; seat < MAX; seat++) {
      const so = this.seatObjs[seat];
      const p = players.find(x => x.seat === seat);
      // avatar
      const key = p && seat !== mySeat ? avatarKey(p.avatar) : '';
      if (key !== so.key) {
        if (so.avatar) so.g.remove(so.avatar);
        so.avatar = null; so.key = key;
        if (key) { so.avatar = buildAvatar(p.avatar); so.avatar.position.copy(this.polar(seat, SEAT_R)); this.faceCenter(so.avatar, seat); so.avatar.userData.pid = p.id; so.g.add(so.avatar); }
      }
      if (so.avatar) so.avatar.userData.pid = p.id;
      // name tag
      const hs = h && h.seats[seat];
      const acting = h && h.toAct === seat;
      const tagKey = p ? [p.nick, p.chips, hs?.lastAction, acting, p.connected, h?.results?.hands?.[seat]?.name, seat === mySeat].join('|') : (this.mySeat >= 0 ? 'empty' : 'empty');
      if (tagKey !== so.tagKey) {
        so.tagKey = tagKey;
        if (so.tag) so.g.remove(so.tag);
        so.tag = null;
        if (p && seat !== mySeat) {
          const res = h?.results?.hands?.[seat]?.name;
          const lines = [{ t: p.nick + (p.connected ? '' : ' (나감)'), s: 50, b: true, c: acting ? '#ffd166' : '#fff' }, { t: `${p.chips.toLocaleString()} 칩`, s: 40, c: '#9fe0b5' }];
          if (res) lines.push({ t: res, s: 40, c: '#ffd166', b: true }); else if (hs?.lastAction) lines.push({ t: hs.lastAction, s: 40, c: '#f4a6a6' });
          so.tag = textSprite(lines, { h: 70 * lines.length + 20, border: acting ? '#ffd166' : null, scale: .5 });
          so.tag.position.copy(this.polar(seat, SEAT_R - .02, 1.76 + .035 * lines.length));
          so.g.add(so.tag);
        } else if (!p) {
          so.tag = textSprite([{ t: '빈 자리', s: 56, c: '#ddd' }], { h: 100, scale: .34, bg: 'rgba(0,0,0,.5)' });
          so.tag.position.copy(this.polar(seat, SEAT_R, 1.3)); so.g.add(so.tag);
        }
      }
      // hole cards
      const hole = hs ? hs.hole : [];
      const cardKey = [hole.join(','), hs?.folded, seat === mySeat].join('|');
      if (cardKey !== so.cardKey) {
        so.cardKey = cardKey;
        if (so.cards) so.g.remove(so.cards);
        so.cards = new THREE.Group(); so.g.add(so.cards);
        hole.forEach((c, i) => {
          const m = makeCard(c);
          const off = (i - .5) * .21;
          if (seat === mySeat) {
            m.position.copy(this.polar(seat, 1.02, TABLE_Y + .02, -off * .8));
            this.faceCenter(m, seat); m.rotateY(Math.PI); m.rotateX(-Math.PI / 2 + .35); m.userData.s = .8;
          } else {
            m.position.copy(this.polar(seat, .98, TABLE_Y + .004 + i * .002, -off));
            this.faceCenter(m, seat); m.rotateY(Math.PI);
            m.rotateX(c === '??' ? Math.PI / 2 : -Math.PI / 2);
          }
          m.userData.t = 0; m.scale.setScalar(.01);
          so.cards.add(m);
        });
      }
      // bet chips
      const bet = hs ? hs.bet : 0;
      if (String(bet) !== so.betKey) {
        so.betKey = String(bet);
        if (so.bet) so.g.remove(so.bet);
        so.bet = new THREE.Group(); so.g.add(so.bet);
        if (bet > 0) {
          const st = chipStack(bet); st.position.copy(this.polar(seat, .7, TABLE_Y, -.22)); so.bet.add(st);
          const lb = textSprite([{ t: bet.toLocaleString(), s: 64, b: true, c: '#ffe9a8' }], { h: 100, scale: .3, bg: 'rgba(0,0,0,.55)' });
          lb.position.copy(this.polar(seat, .7, TABLE_Y + .2, -.22)); so.bet.add(lb);
        }
      }
    }
    // community cards
    const board = h ? h.board : [];
    const bk = board.join(',');
    if (bk !== this.boardKey) {
      const prev = this.boardKey ? this.boardKey.split(',').length : 0;
      this.boardKey = bk; this.board.clear();
      board.forEach((c, i) => {
        const m = makeCard(c, .2, .28);
        const p = this.polar(this.mySeat < 0 ? 0 : this.mySeat, .05, TABLE_Y + .004, (2 - i) * .22);
        m.position.copy(p); this.faceCenter(m, this.mySeat < 0 ? 0 : this.mySeat); m.rotateY(Math.PI); m.rotateX(-Math.PI / 2);
        m.userData.t = 0; if (i >= prev) m.scale.setScalar(.01);
        this.board.add(m);
      });
    }
    // pot
    const potTotal = h ? h.pot - Object.values(h.seats).reduce((a, s) => a + s.bet, 0) : 0;
    const pk = h && h.stage !== 'showdown' ? String(potTotal) : '';
    if (pk !== this.potKey) {
      this.potKey = pk; this.potG.clear();
      if (pk && potTotal > 0) {
        const st = chipStack(potTotal); st.position.copy(this.polar(this.mySeat < 0 ? 0 : this.mySeat, -.36, TABLE_Y)); this.potG.add(st);
        const lb = textSprite([{ t: '팟 ' + potTotal.toLocaleString(), s: 60, b: true, c: '#ffe9a8' }], { h: 100, scale: .42, bg: 'rgba(0,0,0,.6)' });
        lb.position.copy(this.polar(this.mySeat < 0 ? 0 : this.mySeat, -.36, TABLE_Y + .22)); this.potG.add(lb);
      }
    }
    // dealer button + turn ring
    this.button.visible = !!h && view.dealerSeat >= 0;
    if (this.button.visible) this.button.position.copy(this.polar(view.dealerSeat, .86, TABLE_Y + .01, .3));
    const showBl = !!h && h.stage !== 'showdown';
    [h?.sbSeat, h?.bbSeat].forEach((s, i) => {
      const m = this.blinds[i]; m.visible = showBl && s >= 0 && !(i === 0 && s === view.dealerSeat && false);
      if (m.visible) m.position.copy(this.polar(s, .88, TABLE_Y + .01, i ? -.5 : -.38));
    });
    this.turnRing.visible = !!h && h.toAct >= 0;
    if (this.turnRing.visible) this.turnRing.position.copy(this.polar(h.toAct, 1.0, TABLE_Y + .01));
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
    this.cam.fov = w < h ? 88 : 72;
    this.cam.updateProjectionMatrix();
  }

  frame() {
    const dt = Math.min(.05, this.clock.getDelta()), t = this.clock.elapsedTime;
    // camera
    if (this.mySeat >= 0) {
      this.cam.position.set(0, EYE_Y, SEAT_R + .02);
      this.cam.rotation.set(-.26 - this.pitch, -this.yaw, 0);
    } else {
      this.cam.position.set(0, 2.7, 3.6);
      this.cam.rotation.set(-.55 - this.pitch, -this.yaw, 0);
    }
    // card pop-in
    const grow = o => { if (o.userData.t !== undefined && o.userData.t < 1) { o.userData.t = Math.min(1, o.userData.t + dt * 4); o.scale.setScalar((o.userData.s || 1) * (.01 + .99 * (1 - (1 - o.userData.t) ** 3))); } };
    for (const so of this.seatObjs) { so.cards?.children.forEach(grow); }
    this.board.children.forEach(grow);
    // other heads follow looks, plus idle sway
    this.seatObjs.forEach((so, i) => {
      const a = so.avatar; if (!a) return;
      const head = a.userData.head, l = this.looks[a.userData.pid];
      const ty = l ? -l[0] : Math.sin(t * .4 + i) * .25, tp = l ? -l[1] : 0;
      head.rotation.y += (ty - head.rotation.y) * Math.min(1, dt * 8);
      head.rotation.x += ((-.3 * 0 - tp * .9) - head.rotation.x) * Math.min(1, dt * 8);
      a.position.y = Math.sin(t * 1.4 + i * 1.7) * .006;
    });
    this.turnRing.scale.setScalar(1 + Math.sin(t * 5) * .05);
    this.r.render(this.scene, this.cam);
  }
}
