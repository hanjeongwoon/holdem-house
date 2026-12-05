// Avatar model, presets, sanitizing and 3D construction
import * as THREE from 'three';
import { buildHuman, whenReady, humansReady, isReady } from './human.js';
import { poseFor } from './poses.js';
export { humansReady };

export const OPTS = {
  body: [['m', '남성'], ['f', '여성']],
  eyewear: [['none', '없음'], ['glasses', '안경'], ['shades', '선글라스']],
  facial: [['none', '없음'], ['mustache', '콧수염'], ['goatee', '염소수염'], ['beard', '턱수염']],
  head: [['oval', '갸름한'], ['round', '둥근'], ['square', '각진'], ['long', '긴'], ['heart', '하트형']],
  nose: [['small', '작은 코'], ['normal', '보통'], ['big', '큰 코']],
  lips: [['thin', '얇은 입술'], ['normal', '보통'], ['full', '도톰한 입술']],
  eyeColor: [['brown', '갈색'], ['dark', '흑갈색'], ['hazel', '헤이즐'], ['blue', '파랑'], ['green', '초록'], ['gray', '회색']],
  hair: [['short', '짧은 머리'], ['side', '옆가르마'], ['long', '긴 머리'], ['ponytail', '포니테일'], ['bun', '똥머리'], ['mohawk', '모히칸'], ['curly', '곱슬'], ['bald', '민머리']],
  outfit: [['tee', '티셔츠'], ['hoodie', '후드티'], ['suit', '정장'], ['vest', '조끼']],
  brows: [['normal', '보통'], ['thick', '진한'], ['angry', '찡그린'], ['worried', '걱정'], ['none', '없음']],
  eyes: [['dot', '점 눈'], ['big', '큰 눈'], ['happy', '웃는 눈'], ['sleepy', '졸린 눈'], ['glasses', '안경'], ['shades', '선글라스']],
  mouth: [['smile', '미소'], ['grin', '활짝'], ['flat', '무표정'], ['smirk', '씩'], ['o', '오!'], ['mustache', '콧수염']],
  hat: [['none', '없음'], ['cap', '야구모자'], ['beanie', '비니'], ['tophat', '중절모'], ['crown', '왕관'], ['party', '고깔']],
  acc: [['none', '없음'], ['bowtie', '나비넥타이'], ['tie', '넥타이'], ['scarf', '목도리'], ['chain', '금목걸이']],
};
export const SKINS = ['#f3d5c0', '#e8bf9f', '#d6a27c', '#b98260', '#8f5c3e', '#5f3b28'];
export const COLORS = ['#1b1b1f', '#4a3222', '#8a5a2b', '#d9b26a', '#e8e1d4', '#c0392b', '#e67e22', '#f1c40f', '#27ae60', '#16a085', '#2e86de', '#5f27cd', '#e84393', '#ffffff', '#7f8c8d'];

