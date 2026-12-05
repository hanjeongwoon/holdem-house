// Avatar model, presets, sanitizing and 3D construction
import * as THREE from 'three';

export const OPTS = {
  head: [['round', '둥근 얼굴'], ['square', '각진 얼굴']],
  hair: [['short', '짧은 머리'], ['side', '옆가르마'], ['long', '긴 머리'], ['ponytail', '포니테일'], ['bun', '똥머리'], ['mohawk', '모히칸'], ['curly', '곱슬'], ['bald', '민머리']],
  outfit: [['tee', '티셔츠'], ['hoodie', '후드티'], ['suit', '정장'], ['vest', '조끼']],
  brows: [['normal', '보통'], ['thick', '진한'], ['angry', '찡그린'], ['worried', '걱정'], ['none', '없음']],
  eyes: [['dot', '점 눈'], ['big', '큰 눈'], ['happy', '웃는 눈'], ['sleepy', '졸린 눈'], ['glasses', '안경'], ['shades', '선글라스']],
  mouth: [['smile', '미소'], ['grin', '활짝'], ['flat', '무표정'], ['smirk', '씩'], ['o', '오!'], ['mustache', '콧수염']],
  hat: [['none', '없음'], ['cap', '야구모자'], ['beanie', '비니'], ['tophat', '중절모'], ['crown', '왕관'], ['party', '고깔']],
  acc: [['none', '없음'], ['bowtie', '나비넥타이'], ['tie', '넥타이'], ['scarf', '목도리'], ['chain', '금목걸이']],
};
export const SKINS = ['#f6d7bf', '#eec19d', '#d9a37a', '#b97b52', '#8d5a3a', '#5e3a26', '#a7d8a0', '#a9c6f2'];
export const COLORS = ['#1b1b1f', '#4a3222', '#8a5a2b', '#d9b26a', '#e8e1d4', '#c0392b', '#e67e22', '#f1c40f', '#27ae60', '#16a085', '#2e86de', '#5f27cd', '#e84393', '#ffffff', '#7f8c8d'];

const base = { name: '', head: 'round', skin: '#eec19d', hair: 'short', hairColor: '#1b1b1f', eyes: 'dot', mouth: 'smile', hat: 'none', hatColor: '#c0392b', top: '#2e86de', outfit: 'tee', brows: 'normal', acc: 'none', blush: true, faceImg: '' };
export const PRESETS = [
  { ...base, id: 'p-ace', name: '에이스', hair: 'side', top: '#1b1b1f', outfit: 'suit', brows: 'thick', acc: 'bowtie', eyes: 'shades', mouth: 'smirk' },
  { ...base, id: 'p-queen', name: '퀸', skin: '#f6d7bf', outfit: 'tee', hair: 'long', hairColor: '#8a5a2b', top: '#c0392b', hat: 'crown', hatColor: '#f1c40f', eyes: 'big', mouth: 'smile', acc: 'chain' },
  { ...base, id: 'p-rookie', name: '루키', skin: '#d9a37a', outfit: 'hoodie', hair: 'curly', hairColor: '#4a3222', top: '#27ae60', hat: 'cap', hatColor: '#2e86de', eyes: 'happy', mouth: 'grin' },
  { ...base, id: 'p-prof', name: '교수님', skin: '#eec19d', hair: 'bald', top: '#7f8c8d', outfit: 'vest', brows: 'worried', eyes: 'glasses', mouth: 'mustache', acc: 'tie', head: 'square' },
  { ...base, id: 'p-sleepy', name: '잠꾸러기', skin: '#f6d7bf', outfit: 'hoodie', hair: 'bun', hairColor: '#d9b26a', top: '#e84393', eyes: 'sleepy', mouth: 'o', acc: 'scarf' },
  { ...base, id: 'p-punk', name: '펑크', skin: '#b97b52', brows: 'angry', hair: 'mohawk', hairColor: '#e84393', top: '#1b1b1f', eyes: 'dot', mouth: 'flat', acc: 'chain', head: 'square' },
  { ...base, id: 'p-magic', name: '마술사', skin: '#e8e1d4', outfit: 'suit', hair: 'short', hairColor: '#e8e1d4', top: '#5f27cd', hat: 'tophat', hatColor: '#1b1b1f', eyes: 'big', mouth: 'smirk', acc: 'bowtie' },
  { ...base, id: 'p-alien', name: '외계인', skin: '#a7d8a0', brows: 'none', hair: 'bald', top: '#16a085', hat: 'party', hatColor: '#f1c40f', eyes: 'big', mouth: 'o', blush: false },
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
    outfit: pick(a.outfit, OPTS.outfit, 'tee'),
    brows: pick(a.brows, OPTS.brows, 'normal'),
    blush: !!a.blush,
    faceImg: typeof a.faceImg === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(a.faceImg) && a.faceImg.length < 60000 ? a.faceImg : '',
  };
  return out;
}

