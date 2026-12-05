// Avatar model, presets, sanitizing and 3D construction
import * as THREE from 'three';

export const OPTS = {
  head: [['round', '둥근 얼굴'], ['square', '각진 얼굴']],
  hair: [['short', '짧은 머리'], ['long', '긴 머리'], ['bun', '똥머리'], ['mohawk', '모히칸'], ['curly', '곱슬'], ['bald', '민머리']],
  eyes: [['dot', '점 눈'], ['big', '큰 눈'], ['happy', '웃는 눈'], ['sleepy', '졸린 눈'], ['glasses', '안경'], ['shades', '선글라스']],
  mouth: [['smile', '미소'], ['grin', '활짝'], ['flat', '무표정'], ['smirk', '씩'], ['o', '오!'], ['mustache', '콧수염']],
  hat: [['none', '없음'], ['cap', '야구모자'], ['beanie', '비니'], ['tophat', '중절모'], ['crown', '왕관'], ['party', '고깔']],
  acc: [['none', '없음'], ['bowtie', '나비넥타이'], ['tie', '넥타이'], ['scarf', '목도리'], ['chain', '금목걸이']],
};
export const SKINS = ['#f6d7bf', '#eec19d', '#d9a37a', '#b97b52', '#8d5a3a', '#5e3a26', '#a7d8a0', '#a9c6f2'];
export const COLORS = ['#1b1b1f', '#4a3222', '#8a5a2b', '#d9b26a', '#e8e1d4', '#c0392b', '#e67e22', '#f1c40f', '#27ae60', '#16a085', '#2e86de', '#5f27cd', '#e84393', '#ffffff', '#7f8c8d'];

const base = { name: '', head: 'round', skin: '#eec19d', hair: 'short', hairColor: '#1b1b1f', eyes: 'dot', mouth: 'smile', hat: 'none', hatColor: '#c0392b', top: '#2e86de', acc: 'none', blush: true, faceImg: '' };
export const PRESETS = [
  { ...base, id: 'p-ace', name: '에이스', hair: 'short', top: '#1b1b1f', acc: 'bowtie', eyes: 'shades', mouth: 'smirk' },
  { ...base, id: 'p-queen', name: '퀸', skin: '#f6d7bf', hair: 'long', hairColor: '#8a5a2b', top: '#c0392b', hat: 'crown', hatColor: '#f1c40f', eyes: 'big', mouth: 'smile', acc: 'chain' },
  { ...base, id: 'p-rookie', name: '루키', skin: '#d9a37a', hair: 'curly', hairColor: '#4a3222', top: '#27ae60', hat: 'cap', hatColor: '#2e86de', eyes: 'happy', mouth: 'grin' },
  { ...base, id: 'p-prof', name: '교수님', skin: '#eec19d', hair: 'bald', top: '#7f8c8d', eyes: 'glasses', mouth: 'mustache', acc: 'tie', head: 'square' },
  { ...base, id: 'p-sleepy', name: '잠꾸러기', skin: '#f6d7bf', hair: 'bun', hairColor: '#d9b26a', top: '#e84393', eyes: 'sleepy', mouth: 'o', acc: 'scarf' },
  { ...base, id: 'p-punk', name: '펑크', skin: '#b97b52', hair: 'mohawk', hairColor: '#e84393', top: '#1b1b1f', eyes: 'dot', mouth: 'flat', acc: 'chain', head: 'square' },
  { ...base, id: 'p-magic', name: '마술사', skin: '#e8e1d4', hair: 'short', hairColor: '#e8e1d4', top: '#5f27cd', hat: 'tophat', hatColor: '#1b1b1f', eyes: 'big', mouth: 'smirk', acc: 'bowtie' },
  { ...base, id: 'p-alien', name: '외계인', skin: '#a7d8a0', hair: 'bald', top: '#16a085', hat: 'party', hatColor: '#f1c40f', eyes: 'big', mouth: 'o', blush: false },
];

const hex = v => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
const pick = (v, list, d) => list.some(o => o[0] === v) ? v : d;