const base = { name: '', nose: 'normal', lips: 'normal', eyeColor: 'dark', body: 'm', eyewear: 'none', facial: 'none', head: 'oval', skin: '#eec19d', hair: 'short', hairColor: '#1b1b1f', eyes: 'dot', mouth: 'smile', hat: 'none', hatColor: '#c0392b', top: '#2e86de', outfit: 'tee', brows: 'normal', acc: 'none', blush: true, faceImg: '' };
export const PRESETS = [
  { ...base, id: 'p-ace', name: '에이스', facial: 'goatee', eyewear: 'shades', hair: 'side', top: '#1b1b1f', outfit: 'suit', brows: 'thick', acc: 'bowtie', eyes: 'shades', mouth: 'smirk', head: 'square', nose: 'normal', lips: 'thin', eyeColor: 'dark' },
  { ...base, id: 'p-queen', name: '퀸', body: 'f', skin: '#f6d7bf', outfit: 'tee', hair: 'long', hairColor: '#8a5a2b', top: '#c0392b', hat: 'crown', hatColor: '#f1c40f', eyes: 'big', mouth: 'smile', acc: 'chain', head: 'heart', nose: 'small', lips: 'full', eyeColor: 'green' },
  { ...base, id: 'p-rookie', name: '루키', skin: '#d9a37a', outfit: 'hoodie', hair: 'curly', hairColor: '#4a3222', top: '#27ae60', hat: 'cap', hatColor: '#2e86de', eyes: 'happy', mouth: 'grin', head: 'round', nose: 'normal', lips: 'normal', eyeColor: 'hazel' },
  { ...base, id: 'p-prof', name: '교수님', eyewear: 'glasses', facial: 'mustache', skin: '#eec19d', hair: 'bald', top: '#7f8c8d', outfit: 'vest', brows: 'worried', eyes: 'glasses', mouth: 'mustache', acc: 'tie', head: 'long', nose: 'big', lips: 'thin', eyeColor: 'gray' },
  { ...base, id: 'p-sleepy', name: '잠꾸러기', body: 'f', skin: '#f6d7bf', outfit: 'hoodie', hair: 'bun', hairColor: '#d9b26a', top: '#e84393', eyes: 'sleepy', mouth: 'o', acc: 'scarf', head: 'round', nose: 'small', lips: 'full', eyeColor: 'blue' },
  { ...base, id: 'p-punk', name: '펑크', facial: 'beard', skin: '#b97b52', brows: 'angry', hair: 'mohawk', hairColor: '#e84393', top: '#1b1b1f', eyes: 'dot', mouth: 'flat', acc: 'chain', head: 'square', nose: 'big', lips: 'normal', eyeColor: 'dark' },
  { ...base, id: 'p-magic', name: '마술사', body: 'f', hair: 'long', skin: '#f3d5c0', outfit: 'suit', hairColor: '#1b1b1f', top: '#5f27cd', hat: 'tophat', hatColor: '#1b1b1f', eyes: 'big', mouth: 'smirk', acc: 'bowtie', head: 'oval', nose: 'normal', lips: 'full', eyeColor: 'gray' },
  { ...base, id: 'p-alien', name: '파티걸', body: 'f', hair: 'ponytail', hairColor: '#d9b26a', skin: '#e8bf9f', top: '#16a085', hat: 'party', hatColor: '#f1c40f', eyes: 'big', mouth: 'o', head: 'oval', nose: 'small', lips: 'normal', eyeColor: 'blue' },
];

const hex = v => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
const pick = (v, list, d) => list.some(o => o[0] === v) ? v : d;

export function sanitize(a) {
  a = a && typeof a === 'object' ? a : {};
  const legacyF = ['long', 'ponytail', 'bun'].includes(a.hair);
  const out = {
    body: a.body === 'm' || a.body === 'f' ? a.body : legacyF ? 'f' : 'm',
    eyewear: pick(a.eyewear, OPTS.eyewear, a.eyes === 'glasses' || a.eyes === 'shades' ? a.eyes : 'none'),
    facial: pick(a.facial, OPTS.facial, a.mouth === 'mustache' ? 'mustache' : 'none'),
    id: typeof a.id === 'string' ? a.id.slice(0, 40).replace(/[^\w-]/g, '') : '',
    name: typeof a.name === 'string' ? a.name.slice(0, 16) : '',
    by: typeof a.by === 'string' ? a.by.slice(0, 12) : '',
    head: pick(a.head, OPTS.head, 'oval'),
    nose: pick(a.nose, OPTS.nose, 'normal'),
    lips: pick(a.lips, OPTS.lips, 'normal'),
    eyeColor: pick(a.eyeColor, OPTS.eyeColor, 'dark'),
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
    body: r(OPTS.body)[0], eyewear: Math.random() < .7 ? 'none' : r(OPTS.eyewear)[0], facial: Math.random() < .6 ? 'none' : r(OPTS.facial)[0],
    head: r(OPTS.head)[0], nose: r(OPTS.nose)[0], lips: r(OPTS.lips)[0], eyeColor: r(OPTS.eyeColor)[0], skin: r(SKINS), hair: r(OPTS.hair)[0], hairColor: r(COLORS), eyes: r(OPTS.eyes)[0],
    mouth: r(OPTS.mouth)[0], outfit: r(OPTS.outfit)[0], brows: r(OPTS.brows.slice(0, 4))[0], hat: Math.random() < .5 ? 'none' : r(OPTS.hat)[0], hatColor: r(COLORS), top: r(COLORS), acc: r(OPTS.acc)[0], blush: Math.random() < .6,
  });
}

export function avatarKey(a) { return JSON.stringify(a); }


