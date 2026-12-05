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
  constructor(canvas, { onLook, onSfx } = {}) {
    this.canvas = canvas; this.onLook = onLook; this.onSfx = onSfx || (() => { });
    this.flyers = [];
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
    // first-person hands (my own reactions), attached to the camera
    this.scene.add(this.cam);
    this.vm = new THREE.Group(); this.vm.visible = false; this.cam.add(this.vm);
    this.setMySkin('#eec19d');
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
      c.rotation.order = 'YXZ'; s.add(c); this.chairs.push(c);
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
      const c = this.chairs[i]; c.position.copy(this.polar(i, SEAT_R + .05)); c.userData.base = c.position.clone(); this.faceCenter(c, i);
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
      for (const so of this.seatObjs) { if (so.avatar) so.g.remove(so.avatar); so.avatar = null; so.key = ''; so.tagKey = ''; so.cardKey = ''; so.betKey = ''; }
      this.boardKey = ''; this.potKey = '';
    }
    const h = view.hand;
    const potPos = this.polar(this.mySeat < 0 ? 0 : this.mySeat, -.5, TABLE_Y);
    const deckPos = h && view.dealerSeat >= 0 ? this.polar(view.dealerSeat, .75, TABLE_Y + .06) : new THREE.Vector3(0, TABLE_Y + .06, 0);
    const order = h ? Object.keys(h.seats).map(Number).sort((a, b) => ((a - view.dealerSeat + 5) % 6) - ((b - view.dealerSeat + 5) % 6)) : [];
    for (let seat = 0; seat < MAX; seat++) {
      const so = this.seatObjs[seat];
      const p = players.find(x => x.seat === seat);
      // avatar
      const key = p && seat !== mySeat ? avatarKey(p.avatar) : '';
      if (key !== so.key) {
        if (so.avatar) so.g.remove(so.avatar);
        so.avatar = null; so.key = key;
        if (key) { so.avatar = buildAvatar(p.avatar); so.avatar.position.copy(this.polar(seat, SEAT_R)); so.base = so.avatar.position.clone(); this.faceCenter(so.avatar, seat); so.avatar.userData.pid = p.id; so.g.add(so.avatar); }
      }
      if (so.avatar && p) so.avatar.userData.pid = p.id;
      // animation targets: all-in -> stand up; hand result -> emotion
      const hsA = h && h.seats[seat];
      so.standT = hsA && hsA.allIn ? 1 : 0;
      const em = h?.results?.emotes?.[seat];
      const emKey = em ? h.num + em.type : '';
      if (emKey !== so.emKey) { so.emKey = emKey; so.emote = em ? { ...em, t0: this.clock.elapsedTime } : null; }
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
          so.tag = textSprite(lines, { h: 70 * lines.length + 20, border: acting ? '#ffd166' : null, scale: .58 });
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
        const fresh = h && so.cardHand !== h.num; if (h) so.cardHand = h.num;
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
          so.cards.add(m);
          if (fresh) {
            const d = (i * order.length + order.indexOf(seat)) * .13;
            m.scale.setScalar(m.userData.s || 1); this.fly(m, deckPos, m.position.clone(), d, .38, .18); this.onSfx('card', d);
          } else { m.userData.t = 0; m.scale.setScalar(.01); }
        });
      }
      // bet chips
      const bet = hs ? hs.bet : 0;
      if (String(bet) !== so.betKey) {
        so.betKey = String(bet);
        const old = so.bet, prevBet = so.prevBet || 0; so.prevBet = bet;
        if (old) {
          if (bet === 0 && prevBet > 0 && h) {            // street over: chips slide into the pot
            old.children.filter(o => o.isSprite).forEach(o => o.visible = false);
            const off = potPos.clone().sub(this.polar(seat, .7, TABLE_Y, -.22));
            this.fly(old, new THREE.Vector3(), off, 0, .45, .05, () => so.g.remove(old)); this.onSfx('chip', .1);
          } else so.g.remove(old);
        }
        so.bet = new THREE.Group(); so.g.add(so.bet);
        if (bet > 0) {
          const st = chipStack(bet); st.position.copy(this.polar(seat, .7, TABLE_Y, -.22)); so.bet.add(st);
          if (bet > prevBet) this.fly(st, this.polar(seat, 1.35, TABLE_Y + .02, -.1), st.position.clone(), 0, .3, .12);
          const lb = textSprite([{ t: bet.toLocaleString(), s: 64, b: true, c: '#ffe9a8' }], { h: 100, scale: .3, bg: 'rgba(0,0,0,.55)' });
          lb.position.copy(this.polar(seat, .7, TABLE_Y + .2, -.22)); so.bet.add(lb);
        }
      }
    }
    // community cards
    const board = h ? h.board : [];
    const bk = board.join(',') + '|' + (this.hi || []).join(',');
    if (bk !== this.boardKey) {
      const prev = this.boardKey ? this.boardKey.split('|')[0].split(',').filter(Boolean).length : 0;
      this.boardKey = bk; this.board.clear();
      board.forEach((c, i) => {
        const m = makeCard(c, .25, .35);
        const p = this.polar(this.mySeat < 0 ? 0 : this.mySeat, -.02, TABLE_Y + .085, (2 - i) * .275);
        m.position.copy(p); this.faceCenter(m, this.mySeat < 0 ? 0 : this.mySeat); m.rotateY(Math.PI); m.rotateX(-Math.PI / 2 + .55);
        if (this.hi && this.hi.includes(c)) { const glow = new THREE.Mesh(new THREE.PlaneGeometry(.29, .39), new THREE.MeshBasicMaterial({ color: 0xffd166 })); glow.position.z = -.003; m.add(glow); }
        this.board.add(m);
        if (i >= prev) { const d = (i - prev) * .16; this.fly(m, deckPos, m.position.clone(), d, .42, .25); this.onSfx('flip', d + .3); }
      });
    }
    // pot
    const potTotal = h ? h.pot - Object.values(h.seats).reduce((a, s) => a + s.bet, 0) : 0;
    const pk = h && h.stage !== 'showdown' ? String(potTotal) : '';
    if (pk !== this.potKey) {
      const winner = h?.results?.pots?.[0]?.winners?.[0];
      if (!pk && this.potG.children.length && winner !== undefined) {
        const g = new THREE.Group(); this.world.add(g);
        this.potG.children.slice().forEach(o => { if (o.isSprite) o.visible = false; g.add(o); });
        this.fly(g, new THREE.Vector3(), this.polar(winner, 1.1, TABLE_Y).sub(potPos), .5, .7, .2, () => setTimeout(() => this.world.remove(g), 2500));
        this.onSfx('chip', .6, 8);
      }
      this.potKey = pk; this.potG.clear();
      if (pk && potTotal > 0) {
        const st = chipStack(potTotal); st.position.copy(this.polar(this.mySeat < 0 ? 0 : this.mySeat, -.5, TABLE_Y)); this.potG.add(st);
        const lb = textSprite([{ t: '팟 ' + potTotal.toLocaleString(), s: 60, b: true, c: '#ffe9a8' }], { h: 100, scale: .42, bg: 'rgba(0,0,0,.6)' });
        lb.position.copy(this.polar(this.mySeat < 0 ? 0 : this.mySeat, -.5, TABLE_Y + .22)); this.potG.add(lb);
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

  fly(obj, from, to, delay, dur, arc, done) {
    this.flyers = this.flyers.filter(f => f.obj !== obj);
    obj.position.copy(from); obj.visible = delay <= 0;
    this.flyers.push({ obj, from: from.clone(), to: to.clone(), t: -delay, dur, arc, done });
  }
  react(pid, kind, text) {
    const so = this.seatObjs.find(o => o.avatar && o.avatar.userData.pid === pid);
    if (!so) return false;
    so.react = { kind, t0: this.clock.elapsedTime };
    if (so.bubble) so.g.remove(so.bubble);
    const label = text || { clap: '👏 짝짝짝!', wave: '👋 안녕~', taunt: '😤 덤벼!', thumbs: '👍 최고!', cry: '😭 흑흑…', laugh: '🤣 하하하!' }[kind] || '';
    if (label) {
      so.bubble = textSprite([{ t: label, s: 64, b: true, c: '#1d1408' }], { h: 120, scale: .72, bg: 'rgba(255,240,200,.96)', border: '#1d1408' });
      so.bubble.position.copy(so.base).setY(2.06); so.g.add(so.bubble);
      const b = so.bubble; setTimeout(() => { if (so.bubble === b) { so.g.remove(b); so.bubble = null; } }, 3600);
    }
    return true;
  }
  setMySkin(color) {
    if (this.mySkin === color) return; this.mySkin = color;
    this.vm.clear();
    const m = new THREE.MeshToonMaterial({ color }), sleeve = new THREE.MeshToonMaterial({ color: 0x2b2f3a });
    const ol = new THREE.MeshBasicMaterial({ color: 0x14100e, side: THREE.BackSide });
    ol.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * 0.006;'); };
    const mk = (geo, mat, x, y, z, parent) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.add(new THREE.Mesh(geo, ol)); parent.add(o); return o; };
    const hand = (side, thumbsUp) => {
      const g = new THREE.Group();
      mk(new THREE.CylinderGeometry(.045, .05, .3, 14), sleeve, 0, -.22, 0, g);
      if (thumbsUp) {
        mk(new THREE.BoxGeometry(.11, .1, .1), m, 0, 0, 0, g);
        for (let f = 0; f < 4; f++) mk(new THREE.CapsuleGeometry(.018, .06, 4, 8), m, 0, .035 - f * .024, -.05, g).rotation.z = Math.PI / 2;
        mk(new THREE.CapsuleGeometry(.028, .09, 6, 10), m, side * .03, .1, 0, g);
      } else {
        mk(new THREE.BoxGeometry(.11, .12, .035), m, 0, 0, 0, g);
        for (let f = 0; f < 4; f++) mk(new THREE.CapsuleGeometry(.016, .07, 4, 8), m, -.039 + f * .026, .1, 0, g);
        mk(new THREE.CapsuleGeometry(.018, .05, 4, 8), m, side * .07, .02, 0, g).rotation.z = side * -.8;
      }
      g.visible = false; this.vm.add(g); return g;
    };
    this.vmParts = { thumb: hand(-1, true), waveR: hand(-1, false), clapL: hand(1, false), clapR: hand(-1, false) };
  }
  selfReact(kind) { this.selfR = { kind, t0: this.clock.elapsedTime }; }
  setHi(cards) { this.hi = cards || []; }
  setZoom(v) { this.zoomT = v ? 1 : 0; }

  frame() {
    const dt = Math.min(.05, this.clock.getDelta()), t = this.clock.elapsedTime;
    const k = (rate) => Math.min(1, dt * rate);
    const lerp = (a, b, f) => a + (b - a) * f;
    // ---- my own body (camera) ----
    const mine = this.seatObjs[this.mySeat];
    this.myStand = lerp(this.myStand || 0, mine?.standT || 0, k(mine?.standT ? 7 : 3));
    this.zoom = lerp(this.zoom || 0, this.zoomT || 0, k(6));
    if (this.mySeat >= 0) {
      let y = EYE_Y + this.myStand * .36, z = SEAT_R + .02 + this.myStand * .2, pitch = -.26 - this.pitch, yaw = -this.yaw;
      const e = mine?.emote;
      if (e) {
        const tau = t - e.t0, env = Math.min(1, tau * 3);
        if (e.type === 'win') y += Math.abs(Math.sin(tau * (6 + 5 * e.i))) * .05 * e.i * env;
        else pitch -= (.08 + .2 * e.i) * env;
      }
      const zf = this.zoom;
      this.cam.position.set(0, lerp(y, 1.3, zf), lerp(z, .95, zf));
      this.cam.rotation.set(lerp(pitch, -.62, zf), lerp(yaw, 0, zf), 0);
    } else {
      this.cam.position.set(0, 2.7, 3.6);
      this.cam.rotation.set(-.55 - this.pitch, -this.yaw, 0);
    }
    // card pop-in
    const grow = o => { if (o.userData.t !== undefined && o.userData.t < 1) { o.userData.t = Math.min(1, o.userData.t + dt * 4); o.scale.setScalar((o.userData.s || 1) * (.01 + .99 * (1 - (1 - o.userData.t) ** 3))); } };
    for (const so of this.seatObjs) { so.cards?.children.forEach(grow); }
    this.board.children.forEach(grow);
    this.flyers = this.flyers.filter(f => {
      f.t += dt;
      if (f.t < 0) { f.obj.visible = false; return true; }
      f.obj.visible = true;
      const p = Math.min(1, f.t / f.dur), e = 1 - (1 - p) ** 3;
      f.obj.position.lerpVectors(f.from, f.to, e); f.obj.position.y += Math.sin(p * Math.PI) * f.arc;
      if (p >= 1) { f.done?.(); return false; }
      return true;
    });
    // ---- other players: look, stand (all-in), emotions ----
    this.seatObjs.forEach((so, i) => {
      const chair = this.chairs[i];
      const a = so.avatar;
      if (!a) { if (chair.userData.base) { chair.position.copy(chair.userData.base); chair.rotation.x = 0; } return; }
      const R = a.userData.rig, head = a.userData.head, l = this.looks[a.userData.pid];
      const e = so.emote, tau = e ? t - e.t0 : 0, env = e ? Math.min(1, tau * 3) : 0, I = e ? e.i : 0;
      const win = e && e.type === 'win', lose = e && e.type === 'lose';
      // standing: all-in, or a big celebration
      const standT = Math.max(so.standT || 0, win && I > .6 ? 1 : 0);
      so.st = lerp(so.st || 0, standT, k(standT > (so.st || 0) ? 7 : 2.5));
      const st = so.st;
      // the kick: chair shoots back and tips mid-motion
      const back = new THREE.Vector3().copy(so.base).setY(0).normalize();
      if (chair.userData.base) { chair.position.copy(chair.userData.base).addScaledVector(back, st * .42); chair.rotation.x = -Math.sin(Math.min(1, st) * Math.PI) * .35 - st * .05; }
      a.position.copy(so.base).addScaledVector(back, st * .16);
      let upY = .52 + st * .36, upX = st * .12, headX = 0, headY = 0, headZ = 0;
      let mood = 'base';
      // arm targets per side: x = shoulder swing (neg = forward/up), z = outward, e = elbow bend (neg = bend forward)
      const REST = { x: -.55, z: .1, e: -1.0 };
      const P = (x, z, e, th = 1) => ({ x, z, e, th });
      let L = st > .3 ? P(-1.05, .15, -.45) : REST, Rr = L;
      if (win) {
        mood = I > .7 ? 'laugh' : 'happy';
        const f = 6 + 6 * I, pump = Math.sin(tau * f);
        if (I < .4) { Rr = P(-1.7, .25, -1.9 + pump * .35); }                        // small fist pump
        else { L = Rr = P(-2.85, .5, -.35 + pump * .35); }                           // both arms up, V
        upY += Math.abs(Math.sin(tau * f * .6)) * .09 * I * env;
        upX -= .15 * I * env;
        headX = -.3 * I * env; headZ = Math.sin(tau * 5) * .15 * I * env;
      } else if (lose) {
        mood = I > .65 ? 'cry' : 'sad';
        upX += (.15 + .35 * I) * env;
        headX = (.3 + .35 * I) * env;
        if (I > .5) headY = Math.sin(tau * 3.2) * .4 * (I - .3) * env;
        if (I > .65) { L = Rr = P(-2.75, -.3, -2.05); }                               // hands on head
        else if (I > .35) { Rr = P(-1.95, -.5, -2.15); }                              // face-palm
        else { upY -= Math.max(0, Math.sin(tau * 1.5)) * .03; L = Rr = P(.05, .05, -.2); } // sigh, arms hang
      }
      const rc = so.react, rt = rc ? t - rc.t0 : 9;
      let thumbsUp = false;
      if (rt < 3.2) {
        const sw = Math.sin(rt * 9);
        switch (rc.kind) {
          case 'clap': { const c = Math.sin(rt * 16); L = Rr = P(-1.45, -.15 - c * .22, -.95); mood = 'happy'; break; }
          case 'wave': Rr = P(-2.8, .55 + sw * .4, -.45); mood = 'wink'; headZ = .15; break;
          case 'taunt': Rr = P(-1.5, .05, -.2 - (sw + 1) * .9); L = P(-.1, .75, -1.7); upX -= .14; headX -= .25; headZ = .12; mood = 'taunt'; break;
          case 'thumbs': Rr = P(-2.0, .2, -.55); thumbsUp = true; mood = 'wink'; headZ = -.12; break;
          case 'cry': L = Rr = P(-1.85, -.5, -2.25); mood = 'cry'; headX += .35; upY += Math.sin(rt * 22) * .008; break;
          case 'laugh': L = Rr = P(-.45, -.2, -1.95); upX -= .22; headX -= .4; upY += Math.abs(Math.sin(rt * 14)) * .04; mood = 'laugh'; break;
        }
      }
      R.setMood(mood);
      R.up.position.y = lerp(R.up.position.y, upY + Math.sin(t * 1.4 + i * 1.7) * .006, k(12));
      R.up.rotation.x = lerp(R.up.rotation.x, upX, k(8));
      R.hips.forEach(h => { h.rotation.x = -Math.PI / 2 * (1 - st); });
      R.knees.forEach(n => { n.rotation.x = Math.PI / 2 * (1 - st); });
      R.arms.forEach(ar => {
        const T = ar.sx < 0 ? L : Rr;
        ar.sp.rotation.x = lerp(ar.sp.rotation.x, T.x, k(10));
        ar.sp.rotation.z = lerp(ar.sp.rotation.z, T.z * ar.sx, k(10));
        ar.el.rotation.x = lerp(ar.el.rotation.x, T.e, k(10));
        const th = lerp(ar.thumb.scale.y, T.th, k(10)); ar.thumb.scale.set(1, th, 1);
        const showTU = thumbsUp && ar.sx > 0;
        ar.tu.visible = showTU; ar.palm.visible = ar.thumb.visible = !showTU;
        if (showTU) {   // keep the fist upright and facing the table, whatever the arm does
          a.updateMatrixWorld(true);
          const hq = ar.hand.getWorldQuaternion(new THREE.Quaternion()), aq = a.getWorldQuaternion(new THREE.Quaternion());
          ar.tu.quaternion.copy(hq.invert().multiply(aq));
        }
      });
      const ty = (l ? -l[0] : Math.sin(t * .4 + i) * .25) * (e ? 1 - env * .7 : 1) + headY, tp = l ? -l[1] : 0;
      head.rotation.y = lerp(head.rotation.y, ty, k(8));
      head.rotation.x = lerp(head.rotation.x, -tp * .9 + headX, k(8));
      head.rotation.z = lerp(head.rotation.z, headZ, k(8));
    });
    // my own hands in view while I react
    const sr = this.selfR, srt = sr ? t - sr.t0 : 9, P = this.vmParts;
    const on = srt < 3 && ['thumbs', 'wave', 'clap'].includes(sr?.kind) && this.mySeat >= 0;
    this.vm.visible = on;
    if (on) {
      const rise = Math.min(1, srt * 5) * Math.min(1, (3 - srt) * 4), dy = (1 - rise) * -.4;
      Object.values(P).forEach(o => o.visible = false);
      if (sr.kind === 'thumbs') { const o = P.thumb; o.visible = true; o.position.set(.16, -.16 + dy, -.48); o.rotation.set(.1, 2.4, .05); }
      else if (sr.kind === 'wave') { const o = P.waveR; o.visible = true; o.position.set(.22, -.12 + dy, -.55); o.rotation.set(0, 0, Math.sin(srt * 10) * .35); }
      else { const c = Math.abs(Math.sin(srt * 8)) * .09; P.clapL.visible = P.clapR.visible = true;
        P.clapL.position.set(-.04 - c * .5, -.17 + dy, -.55); P.clapL.rotation.set(0, Math.PI / 2 - .2, 0);
        P.clapR.position.set(.04 + c * .5, -.17 + dy, -.55); P.clapR.rotation.set(0, -Math.PI / 2 + .2, 0); }
    }
    this.turnRing.scale.setScalar(1 + Math.sin(t * 5) * .05);
    this.r.render(this.scene, this.cam);
  }
}