export function sanitize(a) {
  a = a && typeof a === 'object' ? a : {};
  const out = {
    id: typeof a.id === 'string' ? a.id.slice(0, 40).replace(/[^\w-]/g, '') : '',
    name: typeof a.name === 'string' ? a.name.slice(0, 16) : '',
    by: typeof a.by === 'string' ? a.by.slice(0, 12) : '',
    head: pick(a.head, OPTS.head, 'round'),
    skin: hex(a.skin) ? a.skin : base.skin,
    hair: pick(a.hair, OPTS.hair, 'short'),
    hairColor: hex(a.hairColor) ? a.hairColor : base.hairColor,
    eyes: pick(a.eyes, OPTS.eyes, 'dot'),
    mouth: pick(a.mouth, OPTS.mouth, 'smile'),
    hat: pick(a.hat, OPTS.hat, 'none'),
    hatColor: hex(a.hatColor) ? a.hatColor : base.hatColor,
    top: hex(a.top) ? a.top : base.top,
    acc: pick(a.acc, OPTS.acc, 'none'),
    blush: !!a.blush,
    faceImg: typeof a.faceImg === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(a.faceImg) && a.faceImg.length < 60000 ? a.faceImg : '',
  };
  return out;
}

export function randomAvatar() {
  const r = l => l[Math.floor(Math.random() * l.length)];
  return sanitize({
    head: r(OPTS.head)[0], skin: r(SKINS.slice(0, 6)), hair: r(OPTS.hair)[0], hairColor: r(COLORS), eyes: r(OPTS.eyes)[0],
    mouth: r(OPTS.mouth)[0], hat: Math.random() < .5 ? 'none' : r(OPTS.hat)[0], hatColor: r(COLORS), top: r(COLORS), acc: r(OPTS.acc)[0], blush: Math.random() < .6,
  });
}

export function avatarKey(a) { return JSON.stringify(a); }

// ---- face texture ----
const imgCache = new Map();
function loadImg(src, cb) {
  if (imgCache.has(src)) { const im = imgCache.get(src); if (im.complete) cb(im); else im.addEventListener('load', () => cb(im)); return; }
  const im = new Image(); im.onload = () => cb(im); im.src = src; imgCache.set(src, im);
}