// ---- 3D character (realistic human; filled in as soon as the models are decoded) ----
export function buildAvatar(a, opts = {}) {
  a = sanitize(a);
  const g = new THREE.Group();
  whenReady(() => { const rig = buildHuman(a, g, opts); g.userData.rig = rig; g.userData.head = rig.head; g.dispatchEvent({ type: 'ready' }); });
  return g;
}
const STAND = poseFor({ st: 1 });
STAND.lean = 0; STAND.pitch = 0; STAND.l = STAND.r = { t: [.21, .86, .0], pole: [.5, -.4, -.8], f: [-.2, -1, .2], pn: [-1, 0, 0], curl: .35 };

// Preview renderer (lobby/editor): standing, slowly turning
export class Preview {
  constructor(canvas) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.r.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.r.toneMapping = THREE.ACESFilmicToneMapping;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(30, 1, .1, 20);
    this.cam.position.set(0, 1.4, 2.9); this.cam.lookAt(0, 1.2, 0);
    this.scene.add(new THREE.HemisphereLight(0xfff4e0, 0x404050, 1.6));
    const d = new THREE.DirectionalLight(0xffffff, 2.2); d.position.set(1, 2, 2); this.scene.add(d);
    const b = new THREE.DirectionalLight(0xbfd8ff, 1.2); b.position.set(-2, 1.5, -1.5); this.scene.add(b);
    this.t = 0; this.canvas = canvas;
    let last = performance.now();
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      const now = performance.now(), dt = Math.min(.05, (now - last) / 1000); last = now;
      if (!this.model || !canvas.isConnected || canvas.offsetParent === null) return;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== Math.floor(w * this.r.getPixelRatio())) { this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
      this.t += dt; this.model.rotation.y = Math.sin(this.t * .7) * .55;
      const rig = this.model.userData.rig;
      if (rig) { STAND.yaw = Math.sin(this.t * .5) * .2; rig.apply(STAND, dt); }
      this.r.render(this.scene, this.cam);
    };
    loop();
  }
  set(a) {
    if (this.model) this.scene.remove(this.model);
    this.model = buildAvatar(a); this.scene.add(this.model);
    const m = this.model, settle = () => { for (let i = 0; i < 60; i++) m.userData.rig?.apply(STAND, .05); };
    if (m.userData.rig) settle(); else m.addEventListener('ready', settle);
  }
}

// small head-and-shoulders portrait (data url) for lists; a plain disc until the models are ready
let iconR = null, iconScene = null, iconCam = null;
export function faceIcon(a, size = 64) {
  a = sanitize(a);
  if (!isReady()) {
    const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d');
    x.fillStyle = a.top; x.fillRect(0, 0, size, size); x.fillStyle = a.skin; x.beginPath(); x.arc(size / 2, size * .45, size * .26, 0, 7); x.fill();
    return c.toDataURL();
  }
  if (!iconR) {
    iconR = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); iconR.toneMapping = THREE.ACESFilmicToneMapping;
    iconScene = new THREE.Scene();
    iconScene.add(new THREE.HemisphereLight(0xfff4e0, 0x404050, 1.6));
    const d = new THREE.DirectionalLight(0xffffff, 2.4); d.position.set(1, 2, 3); iconScene.add(d);
    iconCam = new THREE.PerspectiveCamera(24, 1, .1, 10);
  }
  iconR.setSize(size * 2, size * 2, false);
  const g = buildAvatar(a); iconScene.add(g);
  for (let i = 0; i < 40; i++) g.userData.rig.apply({ ...STAND, yaw: 0 }, .05);
  g.updateMatrixWorld(true);
  const hp = g.userData.head.getWorldPosition(new THREE.Vector3());
  const top = a.hat === 'tophat' ? .2 : a.hat === 'party' ? .14 : .06;
  iconCam.position.set(.22, hp.y + .1 + top * .4, .95 + top); iconCam.lookAt(0, hp.y + .06 + top * .3, 0);
  iconR.setClearColor(new THREE.Color(a.top).lerp(new THREE.Color('#1a1512'), .55), 1);
  iconR.render(iconScene, iconCam);
  iconScene.remove(g);
  g.traverse(o => { if (o.isMesh) o.material.dispose?.(); });
  const c = document.createElement('canvas'); c.width = c.height = size;
  c.getContext('2d').drawImage(iconR.domElement, 0, 0, size, size);
  return c.toDataURL();
}
