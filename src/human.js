// Realistic humans: CC0 Quaternius "Universal Base Characters" (male / female), posed procedurally.
// Clothes are skinned shells cut from the body mesh, hair / hats / glasses are fitted to the head.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import maleGlb from '../models/male.glb';
import femaleGlb from '../models/female.glb';

const BASES = {};
let ready = false;
const pending = [];
export const isReady = () => ready;
export const humansReady = Promise.all([['m', maleGlb], ['f', femaleGlb]].map(([k, bin]) => new Promise((res, rej) => {
  const buf = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength);
  new GLTFLoader().parse(buf, '', g => { BASES[k] = prep(g.scene); res(); }, rej);
}))).then(() => { ready = true; pending.splice(0).forEach(f => f()); });
export function whenReady(f) { if (ready) f(); else pending.push(f); }

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
const qAxis = (ax, a) => new THREE.Quaternion().setFromAxisAngle(ax, a);
const qEuler = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
const basisQ = (bx, by, bz) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(bx, by, bz));

// ---------- analyse a loaded base model once ----------
function prep(scene) {
  scene.updateMatrixWorld(true);
  let body = null, eyes = null, brows = null;
  scene.traverse(o => {
    if (!o.isSkinnedMesh) return;
    if (/eye/i.test(o.name) && !/brow/i.test(o.name) && !/face\.001/i.test(o.name)) eyes = o;
    else if (/brow|^face$/i.test(o.name)) brows = o;
    else if (/face\.001/i.test(o.name)) eyes = o;
    if (!body || o.geometry.attributes.position.count > body.geometry.attributes.position.count) body = o;
  });
  const bones = {};
  scene.traverse(o => { if (o.isBone) bones[o.name] = o; });
  const rest = {};
  for (const [n, b] of Object.entries(bones)) {
    rest[n] = { q: b.getWorldQuaternion(Q()), p: b.getWorldPosition(V()), lq: b.quaternion.clone(), lp: b.position.clone(), parent: b.parent?.isBone ? b.parent.name : null };
  }
  for (const r of Object.values(rest)) r.pq = r.parent ? rest[r.parent].q.clone() : Q();
  const rootInv = bones.pelvis.parent.matrixWorld.clone().invert();
  // per-vertex bone weights of the body (bind pose, character space)
  const geo = body.geometry, pos = geo.attributes.position, n = pos.count;
  const ji = geo.attributes.skinIndex, wi = geo.attributes.skinWeight;
  const boneNames = body.skeleton.bones.map(b => b.name);
  const weightOf = (i, set) => { let s = 0; for (let k = 0; k < 4; k++) if (set.has(boneNames[ji.getComponent(i, k)])) s += wi.getComponent(i, k); return s; };
  // women: slimmer arms (pull the arm surface toward the bone line, bind pose)
  if (/Female/i.test(body.name)) {
    const mw = body.matrixWorld, mi = mw.clone().invert(), w = V(), c = V(), seg = new THREE.Line3();
    for (const sd of ['l', 'r']) {
      const parts = [[new Set(['upperarm_' + sd]), rest['upperarm_' + sd].p, rest['lowerarm_' + sd].p, .16], [new Set(['lowerarm_' + sd]), rest['lowerarm_' + sd].p, rest['hand_' + sd].p, .1]];
      for (const [set, a, b, k] of parts) {
        seg.set(a, b);
        for (let i = 0; i < n; i++) { const wt = weightOf(i, set); if (wt < .05) continue; w.fromBufferAttribute(pos, i).applyMatrix4(mw); seg.closestPointToPoint(w, true, c); w.lerp(c, k * wt).applyMatrix4(mi); pos.setXYZ(i, w.x, w.y, w.z); }
      }
    }
    pos.needsUpdate = true; geo.computeVertexNormals();
  }
  // head surface (in Head-bone local space) for fitting hair and hats
  const head = bones.Head, headInv = head.matrixWorld.clone().invert();
  const hs = new Set(['Head']), tri = [];
  const v = V(), loc = [];
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(body.matrixWorld).applyMatrix4(headInv); loc.push(v.clone()); }
  const idx = geo.index.array, keep = [];
  for (let t = 0; t < idx.length; t += 3) if ([0, 1, 2].every(k => weightOf(idx[t + k], hs) > .5)) keep.push(idx[t], idx[t + 1], idx[t + 2]);
  const hg = new THREE.BufferGeometry(); const arr = new Float32Array(keep.length * 3);
  keep.forEach((vi, j) => loc[vi].toArray(arr, j * 3)); hg.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  hg.computeBoundingBox();
  const hb = hg.boundingBox, hc = hb.getCenter(V()); hc.y = hb.min.y + (hb.max.y - hb.min.y) * .58; hc.z -= .005;
  const rp = new Float32Array(n * 3); for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(body.matrixWorld); v.toArray(rp, i * 3); }
  geo.setAttribute('restP', new THREE.BufferAttribute(rp, 3));
  const fz = (y, wx = .03, wy = .015) => { let m = -1; for (let i = 0; i < n; i++) { const x = rp[i * 3], yy = rp[i * 3 + 1]; if (Math.abs(x) < wx && Math.abs(yy - y) < wy && rp[i * 3 + 2] > m) m = rp[i * 3 + 2]; } return m; };
  const headMesh = new THREE.Mesh(hg, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  // eyes
  let eyeC = V(0, hc.y, hb.max.z - .02), eyeHalf = .032;
  if (eyes) { const eg = eyes.geometry; eg.computeBoundingBox(); const eb = eg.boundingBox.clone().applyMatrix4(eyes.matrixWorld).applyMatrix4(headInv); eyeC = eb.getCenter(V()); eyeHalf = (eb.max.x - eb.min.x) / 2 - .012; eyeC.z = eb.max.z; }
  if (brows) { const bp = brows.geometry.attributes.position, br = new Float32Array(bp.count * 3); for (let i = 0; i < bp.count; i++) { v.fromBufferAttribute(bp, i).applyMatrix4(brows.matrixWorld); v.toArray(br, i * 3); } brows.geometry.setAttribute('restP', new THREE.BufferAttribute(br, 3)); }
  const base = { scene, body, eyes, brows, bones, rest, rootInv, weightOf, boneNames, headMesh, hc, hb, eyeC, eyeHalf, rcache: new Map(), fz };
  // limb lengths
  { const e = eyeC.clone().add(rest.Head.p), fem = /Female/i.test(body.name), my = e.y - (fem ? .072 : .076); base.lm = { eye: V(eyeHalf, e.y, e.z), mouth: V(my, fz(my + .006, .012, .004), fem ? .021 : .023) }; }
  base.len = s => ({ a: rest['lowerarm_' + s].p.distanceTo(rest['upperarm_' + s].p), b: rest['hand_' + s].p.distanceTo(rest['lowerarm_' + s].p) });
  return base;
}

// distance from the head centre to the skin along a direction (head-local), cached
const ray = new THREE.Raycaster();
function headR(B, dir) {
  const k = dir.x.toFixed(3) + dir.y.toFixed(3) + dir.z.toFixed(3);
  let r = B.rcache.get(k);
  if (r === undefined) {
    ray.set(B.hc, dir); ray.far = .4;
    const hit = ray.intersectObject(B.headMesh, false);
    if (hit.length) r = hit[hit.length - 1].distance;
    else { const s = B.hb.getSize(V()).multiplyScalar(.5); r = 1 / Math.sqrt((dir.x / s.x) ** 2 + (dir.y / (s.y * .9)) ** 2 + (dir.z / s.z) ** 2); }
    B.rcache.set(k, r);
  }
  return r;
}
// spherical direction: polar from top (0 = crown), az from front (+z), positive toward character's left (+x)
const sdir = (pol, az) => V(Math.sin(pol) * Math.sin(az), Math.cos(pol), Math.sin(pol) * Math.cos(az));