export function drawFace(ctx, a, S = 256) {
  ctx.clearRect(0, 0, S, S);
  const k = S / 256;
  ctx.save(); ctx.scale(k, k);
  const ink = '#241a16';
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // eyes at y=110, x=88/168
  const E = [[92, 112], [164, 112]];
  ctx.fillStyle = ink; ctx.strokeStyle = ink; ctx.lineWidth = 7;
  const glasses = (fill) => {
    ctx.lineWidth = 6; ctx.strokeStyle = '#111';
    for (const [x, y] of E) { ctx.beginPath(); ctx.roundRect(x - 30, y - 22, 60, 44, 14); if (fill) { ctx.fillStyle = '#111'; ctx.fill(); } ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(122, 108); ctx.quadraticCurveTo(128, 100, 134, 108); ctx.stroke();
    if (fill) { ctx.fillStyle = 'rgba(255,255,255,.35)'; for (const [x, y] of E) { ctx.beginPath(); ctx.ellipse(x - 12, y - 8, 9, 5, -.4, 0, 7); ctx.fill(); } }
  };
  switch (a.eyes) {
    case 'big':
      for (const [x, y] of E) {
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(x, y, 20, 24, 0, 0, 7); ctx.fill();
        ctx.lineWidth = 4; ctx.stroke();
        ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(x + 3, y + 4, 11, 0, 7); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + 7, y - 1, 4, 0, 7); ctx.fill();
      }
      break;
    case 'happy':
      for (const [x, y] of E) { ctx.beginPath(); ctx.arc(x, y + 8, 16, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); }
      break;
    case 'sleepy':
      for (const [x, y] of E) { ctx.beginPath(); ctx.arc(x, y - 4, 16, Math.PI * .15, Math.PI * .85); ctx.stroke(); }
      break;
    case 'glasses':
      for (const [x, y] of E) { ctx.beginPath(); ctx.arc(x, y, 8, 0, 7); ctx.fill(); }
      glasses(false); break;
    case 'shades': glasses(true); break;
    default:
      for (const [x, y] of E) { ctx.beginPath(); ctx.ellipse(x, y, 9, 12, 0, 0, 7); ctx.fill(); }
  }
  if (a.blush) {
    ctx.fillStyle = 'rgba(240,110,110,.35)';
    for (const x of [72, 184]) { ctx.beginPath(); ctx.ellipse(x, 150, 18, 10, 0, 0, 7); ctx.fill(); }
  }
  ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineWidth = 7;
  switch (a.mouth) {
    case 'grin':
      ctx.fillStyle = '#7a2a2a'; ctx.beginPath(); ctx.moveTo(98, 160); ctx.quadraticCurveTo(128, 205, 158, 160); ctx.closePath(); ctx.fill();
      ctx.lineWidth = 5; ctx.stroke(); break;
    case 'flat': ctx.beginPath(); ctx.moveTo(108, 172); ctx.lineTo(148, 172); ctx.stroke(); break;
    case 'smirk': ctx.beginPath(); ctx.moveTo(106, 172); ctx.quadraticCurveTo(136, 178, 154, 160); ctx.stroke(); break;
    case 'o': ctx.lineWidth = 6; ctx.beginPath(); ctx.ellipse(128, 172, 11, 14, 0, 0, 7); ctx.stroke(); break;
    case 'mustache':
      ctx.fillStyle = '#3b2a20';
      ctx.beginPath(); ctx.moveTo(128, 154); ctx.bezierCurveTo(108, 140, 82, 150, 80, 168); ctx.bezierCurveTo(98, 160, 112, 166, 128, 162);
      ctx.bezierCurveTo(144, 166, 158, 160, 176, 168); ctx.bezierCurveTo(174, 150, 148, 140, 128, 154); ctx.fill();
      ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(114, 182); ctx.quadraticCurveTo(128, 188, 142, 182); ctx.stroke(); break;
    default: ctx.beginPath(); ctx.moveTo(104, 164); ctx.quadraticCurveTo(128, 188, 152, 164); ctx.stroke();
  }
  ctx.restore();
}

function faceTexture(a, onReady) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (a.faceImg) {
    loadImg(a.faceImg, im => {
      ctx.save(); ctx.beginPath(); ctx.ellipse(128, 132, 104, 118, 0, 0, 7); ctx.clip();
      const s = Math.max(208 / im.width, 236 / im.height);
      ctx.drawImage(im, 128 - im.width * s / 2, 132 - im.height * s / 2, im.width * s, im.height * s);
      ctx.restore(); tex.needsUpdate = true; onReady?.();
    });
  } else drawFace(ctx, a);
  return tex;
}

// ---- 3D model: origin at seat base on floor, facing +Z ----
const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .7, metalness: 0, ...o });