export function randomAvatar() {
  const r = l => l[Math.floor(Math.random() * l.length)];
  return sanitize({
    head: r(OPTS.head)[0], skin: r(SKINS.slice(0, 6)), hair: r(OPTS.hair)[0], hairColor: r(COLORS), eyes: r(OPTS.eyes)[0],
    mouth: r(OPTS.mouth)[0], outfit: r(OPTS.outfit)[0], brows: r(OPTS.brows.slice(0, 4))[0], hat: Math.random() < .5 ? 'none' : r(OPTS.hat)[0], hatColor: r(COLORS), top: r(COLORS), acc: r(OPTS.acc)[0], blush: Math.random() < .6,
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
    case 'laugh': // > <
      ctx.lineWidth = 8;
      for (const [x, y] of E) { const s = x < 128 ? 1 : -1; ctx.beginPath(); ctx.moveTo(x - s * 14, y - 12); ctx.lineTo(x + s * 12, y); ctx.lineTo(x - s * 14, y + 12); ctx.stroke(); }
      break;
    case 'wink':
      ctx.beginPath(); ctx.ellipse(E[0][0], E[0][1], 10, 14, 0, 0, 7); ctx.fill();
      ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(E[1][0], E[1][1] + 8, 16, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      break;
    case 'tight': // squeezed shut, crying
      ctx.lineWidth = 8;
      for (const [x, y] of E) { ctx.beginPath(); ctx.moveTo(x - 16, y + 2); ctx.quadraticCurveTo(x, y - 8, x + 16, y + 2); ctx.stroke(); }
      break;
    default:
      for (const [x, y] of E) { ctx.beginPath(); ctx.ellipse(x, y, 9, 12, 0, 0, 7); ctx.fill(); }
  }
  if (a.brows !== 'none' && a.eyes !== 'shades') {
    ctx.strokeStyle = '#2d211b'; ctx.lineWidth = a.brows === 'thick' ? 11 : 6;
    for (const [x, y] of E) {
      const s = x < 128 ? -1 : 1, by = y - (a.eyes === 'big' ? 40 : 30);
      ctx.beginPath();
      if (a.brows === 'angry') { ctx.moveTo(x + s * 20, by - 8); ctx.lineTo(x - s * 18, by + 6); }
      else if (a.brows === 'worried') { ctx.moveTo(x + s * 20, by + 6); ctx.lineTo(x - s * 18, by - 6); }
      else { ctx.moveTo(x - 18, by + 2); ctx.quadraticCurveTo(x, by - 8, x + 18, by + 2); }
      ctx.stroke();
    }
  }
  if (a.tears) {
    ctx.fillStyle = 'rgba(90,170,255,.9)';
    for (const [x, y] of E) { ctx.beginPath(); ctx.moveTo(x - 6, y + 12); ctx.quadraticCurveTo(x - 12, y + 60, x - 4, y + 80); ctx.quadraticCurveTo(x + 6, y + 60, x + 4, y + 12); ctx.fill(); }
  }
  if (a.blush) {
    ctx.fillStyle = 'rgba(240,110,110,.45)';
    for (const x of [72, 184]) { ctx.beginPath(); ctx.ellipse(x, 150, 18, 10, 0, 0, 7); ctx.fill(); }
  }
  ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineWidth = 7;
  switch (a.mouth) {
    case 'grin':
      ctx.fillStyle = '#7a2a2a'; ctx.beginPath(); ctx.moveTo(98, 160); ctx.quadraticCurveTo(128, 205, 158, 160); ctx.closePath(); ctx.fill();
      ctx.lineWidth = 5; ctx.stroke(); break;
    case 'flat': ctx.beginPath(); ctx.moveTo(108, 172); ctx.lineTo(148, 172); ctx.stroke(); break;
    case 'open': // big laughing D mouth with tongue
      ctx.fillStyle = '#6b1f24'; ctx.beginPath(); ctx.moveTo(90, 158); ctx.quadraticCurveTo(128, 222, 166, 158); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8737a'; ctx.beginPath(); ctx.ellipse(128, 192, 20, 10, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillRect(98, 158, 60, 9);
      ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(90, 158); ctx.quadraticCurveTo(128, 222, 166, 158); ctx.closePath(); ctx.stroke(); break;
    case 'wail':
      ctx.fillStyle = '#6b1f24'; ctx.beginPath(); ctx.ellipse(128, 182, 22, 16, 0, Math.PI, 0); ctx.lineTo(150, 186); ctx.quadraticCurveTo(128, 176, 106, 186); ctx.closePath(); ctx.fill();
      ctx.lineWidth = 5; ctx.stroke(); break;
    case 'frown': ctx.beginPath(); ctx.moveTo(106, 180); ctx.quadraticCurveTo(128, 160, 150, 180); ctx.stroke(); break;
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
let gradMap = null;
function toonGrad() {
  if (gradMap) return gradMap;
  gradMap = new THREE.DataTexture(new Uint8Array([90, 90, 90, 255, 170, 170, 170, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
  gradMap.minFilter = gradMap.magFilter = THREE.NearestFilter; gradMap.needsUpdate = true;
  return gradMap;
}
// cel-shaded look: flat colour bands read clearly from across the table
const mat = (c, o = {}) => (o.metalness ? new THREE.MeshStandardMaterial({ color: c, roughness: .4, ...o }) : new THREE.MeshToonMaterial({ color: c, gradientMap: toonGrad() }));
// inked outline (inverted hull pushed out along normals)
const outlineMat = new THREE.MeshBasicMaterial({ color: 0x14100e, side: THREE.BackSide });
outlineMat.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * 0.016;'); };
function addOutlines(root) {
  const list = [];
  root.traverse(o => { if (o.isMesh && !o.userData.noOutline && o.material !== outlineMat) { o.geometry.computeBoundingSphere(); if (o.geometry.boundingSphere.radius > .035) list.push(o); } });
  for (const o of list) { const ol = new THREE.Mesh(o.geometry, outlineMat); ol.userData.noOutline = true; ol.raycast = () => { }; o.add(ol); }
}

export function buildAvatar(a) {
  a = sanitize(a);
  const g = new THREE.Group();
  const skin = mat(a.skin, { roughness: .6 }), shirt = mat(a.top, { roughness: .8 }), hairM = mat(a.hairColor, { roughness: .85 }), hatM = mat(a.hatColor, { roughness: .6 });
  const white = mat('#f3f1ec', { roughness: .7 }), dark = mat('#23262e', { roughness: .8 });
  // rig: g -> up (pivot at hips) -> inner (original coordinates); legs and arms get their own pivots
  const up = new THREE.Group(); up.position.y = .52; g.add(up);
  const inner = new THREE.Group(); inner.position.y = -.52; up.add(inner);
  const add = (geo, m, x = 0, y = 0, z = 0, parent = inner) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); parent.add(o); return o; };
  const rig = { up, hips: [], knees: [], arms: [] };
  // torso: smooth lathe profile (waist -> chest -> shoulders -> neck)
  const prof = [[0, .52], [.17, .52], [.19, .6], [.21, .78], [.215, .9], [.2, 1.0], [.16, 1.06], [.09, 1.1], [0, 1.11]].map(([x, y]) => new THREE.Vector2(x, y));
  const torsoGeo = new THREE.LatheGeometry(prof, 32);
  const torso = add(torsoGeo, a.outfit === 'suit' || a.outfit === 'vest' ? white : shirt); torso.scale.set(1.12, 1, .82);
  if (a.outfit === 'suit' || a.outfit === 'vest') {
    // open jacket / vest over a white shirt: two front panels + back
    const jacket = new THREE.Mesh(new THREE.LatheGeometry(prof.map(v => new THREE.Vector2(v.x * 1.04 + .004, v.y)), 32, Math.PI * .58, Math.PI * 1.84), shirt);
    jacket.scale.copy(torso.scale); g.add(jacket);
    if (a.outfit === 'suit') for (const sx of [-1, 1]) { // lapels
      const lap = add(new THREE.BoxGeometry(.05, .2, .012), shirt, sx * .06, .96, .175); lap.rotation.z = sx * .35; lap.rotation.x = -.25;
    }
  }
  if (a.outfit === 'hoodie') {
    const hood = add(new THREE.TorusGeometry(.12, .055, 12, 24), shirt, 0, 1.08, -.03); hood.rotation.x = Math.PI / 2 - .35;
    for (const sx of [-1, 1]) add(new THREE.CylinderGeometry(.007, .007, .14, 6), white, sx * .045, 1.0, .17);
    const pocket = add(new THREE.BoxGeometry(.24, .1, .02), shirt, 0, .66, .17); pocket.rotation.x = -.1;
  }
  if (a.outfit === 'tee') { const col = add(new THREE.TorusGeometry(.085, .014, 8, 24), mat(a.top, { roughness: .9 }), 0, 1.09, .01); col.rotation.x = Math.PI / 2 - .2; }
  // legs: hip -> thigh -> knee -> shin (seated pose = hip -90deg, knee +90deg)
  const shoe = mat('#15161a', { roughness: .5 });
  for (const sx of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(sx * .1, .55, .02); g.add(hip);
    add(new THREE.CapsuleGeometry(.08, .3, 6, 12), dark, 0, -.2, 0, hip);
    const knee = new THREE.Group(); knee.position.y = -.4; hip.add(knee);
    add(new THREE.CapsuleGeometry(.068, .34, 6, 12), dark, 0, -.22, 0, knee);
    const sh = add(new THREE.BoxGeometry(.11, .07, .2), shoe, 0, -.45, .04, knee);
    hip.rotation.x = -Math.PI / 2; knee.rotation.x = Math.PI / 2;
    rig.hips.push(hip); rig.knees.push(knee);
  }
  // arms: shoulder pivot -> upper arm -> elbow pivot -> forearm -> hand (mitten + thumb)
  const upperG = new THREE.CapsuleGeometry(.058, .2, 6, 12), foreG = new THREE.CapsuleGeometry(.052, .19, 6, 12);
  for (const sx of [-1, 1]) {
    const sp = new THREE.Group(); sp.position.set(sx * .235, 1.0, 0); inner.add(sp);
    add(new THREE.SphereGeometry(.075, 16, 12), shirt, 0, 0, 0, sp);
    add(upperG, shirt, 0, -.15, 0, sp);
    const el = new THREE.Group(); el.position.y = -.3; sp.add(el);
    add(foreG, shirt, 0, -.13, 0, el);
    add(new THREE.CylinderGeometry(.056, .056, .035, 14), a.outfit === 'suit' ? white : shirt, 0, -.25, 0, el);
    const hand = new THREE.Group(); hand.position.y = -.31; el.add(hand);
    const palm = add(new THREE.SphereGeometry(.068, 16, 12), skin, 0, -.02, 0, hand); palm.scale.set(.85, 1.1, .7);
    const thumb = add(new THREE.CapsuleGeometry(.022, .05, 4, 8), skin, -sx * .055, .005, .03, hand); thumb.rotation.z = -sx * .5;
    // a dedicated big "thumbs up" fist, shown only for that reaction (kept upright by the scene)
    const tu = new THREE.Group(); tu.visible = false; hand.add(tu);
    const fist = add(new THREE.BoxGeometry(.11, .1, .1), skin, 0, 0, 0, tu);
    for (let f = 0; f < 4; f++) add(new THREE.CapsuleGeometry(.018, .06, 4, 8), skin, 0, .035 - f * .024, .05, tu).rotation.z = Math.PI / 2;
    const bigThumb = add(new THREE.CapsuleGeometry(.03, .09, 6, 10), skin, -sx * .03, .1, .01, tu);
    tu.scale.setScalar(1.35);
    sp.rotation.set(-.55, 0, sx * .1); el.rotation.x = -1.0;
    rig.arms.push({ sp, el, hand, thumb, palm, tu, sx });
  }
  const neck = add(new THREE.CylinderGeometry(.06, .068, .1, 14), skin, 0, 1.15, 0);
  // accessory
  if (a.acc === 'bowtie') {
    for (const sx of [-1, 1]) { const w = add(new THREE.ConeGeometry(.04, .07, 4), mat('#111'), sx * .035, 1.08, .1); w.rotation.z = sx * Math.PI / 2; }
    add(new THREE.SphereGeometry(.017, 8, 6), mat('#111'), 0, 1.08, .11);
  } else if (a.acc === 'tie') {
    const tm = mat('#8e1b1b'); add(new THREE.BoxGeometry(.04, .035, .02), tm, 0, 1.07, .11);
    const t = add(new THREE.BoxGeometry(.055, .26, .015), tm, 0, .92, .18); t.rotation.x = -.2;
  } else if (a.acc === 'scarf') {
    const s = add(new THREE.TorusGeometry(.1, .045, 10, 24), mat('#e74c3c', { roughness: 1 }), 0, 1.12, 0); s.rotation.x = Math.PI / 2;
    const tail = add(new THREE.BoxGeometry(.07, .2, .03), mat('#e74c3c', { roughness: 1 }), .06, .99, .16); tail.rotation.x = -.2;
  } else if (a.acc === 'chain') {
    const s = add(new THREE.TorusGeometry(.12, .011, 8, 32), mat('#f5c542', { metalness: .9, roughness: .25 }), 0, 1.03, .06); s.rotation.x = Math.PI / 2 - .55;
  }
  // head group (rotates with look)
  const head = new THREE.Group(); head.position.y = 1.4; head.scale.setScalar(1.18); inner.add(head); g.userData.head = head;
  const R = .19, sq = a.head === 'square';
  const keepEyes = e => (a.eyes === 'shades' ? 'shades' : e);
  const MOODS = {
    happy: { eyes: keepEyes('happy'), mouth: 'grin', blush: true, brows: 'normal' },
    sad: { eyes: keepEyes('sleepy'), brows: 'worried', mouth: 'frown' },
    laugh: { eyes: keepEyes('laugh'), mouth: 'open', blush: true, brows: 'normal' },
    cry: { eyes: keepEyes('tight'), brows: 'worried', mouth: 'wail', tears: true },
    wink: { eyes: keepEyes('wink'), mouth: 'grin', brows: 'normal' },
    taunt: { eyes: keepEyes('dot'), brows: 'angry', mouth: 'smirk' },
    shock: { eyes: keepEyes('big'), brows: 'worried', mouth: 'o' },
  };
  const faces = {}, faceOf = mood => faces[mood] ||= faceTexture(MOODS[mood] ? { ...a, ...MOODS[mood] } : a);
  const fmat = new THREE.MeshToonMaterial({ map: faceOf('base'), gradientMap: toonGrad(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  if (sq) {
    add(new RoundedBox(.34, .36, .32, .07), skin, 0, 0, 0, head);
    add(new THREE.PlaneGeometry(.36, .36), fmat, 0, -.01, .162, head).userData.noOutline = true;
  } else {
    const hm = add(new THREE.SphereGeometry(R, 40, 30), skin, 0, 0, 0, head); hm.scale.set(1, 1.04, .98);
    const face = add(new THREE.SphereGeometry(R * 1.005, 40, 20, Math.PI / 2 - .95, 1.9, Math.PI / 2 - .85, 1.7), fmat, 0, 0, 0, head); face.scale.copy(hm.scale); face.userData.noOutline = true;
  }
  const fz = sq ? .165 : R * .98;
  if (!a.faceImg) { const nose = add(new THREE.SphereGeometry(.024, 12, 10), skin, 0, -.02, fz, head); nose.scale.set(1, .8, .9); }
  for (const sx of [-1, 1]) { const e = add(new THREE.SphereGeometry(.04, 12, 10), skin, sx * (sq ? .172 : .185), -.01, -.01, head); e.scale.set(.6, 1, 1); }
  const top = sq ? .18 : R * 1.04;
  // hair
  const cap = (s = 1.06, cut = .5, rx = -.25) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(R * s, 32, 16, 0, Math.PI * 2, 0, Math.PI * cut), hairM);
    if (sq) m.scale.set(1.08, 1.02, 1.02); m.rotation.x = rx; head.add(m); return m;
  };
  const bangs = () => { const b = new THREE.Mesh(new THREE.SphereGeometry(R * 1.07, 24, 8, Math.PI * .2, Math.PI * .6, Math.PI * .22, Math.PI * .16), hairM); b.rotation.y = Math.PI; b.scale.set(sq ? 1.1 : 1, 1, 1); head.add(b); };
  if (a.hair === 'short') { cap(1.07, .42); bangs(); }
  else if (a.hair === 'side') { cap(1.08, .45, -.2); const sw = add(new THREE.SphereGeometry(R * .7, 20, 12), hairM, -.07, .1, .08, head); sw.scale.set(1.1, .45, .8); }
  else if (a.hair === 'long' || a.hair === 'ponytail') {
    cap(1.08, .5, -.18); bangs();
    if (a.hair === 'long') {
      const back = add(new THREE.CylinderGeometry(.18, .21, .38, 24, 1, true, Math.PI * .55, Math.PI * .9), hairM, 0, -.14, -.01, head);
      back.material = hairM.clone(); back.material.side = THREE.DoubleSide; back.userData.noOutline = true;
      for (const sx of [-1, 1]) { const lock = add(new THREE.CapsuleGeometry(.045, .22, 6, 10), hairM, sx * .16, -.13, .04, head); lock.rotation.z = sx * .08; }
    } else {
      add(new THREE.SphereGeometry(.05, 12, 10), hairM, 0, .06, -.18, head);
      const tail = add(new THREE.CapsuleGeometry(.05, .2, 6, 10), hairM, 0, -.08, -.23, head); tail.rotation.x = .35;
    }
  } else if (a.hair === 'bun') {
    cap(1.07, .46, -.2); bangs();
    add(new THREE.SphereGeometry(.08, 20, 14), hairM, 0, top + .03, -.07, head);
  } else if (a.hair === 'mohawk') {
    for (let i = 0; i < 5; i++) { const sp = add(new THREE.ConeGeometry(.045, .18, 8), hairM, 0, top + .05 - Math.abs(i - 1.5) * .02, .1 - i * .06, head); sp.rotation.x = -.3 + i * .18; }
  } else if (a.hair === 'curly') {
    for (let ring = 0; ring < 3; ring++) {
      const n = [7, 11, 13][ring], rr = [.05, .12, .17][ring], y = [top + .01, top - .03, top - .1][ring];
      for (let i = 0; i < n; i++) { const an = i / n * Math.PI * 2 + ring; if (ring === 2 && Math.sin(an) > .55) continue; add(new THREE.SphereGeometry(.058, 10, 8), hairM, Math.cos(an) * rr, y, Math.sin(an) * rr - .02, head); }
    }
  }
  // hat
  if (a.hat === 'cap') {
    add(new THREE.SphereGeometry(R * 1.11, 28, 12, 0, Math.PI * 2, 0, Math.PI * .45), hatM, 0, .02, 0, head);
    const brim = add(new THREE.CylinderGeometry(.14, .14, .014, 24, 1, false, -Math.PI / 2, Math.PI), hatM, 0, .07, .13, head); brim.rotation.x = .12;
    add(new THREE.SphereGeometry(.018, 8, 6), hatM, 0, top + .03, 0, head);
  } else if (a.hat === 'beanie') {
    const c = add(new THREE.SphereGeometry(R * 1.13, 28, 12, 0, Math.PI * 2, 0, Math.PI * .5), hatM, 0, .02, 0, head); c.scale.y = 1.12;
    const rim = add(new THREE.TorusGeometry(R * 1.1, .03, 8, 32), hatM, 0, .03, 0, head); rim.rotation.x = Math.PI / 2;
    add(new THREE.SphereGeometry(.045, 12, 10), mat('#fff', { roughness: 1 }), 0, top + .09, 0, head);
  } else if (a.hat === 'tophat') {
    add(new THREE.CylinderGeometry(.27, .27, .02, 32), hatM, 0, top - .02, 0, head);
    add(new THREE.CylinderGeometry(.155, .16, .26, 32), hatM, 0, top + .11, 0, head);
    add(new THREE.CylinderGeometry(.162, .162, .045, 32), mat('#8e1b1b'), 0, top + .02, 0, head);
  } else if (a.hat === 'crown') {
    const gold = mat(a.hatColor, { metalness: .85, roughness: .25 });
    const ring = add(new THREE.CylinderGeometry(.15, .14, .07, 28, 1, true), gold, 0, top - .01, 0, head); ring.material.side = THREE.DoubleSide; ring.userData.noOutline = true;
    for (let i = 0; i < 6; i++) { const an = i / 6 * Math.PI * 2; add(new THREE.ConeGeometry(.03, .08, 6), gold, Math.cos(an) * .15, top + .06, Math.sin(an) * .15, head); add(new THREE.SphereGeometry(.014, 8, 6), mat('#e0245e', { roughness: .2 }), Math.cos(an) * .155, top - .01, Math.sin(an) * .155, head); }
  } else if (a.hat === 'party') {
    const c = add(new THREE.ConeGeometry(.1, .28, 24), hatM, .02, top + .12, 0, head); c.rotation.z = -.15;
    add(new THREE.SphereGeometry(.03, 10, 8), mat('#fff'), .045, top + .27, 0, head);
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  addOutlines(g);
  rig.mood = 'base';
  rig.setMood = mood => { if (a.faceImg || rig.mood === mood) return; rig.mood = mood; fmat.map = faceOf(mood); fmat.needsUpdate = true; };
  g.userData.rig = rig;
  return g;
}

// rounded box geometry (small helper)
class RoundedBox extends THREE.BufferGeometry {
  constructor(w, h, d, r) {
    super();
    const s = new THREE.SphereGeometry(1, 24, 16);
    const p = s.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      p.setXYZ(i, Math.sign(x) * (w / 2 - r) + x * r, Math.sign(y) * (h / 2 - r) + y * r, Math.sign(z) * (d / 2 - r) + z * r);
    }
    s.computeVertexNormals();
    this.copy(s);
  }
}

// Preview renderer (lobby/editor)
export class Preview {
  constructor(canvas) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.r.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(30, 1, .1, 20);
    this.cam.position.set(0, 1.3, 2.4); this.cam.lookAt(0, 1.08, 0);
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