// ---------- textures ----------
let strandTex = null, fabricTex = null, knitTex = null, fadeT = null;
function fadeTex() { // alpha: solid, then thinning out toward the hairline (v = 1)
  if (fadeT) return fadeT;
  const c = document.createElement('canvas'); c.width = 4; c.height = 64; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, '#fff'); g.addColorStop(.78, '#fff'); g.addColorStop(1, '#000');
  x.fillStyle = g; x.fillRect(0, 0, 4, 64); fadeT = new THREE.CanvasTexture(c); fadeT.flipY = false; return fadeT;
}
function canvasTex(w, h, draw, rep = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function strands() {
  return strandTex ||= canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = '#9a9a9a'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { const g = 110 + Math.random() * 145 | 0; x.strokeStyle = `rgb(${g},${g},${g})`; x.globalAlpha = .55; x.lineWidth = .6 + Math.random() * 1.4; const px = Math.random() * w; x.beginPath(); x.moveTo(px, 0); x.bezierCurveTo(px + 6, h * .3, px - 6, h * .6, px + Math.random() * 6 - 3, h); x.stroke(); }
  });
}
function fabric() {
  return fabricTex ||= canvasTex(128, 128, (x, w, h) => {
    x.fillStyle = '#e6e6e6'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { const g = 200 + Math.random() * 55 | 0; x.fillStyle = `rgb(${g},${g},${g})`; x.fillRect(Math.random() * w, Math.random() * h, 1, 2); }
    x.globalAlpha = .18; for (let y = 0; y < h; y += 2) { x.fillStyle = y % 4 ? '#fff' : '#bbb'; x.fillRect(0, y, w, 1); }
  }, 6);
}
function knit() {
  return knitTex ||= canvasTex(64, 64, (x, w, h) => {
    x.fillStyle = '#ddd'; x.fillRect(0, 0, w, h); x.strokeStyle = '#9a9a9a'; x.lineWidth = 2;
    for (let i = 0; i < w; i += 8) for (let j = 0; j < h; j += 8) { x.beginPath(); x.moveTo(i, j); x.lineTo(i + 4, j + 8); x.lineTo(i + 8, j); x.stroke(); }
  }, 4);
}
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .8, ...o });