export function buildAvatar(a) {
  a = sanitize(a);
  const g = new THREE.Group();
  const skin = mat(a.skin), shirt = mat(a.top), hairM = mat(a.hairColor, { roughness: .9 }), hatM = mat(a.hatColor);
  // torso
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(.17, .22, .56, 20), shirt);
  torso.position.y = .80; g.add(torso);
  const shoulders = new THREE.Mesh(new THREE.SphereGeometry(.18, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), shirt);
  shoulders.scale.set(1.18, .45, 1); shoulders.position.y = 1.07; g.add(shoulders);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(.055, .065, .1, 12), skin); neck.position.y = 1.13; g.add(neck);
  // legs
  for (const sx of [-1, 1]) {
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(.075, .085, .42, 12), mat('#2b2f3a'));
    thigh.rotation.x = Math.PI / 2; thigh.position.set(sx * .1, .56, .18); g.add(thigh);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(.065, .07, .5, 12), mat('#2b2f3a'));
    shin.position.set(sx * .1, .3, .38); g.add(shin);
    // arms resting toward the table
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(.055, .06, .34, 12), shirt);
    upper.position.set(sx * .23, .93, .06); upper.rotation.x = .5; upper.rotation.z = sx * .12; g.add(upper);
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(.05, .055, .32, 12), shirt);
    fore.position.set(sx * .2, .8, .3); fore.rotation.x = Math.PI / 2 - .15; fore.rotation.z = sx * -.25; g.add(fore);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(.06, 12, 10), skin);
    hand.position.set(sx * .14, .8, .47); g.add(hand);
  }
  // accessory
  if (a.acc === 'bowtie') {
    const bm = mat('#111');
    for (const sx of [-1, 1]) { const w = new THREE.Mesh(new THREE.ConeGeometry(.045, .08, 4), bm); w.rotation.z = sx * Math.PI / 2; w.position.set(sx * .04, 1.06, .165); g.add(w); }
  } else if (a.acc === 'tie') {
    const t = new THREE.Mesh(new THREE.BoxGeometry(.06, .3, .02), mat('#8e1b1b')); t.position.set(0, .92, .2); t.rotation.x = -.18; g.add(t);
  } else if (a.acc === 'scarf') {
    const s = new THREE.Mesh(new THREE.TorusGeometry(.1, .045, 10, 20), mat('#e74c3c', { roughness: 1 })); s.rotation.x = Math.PI / 2; s.position.y = 1.12; g.add(s);
  } else if (a.acc === 'chain') {
    const s = new THREE.Mesh(new THREE.TorusGeometry(.13, .012, 8, 30), mat('#f5c542', { metalness: .9, roughness: .25 })); s.rotation.x = Math.PI / 2 - .5; s.position.set(0, 1.04, .06); g.add(s);
  }
  // head group (rotates with look)
  const head = new THREE.Group(); head.position.y = 1.32; g.add(head); g.userData.head = head;
  const R = .17;
  let face;
  const ftex = faceTexture(a);
  const fmat = new THREE.MeshStandardMaterial({ map: ftex, transparent: true, roughness: .8, depthWrite: false });
  if (a.head === 'square') {
    const hm = new THREE.Mesh(new THREE.BoxGeometry(.32, .34, .3), skin); head.add(hm);
    face = new THREE.Mesh(new THREE.PlaneGeometry(.3, .3), fmat); face.position.z = .151;
  } else {
    const hm = new THREE.Mesh(new THREE.SphereGeometry(R, 32, 24), skin); hm.scale.set(1, 1.08, 1); head.add(hm);
    face = new THREE.Mesh(new THREE.SphereGeometry(R * 1.01, 32, 16, Math.PI / 2 - .95, 1.9, Math.PI / 2 - .85, 1.7), fmat);
    face.scale.set(1, 1.08, 1);
  }
  head.add(face);
  // ears
  for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.035, 10, 8), skin); e.position.set(sx * (a.head === 'square' ? .165 : .165), 0, 0); head.add(e); }
  const top = a.head === 'square' ? .17 : R * 1.08;
  // hair
  const cap = (s = 1.06, cut = .5) => { const m = new THREE.Mesh(new THREE.SphereGeometry(R * s, 28, 14, 0, Math.PI * 2, 0, Math.PI * cut), hairM); if (a.head === 'square') m.scale.set(1.12, 1, 1.05); return m; };
  if (a.hair === 'short') { const c = cap(1.06, .42); c.rotation.x = -.25; c.position.y = .015; head.add(c); }
  else if (a.hair === 'long') {
    const c = cap(1.07, .5); c.rotation.x = -.2; head.add(c);
    const back = new THREE.Mesh(new THREE.CylinderGeometry(.17, .2, .34, 20, 1, true, Math.PI * .6, Math.PI * .8), hairM);
    back.material = hairM.clone(); back.material.side = THREE.DoubleSide; back.position.set(0, -.12, -.01); head.add(back);
  } else if (a.hair === 'bun') {
    const c = cap(1.06, .45); c.rotation.x = -.2; head.add(c);
    const b = new THREE.Mesh(new THREE.SphereGeometry(.075, 16, 12), hairM); b.position.set(0, top + .02, -.07); head.add(b);
  } else if (a.hair === 'mohawk') {
    const m = new THREE.Mesh(new THREE.BoxGeometry(.05, .12, .3), hairM); m.position.set(0, top + .01, -.02); head.add(m);
  } else if (a.hair === 'curly') {
    for (let i = 0; i < 16; i++) {
      const ang = i / 16 * Math.PI * 2, rr = i % 2 ? .1 : .14;
      const b = new THREE.Mesh(new THREE.SphereGeometry(.06, 10, 8), hairM);
      b.position.set(Math.cos(ang) * rr, top - .03 + (i % 2 ? .04 : 0), Math.sin(ang) * rr - .02); head.add(b);
    }
  }
  // hat
  if (a.hat === 'cap') {
    const c = new THREE.Mesh(new THREE.SphereGeometry(R * 1.1, 24, 12, 0, Math.PI * 2, 0, Math.PI * .45), hatM); c.position.y = .02; head.add(c);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, .015, 20, 1, false, -Math.PI / 2, Math.PI), hatM);
    brim.position.set(0, .06, .12); brim.rotation.x = .12; head.add(brim);
  } else if (a.hat === 'beanie') {
    const c = new THREE.Mesh(new THREE.SphereGeometry(R * 1.12, 24, 12, 0, Math.PI * 2, 0, Math.PI * .5), hatM); c.position.y = .02; c.scale.y = 1.1; head.add(c);
    const p = new THREE.Mesh(new THREE.SphereGeometry(.04, 10, 8), mat('#fff')); p.position.y = top + .07; head.add(p);
  } else if (a.hat === 'tophat') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(.26, .26, .02, 28), hatM); brim.position.y = top - .01; head.add(brim);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(.15, .15, .24, 28), hatM); body.position.y = top + .11; head.add(body);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(.152, .152, .04, 28), mat('#8e1b1b')); band.position.y = top + .02; head.add(band);
  } else if (a.hat === 'crown') {
    const gold = mat(a.hatColor, { metalness: .85, roughness: .25 });
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(.14, .14, .07, 24, 1, true), gold); ring.material.side = THREE.DoubleSide; ring.position.y = top; head.add(ring);
    for (let i = 0; i < 6; i++) { const ang = i / 6 * Math.PI * 2; const sp = new THREE.Mesh(new THREE.ConeGeometry(.03, .08, 6), gold); sp.position.set(Math.cos(ang) * .14, top + .07, Math.sin(ang) * .14); head.add(sp); }
  } else if (a.hat === 'party') {
    const c = new THREE.Mesh(new THREE.ConeGeometry(.1, .28, 20), hatM); c.position.y = top + .12; c.rotation.z = .15; head.add(c);
  }
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
  return g;
}

// Preview renderer (lobby/editor)
export class Preview {
  constructor(canvas) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.r.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(30, 1, .1, 20);
    this.cam.position.set(0, 1.25, 2.3); this.cam.lookAt(0, 1.05, 0);
    this.scene.add(new THREE.HemisphereLight(0xfff4e0, 0x404050, 2.2));
    const d = new THREE.DirectionalLight(0xffffff, 1.6); d.position.set(1, 2, 2); this.scene.add(d);
    this.t = 0; this.canvas = canvas;
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      if (!this.model || !canvas.isConnected || canvas.offsetParent === null) return;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== Math.floor(w * this.r.getPixelRatio())) { this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
      this.t += .016; this.model.rotation.y = Math.sin(this.t * .8) * .6;
      this.r.render(this.scene, this.cam);
    };
    loop();
  }
  set(a) {
    if (this.model) this.scene.remove(this.model);
    this.model = buildAvatar(a); this.scene.add(this.model);
  }
}

// small 2D face icon (data url) for lists
export function faceIcon(a, size = 64) {
  a = sanitize(a);
  const c = document.createElement('canvas'); c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = a.top; ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = a.skin; ctx.beginPath(); ctx.arc(size / 2, size * .56, size * .38, 0, 7); ctx.fill();
  if (a.hair !== 'bald') { ctx.fillStyle = a.hairColor; ctx.beginPath(); ctx.arc(size / 2, size * .5, size * .39, Math.PI * 1.05, Math.PI * 1.95); ctx.fill(); }
  const f = document.createElement('canvas'); f.width = f.height = 256; drawFace(f.getContext('2d'), a);
  ctx.drawImage(f, size * .18, size * .22, size * .64, size * .64);
  return c.toDataURL();
}