// ---------- clothing ----------
// One smoothed, welded copy of the body surface is shared by every garment; each garment pushes it out
// along the normal by its own thickness and cuts its outline in the fragment shader using the rest-pose
// position of each point (attribute restP). The body hides itself under clothes the same way.
const clothCache = new Map();
function clothGeo(B) {
  if (clothCache.has(B.body.uuid)) return clothCache.get(B.body.uuid);
  const g = B.body.geometry.clone(), p = g.attributes.position, n = p.count, idx = g.index.array;
  // weld split vertices by position so smoothing does not tear seams
  const key = new Map(), grp = new Int32Array(n);
  for (let i = 0; i < n; i++) { const k = `${Math.round(p.getX(i) * 2000)},${Math.round(p.getY(i) * 2000)},${Math.round(p.getZ(i) * 2000)}`; if (!key.has(k)) key.set(k, key.size); grp[i] = key.get(k); }
  const G = key.size, nb = Array.from({ length: G }, () => new Set());
  for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = grp[idx[t + e]], b = grp[idx[t + (e + 1) % 3]]; nb[a].add(b); nb[b].add(a); }
  let P = new Float32Array(G * 3);
  for (let i = 0; i < n; i++) { P[grp[i] * 3] = p.getX(i); P[grp[i] * 3 + 1] = p.getY(i); P[grp[i] * 3 + 2] = p.getZ(i); }
  // Taubin smoothing (shrink-free): alternate +lambda / -mu steps
  for (let it = 0; it < 16; it++) {
    const w = it % 2 ? -.53 : .5, Np = new Float32Array(P);
    for (let v = 0; v < G; v++) { if (!nb[v].size) continue; let x = 0, y = 0, z = 0; for (const u of nb[v]) { x += P[u * 3]; y += P[u * 3 + 1]; z += P[u * 3 + 2]; } const c = nb[v].size; Np[v * 3] += (x / c - P[v * 3]) * w; Np[v * 3 + 1] += (y / c - P[v * 3 + 1]) * w; Np[v * 3 + 2] += (z / c - P[v * 3 + 2]) * w; }
    P = Np;
  }
  const out = new Float32Array(n * 3); for (let i = 0; i < n; i++) { out[i * 3] = P[grp[i] * 3]; out[i * 3 + 1] = P[grp[i] * 3 + 1]; out[i * 3 + 2] = P[grp[i] * 3 + 2]; }
  g.setAttribute('position', new THREE.BufferAttribute(out, 3)); g.computeVertexNormals();
  const rp = new Float32Array(n * 3), vv = V(); // rest positions of the smoothed surface, for clean cut lines
  for (let i = 0; i < n; i++) { vv.fromArray(out, i * 3).applyMatrix4(B.body.matrixWorld); vv.toArray(rp, i * 3); }
  g.setAttribute('restP', new THREE.BufferAttribute(rp, 3));
  // average normals across welded copies
  const nm = g.attributes.normal, acc = new Float32Array(G * 3);
  for (let i = 0; i < n; i++) { acc[grp[i] * 3] += nm.getX(i); acc[grp[i] * 3 + 1] += nm.getY(i); acc[grp[i] * 3 + 2] += nm.getZ(i); }
  for (let i = 0; i < n; i++) { const v = V(acc[grp[i] * 3], acc[grp[i] * 3 + 1], acc[grp[i] * 3 + 2]).normalize(); nm.setXYZ(i, v.x, v.y, v.z); }
  clothCache.set(B.body.uuid, g); return g;
}
const f3 = x => (+x).toFixed(4);
// GLSL condition: is rest-pose point p inside this garment (shrunk inward by s)?
function zone(B, z, s = 0) {
  const R = B.rest, nk = R.neck_01.p.y, wy = R.pelvis.p.y, sh = Math.abs(R.upperarm_l.p.x), el = Math.abs(R.lowerarm_l.p.x), hx = Math.abs(R.hand_l.p.x);
  if (z.k === 'pants') return `(p.y < ${f3(wy + .07 - s)} && p.y > ${f3(.13 + s)} && abs(p.x) < .35)`;
  if (z.k === 'feet') return `(p.y < ${f3(.075)})`;
  const sleeve = z.sleeve === 'long' ? hx - .035 : z.sleeve === 'short' ? sh + (el - sh) * .42 : sh - .01;
  let c = `(p.y > ${f3(z.hem + s)} && abs(p.x) < ${f3(sleeve - s)} && p.y < ${f3(nk - .035 - s)} + .9 * abs(p.x) + (p.z < 0. ? .03 : 0.)`;
  if (z.open) c += ` && !(p.z > 0. && p.y > ${f3(wy + z.open)} && abs(p.x) < (p.y - ${f3(wy + z.open)}) * .3 + ${f3(s)})`;
  return c + ')';
}
function patchCloth(mat, B, z, off) {
  const cond = zone(B, z);
  mat.side = THREE.DoubleSide;
  mat.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute vec3 restP;\nvarying vec3 vRest;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\nvRest = restP; transformed += objectNormal * ${f3(off)};`);
    sh.fragmentShader = 'varying vec3 vRest;\n' + sh.fragmentShader.replace('void main() {', `void main() {\n{ vec3 p = vRest; if (!${cond}) discard; }`);
  };
  mat.customProgramCacheKey = () => cond + off;
  return mat;
}
function addCloth(B, body, z, off, mat) {
  const m = new THREE.SkinnedMesh(clothGeo(B), patchCloth(mat, B, z, off / body.getWorldScale(V()).x));
  m.bind(body.skeleton, body.bindMatrix); m.castShadow = false; m.frustumCulled = false;
  m.position.copy(body.position); m.quaternion.copy(body.quaternion); m.scale.copy(body.scale);
  body.parent.add(m); return m;
}

// ---------- facial expressions (vertex displacement around rest-pose landmarks) ----------
const FACE_GLSL = `
uniform vec4 uE1; uniform vec4 uE2; uniform vec4 uEye; uniform vec4 uMou; uniform vec4 uS1; uniform vec4 uS2;
vec3 faceDisp(vec3 p) {
  vec3 d = vec3(0.);
  float sd = p.x >= 0. ? 1. : -1., ax = abs(p.x);
  float sm = sd > 0. ? uE1.x : uE1.y, fr = uE1.w;
  // ---- static face shape (uS1: face width, jaw width, chin, face length / uS2: nose, lips, cheekbones, -) ----
  float headM = smoothstep(uS2.w + .01, uS2.w + .05, p.y);                        // above the neck
  float below = smoothstep(uEye.y - .01, uEye.y - .05, p.y) * headM;             // lower face
  float lowJ = smoothstep(uMou.x + .015, uMou.x - .03, p.y) * headM;             // jaw line
  d.x += sd * ax * (uS1.x * .17 * below + uS1.y * .3 * lowJ);
  float frontC = smoothstep(uMou.y - .07, uMou.y - .03, p.z);
  float chinM = smoothstep(uMou.x - .015, uMou.x - .05, p.y) * headM;
  d += vec3(0., -.02, .007) * uS1.z * chinM * frontC;
  d.y -= uS1.w * .02 * smoothstep(uEye.y - .02, uMou.x - .01, p.y) * headM;
  vec3 nb = vec3(0., uEye.y - .045, uMou.y - .005);
  float gn = exp(-dot(p - nb, p - nb) / (.03 * .03)) * smoothstep(uMou.y - .03, uMou.y, p.z);
  d += (p - nb) * uS2.x * .8 * gn;
  float lipB = exp(-pow(p.y - uMou.x, 2.) / (.009 * .009)) * exp(-pow(max(ax - uMou.z * .7, 0.), 2.) / (.01 * .01)) * smoothstep(uMou.y - .02, uMou.y, p.z);
  d += vec3(0., sign(p.y - uMou.x) * .007, .01) * uS2.y * lipB;
  vec3 cb = vec3(sd * .048, uEye.y - .03, uMou.y - .03);
  d += exp(-dot(p - cb, p - cb) / (.022 * .022)) * vec3(sd * .007, .002, .006) * uS2.z;
  // whole-mouth band: both lips move together, more toward the corners (smooth curve, no local bumps)
  float zf = smoothstep(uMou.y - .045, uMou.y - .015, p.z);
  float band = exp(-pow(p.y - uMou.x, 2.) / (.013 * .013)) * exp(-pow(max(ax - uMou.z, 0.), 2.) / (.022 * .022)) * zf;
  float cv = pow(clamp(ax / uMou.z, 0., 1.15), 1.6) * (1. - .35 * smoothstep(uMou.z, uMou.z + .02, ax));
  d += band * cv * (vec3(sd * .002, .010, -.004) * max(sm, 0.) + vec3(sd * .001, -.005, 0.) * max(-sm, 0.) + vec3(0., -.0065, .0005) * fr);
  // cheeks lift and push forward with a smile; chin bunches up with a frown
  vec3 ch = vec3(sd * (uMou.z + .016), uMou.x + .03, uMou.y - .014);
  float gch = exp(-dot(p - ch, p - ch) / (.026 * .026)) * zf;
  d += gch * vec3(0., .006, .003) * max(sm, 0.);
  vec3 cn = vec3(0., uMou.x - .03, uMou.y - .008);
  d += exp(-dot(p - cn, p - cn) / (.02 * .02)) * vec3(0., .004, .002) * fr;
  // slight mouth opening (lower lip only drops a little: the model's lips are one piece)
  float jaw = smoothstep(uMou.x + .001, uMou.x - .008, p.y) * (1. - smoothstep(uMou.x - .07, uMou.x - .095, p.y));
  jaw *= exp(-ax * ax / (.055 * .055)) * smoothstep(uMou.y - .09, uMou.y - .04, p.z);
  d += vec3(0., -.012, -.003) * uE1.z * jaw;
  float ex2 = exp(-pow(p.x - sd * uEye.x, 2.) / (.017 * .017)), lidZ = smoothstep(uEye.z - .022, uEye.z - .008, p.z);
  float up = smoothstep(uEye.y - .002, uEye.y + .006, p.y) * (1. - smoothstep(uEye.y + .014, uEye.y + .022, p.y));
  float lo = smoothstep(uEye.y + .002, uEye.y - .006, p.y) * (1. - smoothstep(uEye.y - .014, uEye.y - .02, p.y));
  float cl = sd > 0. ? uE2.z : uE2.w;
  d.y += ex2 * lidZ * (-up * .011 + lo * .003) * cl + ex2 * lidZ * lo * .0035 * max(sm, 0.);
  float bz = smoothstep(uEye.z - .035, uEye.z - .015, p.z);
  float br = smoothstep(uEye.y + .008, uEye.y + .018, p.y) * (1. - smoothstep(uEye.y + .04, uEye.y + .055, p.y)) * exp(-pow(ax - uEye.x, 2.) / (.03 * .03)) * bz;
  float inner = clamp((uEye.x + .02 - ax) / .035, 0., 1.);
  d.y += br * (.009 * uE2.x - .011 * uE2.y * inner);
  d.x -= br * sd * .003 * max(uE2.y, 0.) * inner;
  return d;
}
`;
function faceUniforms(B) {
  const m = B.lm;
  return { uE1: { value: new THREE.Vector4() }, uE2: { value: new THREE.Vector4() }, uEye: { value: new THREE.Vector4(m.eye.x, m.eye.y, m.eye.z, 0) }, uMou: { value: new THREE.Vector4(m.mouth.x, m.mouth.y, m.mouth.z, 0) }, uS1: { value: new THREE.Vector4() }, uS2: { value: new THREE.Vector4(0, 0, 0, B.rest.neck_01.p.y + .03) } };
}
function patchFace(sh, U, hasRest) {
  Object.assign(sh.uniforms, U);
  sh.vertexShader = (hasRest ? '' : 'attribute vec3 restP;\n') + FACE_GLSL + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += faceDisp(restP);');
}

// makeup (women) / jaw shading (men), painted into the skin
function genderGLSL(B, a) {
  const e = B.lm.eye, m = B.lm.mouth, ex = f3(e.x), ey = f3(e.y), ez = f3(e.z), my = f3(m.x), mz = f3(m.y), mw = f3(m.z);
  if (a.body === 'f') return `{ vec3 p = vRest; float ax = abs(p.x), fr = smoothstep(${mz} - .05, ${mz} - .02, p.z);
    float lip = (1. - smoothstep(.0105, .0145, abs(p.y - (${my} - .0035)) + max(ax - ${mw} * .5, 0.) * .45)) * (1. - smoothstep(${mw} + .001, ${mw} + .007, ax)) * smoothstep(${mz} - .026, ${mz} - .012, p.z);
    float L0 = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
    float up = smoothstep(${my} - .003, ${my} + .002, p.y);
    vec3 lipC = mix(vec3(.55, .1, .16), vec3(.82, .24, .3), up);
    diffuseColor.rgb = mix(diffuseColor.rgb, lipC, lip * .8);
    totalEmissiveRadiance += vec3(.32, .07, .09) * lip * up;
    float bl = exp(-(pow(ax - .046, 2.) + pow(p.y - (${ey} - .036), 2.)) / (.017 * .017)) * fr;
    diffuseColor.rgb *= mix(vec3(1.), vec3(1.1, .86, .88), bl * .7);
    float lid = smoothstep(${ey} + .002, ${ey} + .007, p.y) * (1. - smoothstep(${ey} + .014, ${ey} + .022, p.y)) * exp(-pow(ax - ${ex}, 2.) / (.016 * .016)) * smoothstep(${ez} - .025, ${ez} - .01, p.z);
    diffuseColor.rgb *= mix(vec3(1.), vec3(.78, .66, .66), lid * .8);
    float liner = (1. - smoothstep(.0018, .0035, abs(p.y - (${ey} + .0055 + max(ax - ${ex} - .008, 0.) * .35)))) * smoothstep(${ex} - .016, ${ex} - .01, ax) * (1. - smoothstep(${ex} + .02, ${ex} + .026, ax)) * smoothstep(${ez} - .02, ${ez} - .008, p.z);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.05, .03, .03), liner * .85); }`;
  return `{ vec3 p = vRest; float ax = abs(p.x);
    float jw = smoothstep(${my} - .075, ${my} - .06, p.y) * (1. - smoothstep(${my} + .005 + ax * .25, ${my} + .03 + ax * .3, p.y)) * smoothstep(${mz} - .12, ${mz} - .07, p.z) * (1. - (1. - smoothstep(.006, .012, abs(p.y - ${my}))) * (1. - smoothstep(${mw} - .004, ${mw} + .006, ax)));
    float n = fract(sin(dot(floor(p * 1600.), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    diffuseColor.rgb *= mix(vec3(1.), vec3(.8, .8, .84), jw * (.45 + .3 * n)); }`;
}

// facial hair painted into the skin (so it moves with every expression and never floats)
function beardGLSL(B, a) {
  if (a.facial === 'none' || a.facial === undefined) return '';
  const m = B.lm.mouth, my = f3(m.x), mz = f3(m.y), mw = f3(m.z), hc = new THREE.Color(a.hairColor);
  hc.lerp(new THREE.Color('#2a1d15'), .55); // keep beards believable even with dyed hair
  const col = `vec3(${f3(hc.r * .7)}, ${f3(hc.g * .7)}, ${f3(hc.b * .7)})`;
  const must = `smoothstep(${my} + .0035 - ax * .12, ${my} + .0065 - ax * .12, p.y) * (1. - smoothstep(${my} + .015 - ax * .3, ${my} + .021 - ax * .3, p.y)) * (1. - smoothstep(${mw} + .0, ${mw} + .009, ax))`;
  const chin = `smoothstep(${my} - .056, ${my} - .046, p.y) * (1. - smoothstep(${my} - .016, ${my} - .011, p.y)) * (1. - smoothstep(.016, .026, ax))`;
  const jaw = `smoothstep(${my} - .072, ${my} - .056, p.y) * (1. - (1. - smoothstep(.006, .01, abs(p.y - ${my}))) * (1. - smoothstep(${mw} - .004, ${mw} + .004, ax))) * (1. - smoothstep(${my} - .006 + ax * .25, ${my} + .012 + ax * .3, p.y)) * smoothstep(${mz} - .14, ${mz} - .1, p.z)`;
  const mask = a.facial === 'mustache' ? must : a.facial === 'goatee' ? `max(${must}, ${chin})` : `max(${must}, ${jaw})`;
  return `{ vec3 p = vRest; float ax = abs(p.x);
    float mk = (${mask}) * smoothstep(${mz} - .12, ${mz} - .06, p.z) * step(.0, p.z);
    float n = fract(sin(dot(floor(p * 1400.), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    diffuseColor.rgb = mix(diffuseColor.rgb, ${col} * (.75 + .5 * n), clamp(mk * (.82 + .18 * n), 0., 1.)); }`;
}

// ---------- head-fitted pieces ----------
function surfGeo(B, pol0, pol1, az0, az1, off, nu = 40, nv = 18, polFn) {
  const g = new THREE.BufferGeometry(), pos = [], uv = [], ind = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const az = az0 + (az1 - az0) * i / nu, pmax = polFn ? polFn(az) : pol1, pol = pol0 + (pmax - pol0) * j / nv;
    const d = sdir(pol, az), r = headR(B, d) + (typeof off === 'function' ? off(pol, az, j / nv) : off);
    const p = B.hc.clone().addScaledVector(d, r); pos.push(p.x, p.y, p.z); uv.push(i / nu * 3, j / nv);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; ind.push(a, c, b, b, c, d); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ind); g.computeVertexNormals();
  return g;
}
// hairline: polar angle where hair stops, by azimuth (0 = forehead, pi = nape)
const hairline = (front, side, back) => az => { const c = Math.cos(az); return c >= 0 ? side + (front - side) * c : side + (back - side) * -c; };

function buildHair(B, a, hm, add) {
  const H = a.hair, top = headR(B, Y), hatted = a.hat !== 'none';
  const capM = hm.clone(); capM.alphaMap = fadeTex(); capM.alphaHash = true;
  const cap = (front = 1.0, side = 1.42, back = 1.95, th = .014, vol = .012) =>
    (vol = hatted ? Math.min(vol, .004) : vol, add(surfGeo(B, 0, 0, -Math.PI, Math.PI, (pol, az, t) => th + vol * Math.cos(pol * .9) ** 2 * (1 - t * .6), 64, 22, hairline(front, side, back)), capM));
  if (H === 'bald') return;
  if (H === 'short') cap(1.02, 1.38, 1.9, .012, .014);
  else if (H === 'side') { cap(1.05, 1.4, 1.9, .013, .02); const sw = add(surfGeo(B, .2, .95, -.2, 1.3, (pol, az) => .028 * Math.sin(pol * 2.4) + .012, 20, 10), hm); }
  else if (H === 'curly') {
    cap(.98, 1.45, 1.95, hatted ? .008 : .02, .03);
    const ball = new THREE.SphereGeometry(.026, 10, 8);
    for (let i = 0; i < 70; i++) { const pol = Math.acos(1 - Math.random() * 1.1), az = Math.random() * Math.PI * 2 - Math.PI; if (pol > hairline(.95, 1.4, 1.9)(az) || (hatted && pol < 1.6)) continue; const d = sdir(pol, az); add(ball, hm).position.copy(B.hc).addScaledVector(d, headR(B, d) + .03); }
  } else if (H === 'mohawk') {
    cap(1.0, 1.5, 1.9, .003, 0).material = hm.clone(); // shaved sides: barely-there layer
    if (!hatted) for (const az of [0, Math.PI]) add(surfGeo(B, az ? 0 : .95, az ? 1.7 : 0, az - .2, az + .2, (pol, a2) => .012 + .06 * Math.abs(Math.cos((a2 - az) / .2 * Math.PI / 2)) ** 1.5 * Math.min(1, (az ? 1.75 - pol : pol + .1) * 2.5), 12, 16), hm);
  } else {
    // long hair family: full cap + something hanging down
    cap(1.1, 1.6, 2.15, .014, .016);
    // curtain bangs: parted in the middle, short at the centre, sweeping down to the temples
    const bang = s => add(surfGeo(B, .25, 0, s > 0 ? .005 : -1.3, s > 0 ? 1.3 : -.005, (pol, az, t) => .015 + .012 * Math.sin(t * Math.PI * .8) * Math.min(1, Math.abs(az) * 3) - .009 * t * t, 20, 14,
      az => .95 + .6 * Math.min(1, Math.abs(az) / 1.3) ** .75), hm);
    bang(1); bang(-1);
    if (H === 'long') {
      const g = new THREE.BufferGeometry(), pos = [], uv = [], ind = [], nu = 36, nv = 12, L = .3;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const az = -2.0 + 4.0 * i / nu + Math.PI, t = j / nv, d = sdir(1.55, az), r = headR(B, d) + .016 + t * .035;
        const p = B.hc.clone().addScaledVector(V(d.x, 0, d.z).normalize(), r); p.y = B.hc.y - .01 - t * L - (1 - Math.cos(az - Math.PI)) * t * .02;
        if (Math.abs(az - Math.PI) > 1.6) { p.z += t * .04; }
        pos.push(p.x, p.y, p.z); uv.push(i / nu * 3, t);
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = j * (nu + 1) + i; ind.push(q, q + nu + 1, q + 1, q + 1, q + nu + 1, q + nu + 2); }
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ind); g.computeVertexNormals();
      const m2 = hm.clone(); m2.side = THREE.DoubleSide; add(g, m2);
    } else if (H === 'ponytail') {
      const d = sdir(1.2, Math.PI), base = B.hc.clone().addScaledVector(d, headR(B, d) + .01);
      const curve = new THREE.CatmullRomCurve3([base, base.clone().add(V(0, -.02, -.05)), base.clone().add(V(0, -.12, -.07)), base.clone().add(V(0, -.24, -.04))]);
      const tube = new THREE.TubeGeometry(curve, 16, .028, 10, false);
      const p = tube.attributes.position; // taper
      for (let i = 0; i < p.count; i++) { const k = Math.floor(i / 11) / 16, c = curve.getPoint(k), s = 1 - k * .7 + Math.sin(k * 3) * .2; p.setXYZ(i, c.x + (p.getX(i) - c.x) * s, c.y + (p.getY(i) - c.y) * s, c.z + (p.getZ(i) - c.z) * s); }
      tube.computeVertexNormals(); add(tube, hm);
      add(new THREE.TorusGeometry(.02, .007, 6, 14), std('#222')).position.copy(base.clone().add(V(0, -.01, -.035)));
    } else if (H === 'bun' && !hatted) {
      const d = sdir(.55, Math.PI), m = add(new THREE.SphereGeometry(.045, 20, 14), hm); m.position.copy(B.hc).addScaledVector(d, headR(B, d) + .03); m.scale.set(1, .85, 1);
    }
  }
  return top;
}

function buildHat(B, a, add) {
  const top = headR(B, Y), ty = B.hc.y + top, sx = (B.hb.max.x - B.hb.min.x) / 2, rr = sx + .012, hc = B.hc;
  const col = a.hatColor;
  if (a.hat === 'cap') {
    const m = std(col, { roughness: .85, map: fabric() });
    add(surfGeo(B, 0, 1.25, -Math.PI, Math.PI, .022, 40, 10), m);
    const d = sdir(1.25, 0), p = hc.clone().addScaledVector(d, headR(B, d) + .02);
    const brim = add(new THREE.CylinderGeometry(.085, .085, .008, 24, 1, false, -Math.PI / 2, Math.PI), m); brim.position.copy(p).add(V(0, -.005, .01)); brim.scale.set(1.05, 1, 1.1); brim.rotation.x = .18;
    add(new THREE.SphereGeometry(.011, 8, 6), m).position.set(hc.x, ty + .022, hc.z);
  } else if (a.hat === 'beanie') {
    const m = std(col, { roughness: 1, map: knit() });
    add(surfGeo(B, 0, 1.3, -Math.PI, Math.PI, (pol) => .03 + .012 * Math.cos(pol), 40, 12), m);
    add(surfGeo(B, 1.15, 1.42, -Math.PI, Math.PI, .042, 40, 3), m);
    add(new THREE.SphereGeometry(.035, 14, 10), std('#f2f2f2', { roughness: 1, map: knit() })).position.set(hc.x, ty + .07, hc.z - .01);
  } else if (a.hat === 'tophat') {
    const m = std(col, { roughness: .45 });
    const y0 = ty - .03;
    add(new THREE.CylinderGeometry(rr + .07, rr + .07, .008, 40), m).position.set(hc.x, y0, hc.z);
    add(new THREE.CylinderGeometry(rr + .005, rr, .17, 40), m).position.set(hc.x, y0 + .085, hc.z);
    add(new THREE.CylinderGeometry(rr + .006, rr + .006, .03, 40), std('#6b1515', { roughness: .6 })).position.set(hc.x, y0 + .02, hc.z);
  } else if (a.hat === 'crown') {
    const gold = std(col, { metalness: .9, roughness: .25 }), y0 = ty - .035;
    const ring = add(new THREE.CylinderGeometry(rr + .006, rr, .04, 36, 1, true), gold); ring.material.side = THREE.DoubleSide; ring.position.set(hc.x, y0, hc.z);
    for (let i = 0; i < 8; i++) { const an = i / 8 * Math.PI * 2; add(new THREE.ConeGeometry(.014, .05, 6), gold).position.set(hc.x + Math.cos(an) * rr, y0 + .04, hc.z + Math.sin(an) * rr); add(new THREE.SphereGeometry(.008, 8, 6), std('#c3123e', { roughness: .15 })).position.set(hc.x + Math.cos(an) * (rr + .006), y0, hc.z + Math.sin(an) * (rr + .006)); }
  } else if (a.hat === 'party') {
    const c = add(new THREE.ConeGeometry(.06, .18, 24), std(col, { roughness: .6 })); c.position.set(hc.x + .01, ty + .08, hc.z); c.rotation.z = -.12;
    add(new THREE.SphereGeometry(.018, 10, 8), std('#fff')).position.set(hc.x + .02, ty + .175, hc.z);
  }
}

function buildFace(B, a, add, hairM, FU) {
  const e = B.eyeC, ex = B.eyeHalf;
  if (a.eyewear === 'glasses' || a.eyewear === 'shades') {
    const frame = std(a.eyewear === 'shades' ? '#111' : '#2b2b2b', { metalness: .6, roughness: .3 });
    const z = e.z + .012, r = .02;
    for (const sx of [-1, 1]) {
      const ring = add(new THREE.TorusGeometry(r, .0024, 8, 28), frame); ring.position.set(e.x + sx * ex, e.y, z);
      if (a.eyewear === 'shades') add(new THREE.CircleGeometry(r, 24), new THREE.MeshStandardMaterial({ color: '#0b0b0d', metalness: .4, roughness: .05, transparent: true, opacity: .88 })).position.set(e.x + sx * ex, e.y, z);
      // temple arm back to the ear
      const h0 = V(e.x + sx * (ex + r), e.y + .004, z), d0 = sdir(1.62, sx * 1.35), h1 = B.hc.clone().addScaledVector(d0, headR(B, d0) + .004); h1.y = e.y + .006;
      const mid = V(sx * (Math.abs(h1.x) + .002), e.y + .006, z - .02);
      for (const [p0, p1] of [[h0, mid], [mid, h1]]) { const L = p0.distanceTo(p1), rod = add(new THREE.CylinderGeometry(.0022, .0022, L, 5), frame); rod.position.copy(p0).add(p1).multiplyScalar(.5); rod.quaternion.setFromUnitVectors(Y, p1.clone().sub(p0).normalize()); }
    }
    const br = add(new THREE.TorusGeometry(ex - r, .0022, 6, 12, Math.PI), frame); br.position.set(e.x, e.y + .002, z);
  }
  const hp = B.rest.Head.p, yL = B.lm.mouth.x - hp.y, mz = B.lm.mouth.y - hp.z;
  const polOf = y => { const z = B.fz(y + hp.y, .02, .004) - hp.z; return Math.acos(THREE.MathUtils.clamp(V(0, y - B.hc.y, z - B.hc.z).normalize().y, -1, 1)); };

}

function buildAcc(B, a, attach) {
  const nk = B.rest.neck_01.p, fz = y => B.fz(y) + .026;
  if (a.acc === 'bowtie') {
    const m = std('#111', { roughness: .5 }), y = nk.y - .045;
    for (const sx of [-1, 1]) { const w = new THREE.Mesh(new THREE.ConeGeometry(.02, .04, 4), m); w.rotation.z = sx * Math.PI / 2; attach('spine_03', w, V(sx * .02, y, fz(y) + .006)); }
    attach('spine_03', new THREE.Mesh(new THREE.SphereGeometry(.01, 8, 6), m), V(0, y, fz(y) + .01));
  } else if (a.acc === 'tie') {
    const m = std('#8e1b1b', { roughness: .55 }), y0 = nk.y - .05;
    attach('spine_03', new THREE.Mesh(new THREE.BoxGeometry(.028, .024, .014), m), V(0, y0, fz(y0) + .004));
    for (let i = 0; i < 6; i++) { const y = y0 - .025 - i * .045, w = .03 + Math.min(i, 4) * .004; attach('spine_03', new THREE.Mesh(new THREE.BoxGeometry(w, .062, .005), m), V(0, y, fz(y) + .002)); }
  } else if (a.acc === 'scarf') {
    const m = std('#c0392b', { roughness: 1, map: knit() });
    const s = new THREE.Mesh(new THREE.TorusGeometry(.068, .026, 10, 24), m); s.rotation.x = Math.PI / 2 - .3; s.scale.set(1.05, 1.1, 1); attach('neck_01', s, V(0, nk.y - .015, nk.z + .03));
    const y = nk.y - .13, tail = new THREE.Mesh(new THREE.BoxGeometry(.055, .2, .014), m); attach('spine_03', tail, V(.045, y, fz(y) + .01));
  } else if (a.acc === 'chain') {
    const gold = std('#e8b830', { metalness: 1, roughness: .2 }), c = new THREE.Mesh(new THREE.TorusGeometry(.075, .004, 8, 40, Math.PI), gold);
    const y = nk.y - .06; c.rotation.set(-.9, 0, Math.PI); attach('spine_03', c, V(0, y + .02, fz(y) - .03));
    attach('spine_03', new THREE.Mesh(new THREE.CylinderGeometry(.016, .016, .004, 16), gold), V(0, y - .045, fz(y - .045) + .002)).rotation.x = Math.PI / 2;
  }
}

const SKIN_REF = new THREE.Color('#a87b56');
const PANTS = { tee: '#2c3550', hoodie: '#3a3d44', suit: null, vest: '#2b2b30' };

// ---------- build one character ----------
export function buildHuman(a, g, opts = {}) {
  const B = BASES[a.body] || BASES.m;
  const model = skClone(B.scene);
  g.add(model);
  let body = null, eyes = null, brows = null;
  model.traverse(o => { if (o.isSkinnedMesh) { o.castShadow = true; o.frustumCulled = false; if (o.name === B.body.name) body = o; else if (B.eyes && o.name === B.eyes.name) eyes = o; else if (B.brows && o.name === B.brows.name) brows = o; } });
  const bones = {}; model.traverse(o => { if (o.isBone) bones[o.name] = o; });
  // skin
  const skin = new THREE.Color(a.skin), sm = body.material.clone();
  sm.roughness = .58; body.material = sm;
  sm.onBeforeCompile = sh => {
    sh.uniforms.uSkin = { value: skin }; sh.uniforms.uRef = { value: SKIN_REF };
    sh.fragmentShader = 'uniform vec3 uSkin; uniform vec3 uRef;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 W = vec3(.2126, .7152, .0722); float L = dot(diffuseColor.rgb, W), Lr = dot(uRef, W);
        vec3 chroma = diffuseColor.rgb / max(L, 1e-4), rc = uRef / Lr;
        diffuseColor.rgb = uSkin * (L / Lr) * mix(vec3(1.), chroma / rc, .6); }
      ${genderGLSL(B, a)}
      ${beardGLSL(B, a)}`);
  };
  sm.customProgramCacheKey = () => 'skin' + a.body + a.facial + a.hairColor;
  if (brows) { brows.material = brows.material.clone(); brows.material.color.set(a.hairColor).multiplyScalar(a.body === 'f' ? 1.15 : .85); if (a.body === 'f') { brows.material.transparent = true; brows.material.opacity = .6; } }
  // clothes
  const top = std(a.top, { map: fabric() }), white = std('#f1efe9', { map: fabric() });
  const pantsCol = a.outfit === 'suit' ? new THREE.Color('#1c1d22') : new THREE.Color(PANTS[a.outfit]);
  const pants = std(pantsCol, { map: fabric(), roughness: .9 });
  const shoes = std(a.outfit === 'suit' ? '#121212' : '#f0f0f0', { roughness: .5 });
  const wy = B.rest.pelvis.p.y, zones = [{ k: 'pants' }, { k: 'feet' }];
  const cloth = (z, off, m) => { zones.push(z); addCloth(B, body, z, off, m); };
  addCloth(B, body, { k: 'pants' }, .012, pants);
  if (a.outfit === 'tee') cloth({ hem: wy + .015, sleeve: 'short' }, .014, top);
  else if (a.outfit === 'hoodie') cloth({ hem: wy, sleeve: 'long' }, .02, top);
  else if (a.outfit === 'suit') { cloth({ hem: wy + .015, sleeve: 'none' }, .012, white); cloth({ hem: wy - .02, sleeve: 'long', open: .17 }, .024, top); }
  else if (a.outfit === 'vest') { cloth({ hem: wy + .015, sleeve: 'long' }, .012, white); addCloth(B, body, { hem: wy, sleeve: 'none', open: .2 }, .022, top); }
  let hide = zones.map(z => zone(B, z, .012)).join(' || ');
  if (opts.self) { hide += ` || p.y > ${f3(B.rest.neck_01.p.y + .02)}`; if (eyes) eyes.visible = false; if (brows) brows.visible = false; } // first person: no head in the camera
  sm.onBeforeCompile = (prev => sh => {
    prev(sh);
    sh.vertexShader = 'attribute vec3 restP;\nvarying vec3 vRest;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = restP;');
    sh.fragmentShader = 'varying vec3 vRest;\n' + sh.fragmentShader.replace('void main() {', `void main() {\n{ vec3 p = vRest; if (${hide}) discard; }`);
  })(sm.onBeforeCompile);
  sm.customProgramCacheKey = () => 'skin' + a.body + a.facial + a.hairColor + hide;
  const FU = faceUniforms(B);
  const FACE = { oval: [-.25, -.35, .3, .2], round: [.35, .25, -.35, -.35], square: [.2, .7, -.1, 0], long: [-.35, -.1, .5, .7], heart: [.1, -.6, .45, .1] }[a.head] || [0, 0, 0, 0];
  const GB = a.body === 'f' ? [-.1, -.25, -.4, -.25, -.15, -.5, .25] : [.05, .45, .15, .05, .05, -.2, .35];
  FU.uS1.value.set(FACE[0] + GB[0], FACE[1] + GB[1], FACE[2] + GB[2], FACE[3] + GB[3]);
  FU.uS2.value.x = ({ small: -.6, normal: 0, big: .7 }[a.nose] ?? 0) + GB[4];
  FU.uS2.value.y = ({ thin: -.8, normal: 0, full: 1 }[a.lips] ?? 0) + GB[5];
  FU.uS2.value.z = (a.head === 'square' || a.head === 'heart' ? .6 : a.head === 'round' ? -.3 : 0) + GB[6];
  // eye colour: recolour the iris, keep the white
  if (eyes && a.eyeColor && a.eyeColor !== 'brown') {
    const ec = new THREE.Color({ dark: '#2a1a10', blue: '#3f7fd0', green: '#4f8f4a', gray: '#8a9aa6', hazel: '#8a6a2a' }[a.eyeColor] || '#6b4226');
    eyes.material = eyes.material.clone();
    eyes.material.onBeforeCompile = sh => { sh.uniforms.uIris = { value: ec }; sh.fragmentShader = 'uniform vec3 uIris;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 c = diffuseColor.rgb; float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), L = dot(c, vec3(.2126, .7152, .0722));
        diffuseColor.rgb = mix(c, uIris * clamp(L * 3.2, .15, 1.4), smoothstep(.05, .14, mx - mn)); }`); };
    eyes.material.customProgramCacheKey = () => 'iris';
  }
  if (!opts.self) {
    sm.onBeforeCompile = (prev => sh => { prev(sh); patchFace(sh, FU, true); })(sm.onBeforeCompile);
    if (brows) { brows.material.onBeforeCompile = sh => patchFace(sh, FU, false); brows.material.customProgramCacheKey = () => 'brows'; }
  }
  // pieces fixed to bones (positions given in rest character space)
  model.updateMatrixWorld(true);
  const attach = (bn, obj, charPos) => { obj.position.copy(charPos); model.add(obj); obj.updateMatrixWorld(true); bones[bn].attach(obj); return obj; };
  const head = bones.Head;
  const addH = (geo, m) => { const o = new THREE.Mesh(geo, m); o.castShadow = true; head.add(o); return o; };
  const hairM = std(a.hairColor, { map: strands(), roughness: .55 });
  // undo the Head bone's world scale for head-local pieces (the armature may be scaled)
  const hsc = head.getWorldScale(V()); const hs = new THREE.Group(); hs.scale.set(1 / hsc.x, 1 / hsc.y, 1 / hsc.z); head.add(hs);
  const addHs = (geo, m) => { const o = new THREE.Mesh(geo, m); hs.add(o); return o; };
  void addH;
  if (!opts.self) { buildHair(B, a, hairM, addHs); buildHat(B, a, addHs); buildFace(B, a, addHs, hairM, FU); }
  if (a.outfit === 'hoodie') {
    const nk = B.rest.neck_01.p, h = new THREE.Mesh(new THREE.TorusGeometry(.085, .04, 12, 26), top); h.rotation.x = Math.PI / 2 + .35; h.scale.set(1.15, 1, 1);
    attach('spine_03', h, V(0, nk.y - .03, nk.z - .03));
    for (const sx of [-1, 1]) attach('spine_03', new THREE.Mesh(new THREE.CylinderGeometry(.003, .003, .12, 5), white), V(sx * .035, nk.y - .1, nk.z + .1));
  }
  if (a.outfit === 'suit') {
    const nk = B.rest.neck_01.p;
    for (const sx of [-1, 1]) { const y = nk.y - .13; const lap = new THREE.Mesh(new THREE.BoxGeometry(.03, .15, .005), top); lap.rotation.set(-.1, 0, sx * .32); attach('spine_03', lap, V(sx * .045, y, B.fz(y) + .03)); }
  }
  for (const sd of ['l', 'r']) {
    const f = B.rest['foot_' + sd].p, sh = new THREE.Mesh(new THREE.CapsuleGeometry(.048, .17, 6, 14), a.outfit === 'suit' ? shoes : std('#e9e9e9', { roughness: .7 }));
    sh.rotation.x = Math.PI / 2; sh.scale.set(1.02, 1, .78); attach('foot_' + sd, sh, V(f.x, .045, f.z + .07));
    const sole = new THREE.Mesh(new THREE.BoxGeometry(.1, .018, .27), std('#2a2a2a', { roughness: .9 })); attach('foot_' + sd, sole, V(f.x, .01, f.z + .07));
  }
  buildAcc(B, a, attach);
  return makeRig(B, model, bones, FU);
}

// ---------- pose rig ----------
// Every bone gets a rotation G expressed in character space relative to its rest orientation.
// Bones set "relative" (D) inherit their parent's G; arms are solved with two-bone IK.
function makeRig(B, model, bones, FU) {
  const R = B.rest;
  const setRel = (name, D) => { const r = R[name]; bones[name].quaternion.copy(r.pq).invert().multiply(D).multiply(r.q); };
  const setAbs = (name, Gp, G) => { const r = R[name]; bones[name].quaternion.copy(r.pq).invert().multiply(Gp.clone().invert()).multiply(G).multiply(r.q); };
  const fk = (Gp, child, parent, pp) => pp.clone().add(R[child].p.clone().sub(R[parent].p).applyQuaternion(Gp));
  const FING = ['index', 'middle', 'ring', 'pinky'];
  const thumbRest = { l: R.thumb_02_l.p.clone().sub(R.thumb_01_l.p).normalize(), r: R.thumb_02_r.p.clone().sub(R.thumb_01_r.p).normalize() };
  const len = { l: B.len('l'), r: B.len('r') };
  const pelvisRest = R.pelvis.p.clone();
  // smoothed state
  const F = { sl: 0, sr: 0, open: 0, frown: 0, bu: 0, ang: 0, cl: 0, cr: 0 };
  let blinkT = 2 + Math.random() * 3, tt = 0;
  const S = { sit: 1, lean: 0, rise: 0, back: 0, yaw: 0, pitch: 0, roll: 0, sway: 0, arms: {} };
  for (const s of ['l', 'r']) S.arms[s] = { t: null, pole: V(), f: V(), pn: V(), hw: 0, curl: .35, th: 0, pr: 0, fc: [.35, .35, .35, .35], sh: 0 };
  const lerp = (a, b, k) => a + (b - a) * k;

  function apply(T, dt) {
    const k = Math.min(1, dt * (T.speed || 9));
    // face: smooth toward the target expression, plus natural blinking
    const TF = T.face || {}, fk2 = Math.min(1, dt * 10);
    for (const key in F) F[key] = lerp(F[key], TF[key] || 0, fk2);
    tt += dt; let blink = 0; if (tt > blinkT) { const b = (tt - blinkT) / .16; blink = b < 1 ? Math.sin(b * Math.PI) : 0; if (b >= 1) { tt = 0; blinkT = 2.5 + Math.random() * 3.5; } }
    FU.uE1.value.set(F.sl, F.sr, F.open, F.frown); FU.uE2.value.set(F.bu, F.ang, Math.max(F.cl, blink), Math.max(F.cr, blink));
    for (const key of ['sit', 'lean', 'rise', 'back', 'yaw', 'pitch', 'roll', 'sway']) S[key] = lerp(S[key], T[key] || 0, key === 'sit' ? Math.min(1, dt * (T.sitSpeed || 4)) : k);
    // pelvis + legs
    const sit = S.sit;
    const pel = V(0, lerp(pelvisRest.y, .6, sit) + S.rise, lerp(pelvisRest.z, -.1, sit) + S.back);
    const Gpel = qAxis(X, S.lean * .25).multiply(qAxis(Y, S.sway * .3));
    bones.pelvis.position.copy(pel).applyMatrix4(B.rootInv);
    setAbs('pelvis', Q(), Gpel);
    for (const s of ['l', 'r']) {
      const sg = s === 'l' ? 1 : -1;
      const thighD = qAxis(X, -1.52 * sit).multiply(qAxis(Y, sg * .08 * sit)).multiply(qAxis(Z, sg * -.03 * sit));
      setRel('thigh_' + s, qAxis(X, -S.lean * .25 * (1 - sit)).multiply(thighD));
      setRel('calf_' + s, qAxis(X, 1.62 * sit));
      setRel('foot_' + s, qAxis(X, -.1 * sit));
    }
    // spine: lean spread over three bones
    const l3 = S.lean * .75 / 3, D1 = qAxis(X, l3).multiply(qAxis(Y, S.sway * .25)), D2 = qAxis(X, l3), D3 = qAxis(X, l3).multiply(qAxis(Z, S.roll * .2));
    setRel('spine_01', D1); setRel('spine_02', D2); setRel('spine_03', D3);
    const G1 = Gpel.clone().multiply(D1), G2 = G1.clone().multiply(D2), G3 = G2.clone().multiply(D3);
    const p1 = fk(Gpel, 'spine_01', 'pelvis', pel), p2 = fk(G1, 'spine_02', 'spine_01', p1), p3 = fk(G2, 'spine_03', 'spine_02', p2);
    // neck + head
    const Dn = qEuler(S.pitch * .35, S.yaw * .4, S.roll * .3), Dh = qEuler(S.pitch * .65, S.yaw * .6, S.roll * .7);
    setRel('neck_01', Dn); setRel('Head', Dh);
    const Gn = G3.clone().multiply(Dn), Gh = Gn.clone().multiply(Dh);
    const pn = fk(G3, 'neck_01', 'spine_03', p3), ph = fk(Gn, 'Head', 'neck_01', pn);
    // arms: 1) smooth the targets
    const SP = {}, HC = {}, SG = {};
    for (const s of ['l', 'r']) {
      const sg = s === 'l' ? 1 : -1, A = S.arms[s], TA = T[s] || {};
      const pc = fk(G3, 'clavicle_' + s, 'spine_03', p3);
      // shoulder shrug: raise the clavicle
      A.sh = lerp(A.sh, (TA.shrug ?? T.shrug) || 0, Math.min(1, dt * 12));
      const Dc = qAxis(Z, sg * A.sh * .32); setRel('clavicle_' + s, Dc); const Gc = SG[s] = G3.clone().multiply(Dc);
      const ps = SP[s] = fk(Gc, 'upperarm_' + s, 'clavicle_' + s, pc);
      // target in character space
      let tgt = TA.t ? V(TA.t[0] * sg, TA.t[1], TA.t[2]) : V(sg * .2, .5, .05);
      if (TA.sp === 'head') tgt = ph.clone().add(V(TA.t[0] * sg, TA.t[1], TA.t[2]).applyQuaternion(Gh));
      else if (TA.sp === 'chest') tgt = p3.clone().add(V(TA.t[0] * sg, TA.t[1], TA.t[2]).applyQuaternion(G3));
      const pole = TA.pole ? V(TA.pole[0] * sg, TA.pole[1], TA.pole[2]) : V(sg * .6, -.6, -.5);
      const ak = Math.min(1, dt * (TA.speed || T.speed || 10));
      if (!A.t) { A.t = tgt.clone(); A.pole.copy(pole); } else { A.t.lerp(tgt, ak); A.pole.lerp(pole, ak); }
      A.curl = lerp(A.curl, TA.curl ?? .35, ak); for (let j = 0; j < 4; j++) A.fc[j] = lerp(A.fc[j], TA.fc ? TA.fc[j] : (TA.curl ?? .35), ak); A.th = lerp(A.th, TA.thumb ? 1 : 0, ak); A.pr = lerp(A.pr, TA.pr || 0, ak);
      A.hw = lerp(A.hw, TA.f ? 1 : 0, ak);
      if (TA.f) { A.f.lerp(V(TA.f[0] * sg, TA.f[1], TA.f[2]), ak).normalize(); A.pn.lerp(V(TA.pn[0] * sg, TA.pn[1], TA.pn[2]), ak).normalize(); }
      // palm centre: a little past the wrist along the fingers (or along the reach when the hand follows the forearm)
      const fd = A.hw > .5 && A.f.lengthSq() > .5 ? A.f.clone() : A.t.clone().sub(ps).normalize();
      HC[s] = A.t.clone().addScaledVector(fd, .055);
    }
    // 2) keep the hands out of the head and out of each other
    const Wh = Gh.clone().multiply(R.Head.q), hcen = ph.clone().add(B.hc.clone().applyQuaternion(Wh));
    const hrad = B.hb.getSize(V()).multiplyScalar(.5).add(V(.04, .035, .04)), Whi = Wh.clone().invert();
    for (const s of ['l', 'r']) {
      const q = HC[s].clone().sub(hcen).applyQuaternion(Whi), e = V(q.x / hrad.x, q.y / hrad.y, q.z / hrad.z), L = e.length();
      if (L < 1) {
        if (L < 1e-4) e.set(0, 0, 1); e.normalize();
        const out = V(e.x * hrad.x, e.y * hrad.y, e.z * hrad.z).applyQuaternion(Wh).add(hcen), dlt = out.sub(HC[s]);
        HC[s].add(dlt); S.arms[s].t.add(dlt);
      }
    }
    { const sep = HC.l.clone().sub(HC.r), L = sep.length(), MIN = .06;
      if (L < MIN) { if (L < 1e-4) sep.set(1, 0, 0); sep.normalize().multiplyScalar((MIN - L) / 2); S.arms.l.t.add(sep); S.arms.r.t.sub(sep); } }
    // 3) solve each arm
    for (const s of ['l', 'r']) {
      const sg = s === 'l' ? 1 : -1, A = S.arms[s], TA = T[s] || {}, ps = SP[s];
      // two-bone IK
      const { a, b } = len[s], d = A.t.clone().sub(ps), dist = THREE.MathUtils.clamp(d.length(), .05, (a + b) * .999), u = d.normalize();
      const ca = THREE.MathUtils.clamp((a * a + dist * dist - b * b) / (2 * a * dist), -1, 1), sa = Math.sqrt(1 - ca * ca);
      const pp = A.pole.clone().addScaledVector(u, -A.pole.dot(u)); if (pp.lengthSq() < 1e-6) pp.set(0, -1, 0); pp.normalize();
      const pe = ps.clone().addScaledVector(u, a * ca).addScaledVector(pp, a * sa), ph2 = ps.clone().addScaledVector(u, dist);
      const d1 = pe.clone().sub(ps).normalize(), d2 = ph2.clone().sub(pe).normalize();
      let n = d2.clone().addScaledVector(d1, -d2.dot(d1)); if (n.lengthSq() < 1e-6) n = pp.clone().negate().addScaledVector(d1, pp.dot(d1)); n.normalize();
      let n2 = d1.clone().addScaledVector(d2, -d1.dot(d2)); n2 = n2.lengthSq() < 1e-6 ? n.clone() : n2.normalize().negate();
      const frame = (d, nn) => { const bx = d.clone().multiplyScalar(sg), bz = nn.clone(), by = bz.clone().cross(bx); return basisQ(bx, by, bz); };
      const Gu = frame(d1, n), Gf = qAxis(d2, sg * A.pr).multiply(frame(d2, n2));
      setAbs('upperarm_' + s, SG[s], Gu); setAbs('lowerarm_' + s, Gu, Gf);
      let Gw = Gf;
      if (A.hw > .01 && A.f.lengthSq() > .5) {
        const f = A.f.clone().normalize(), pnv = A.pn.clone().addScaledVector(f, -A.pn.dot(f)).normalize();
        const bx = f.clone().multiplyScalar(sg), by = pnv.clone().negate(), bz = bx.clone().cross(by);
        Gw = Gf.clone().slerp(basisQ(bx, by, bz), A.hw);
      }
      setAbs('hand_' + s, Gf, Gw);
      // fingers + thumb
      const c = A.curl;
      FING.forEach((f, j) => {
        const sp = f === 'index' ? -.06 : f === 'middle' ? 0 : f === 'ring' ? .05 : .1, cf = A.fc[j];
        setRel(`${f}_01_${s}`, qAxis(Z, -sg * cf * 1.45).multiply(qAxis(Y, sg * sp * (1 - cf))));
        setRel(`${f}_02_${s}`, qAxis(Z, -sg * cf * 1.65));
        setRel(`${f}_03_${s}`, qAxis(Z, -sg * cf * 1.1));
      });
      // thumb: 0 = tucked along the fist / relaxed, 1 = straight out, pointing up from the fist
      const tr = thumbRest[s], up = V(sg * .1, .25, 1).normalize();
      const tk = TA.tuck || [.9, -.1, -.4], tuck = V(sg * tk[0], tk[1], tk[2]).normalize();
      const want = tuck.clone().lerp(tr, 1 - c).lerp(up, A.th).normalize();
      setRel('thumb_01_' + s, Q().setFromUnitVectors(tr, want));
      const tax = tr.clone().cross(V(0, -1, 0)).normalize(); // thumb flexion axis (toward the palm)
      setRel('thumb_02_' + s, qAxis(tax, c * (TA.tb ?? .15) * (1 - A.th)));
      setRel('thumb_03_' + s, qAxis(tax, c * (TA.tb ?? .2) * (1 - A.th)));
    }
  }
  return { apply, model, bones, head: bones.Head, state: S };
}
export const _bases = BASES;
