import * as THREE from 'three';
import { humansReady, buildHuman } from '../../src/human.js';
import { sanitize, PRESETS } from '../../src/avatar.js';
import { poseFor } from '../../src/poses.js';
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.setSize(1400, 800); document.body.appendChild(r.domElement); r.shadowMap.enabled = true;
const sc = new THREE.Scene(); sc.background = new THREE.Color('#203028');
sc.add(new THREE.HemisphereLight(0xfff4e0, 0x404050, 1.4));
const d = new THREE.DirectionalLight(0xffffff, 2.2); d.position.set(2, 4, 3); d.castShadow = true; sc.add(d);
const cam = new THREE.PerspectiveCamera(30, 1400 / 800, .1, 50);
window.go = async (list, camPos, look) => {
  await humansReady;
  while (sc.children.length > 2) sc.remove(sc.children[2]);
  const tb = new THREE.Mesh(new THREE.BoxGeometry(8, .1, .4), new THREE.MeshStandardMaterial({ color: 0x2a140c })); tb.position.set(0, .81, .44); sc.add(tb);
  const ch = new THREE.Mesh(new THREE.BoxGeometry(8, .1, .5), new THREE.MeshStandardMaterial({ color: 0x6e1b23 })); ch.position.set(0, .5, -.12); sc.add(ch);
  list.forEach((it, i) => {
    const g = new THREE.Group(); g.position.set((i - (list.length - 1) / 2) * .9, 0, 0); g.rotation.y = it.ry || 0; sc.add(g);
    const rig = buildHuman(sanitize(it.a), g);
    for (let k = 0; k < 120; k++) { const tt = k * .02; rig.apply(it.pose || poseFor({ st: it.st || 0, e: it.e, tau: tt, rc: it.rc, rt: it.rc ? Math.min(tt, it.rt ?? 1) : 9, t: tt }), .05); }
  });
  cam.position.set(...camPos); cam.lookAt(...look);
  r.render(sc, cam); return true;
};
window.PRESETS = PRESETS;
window.nanCheck = async () => { await humansReady; const out = []; for (const a of PRESETS) { const g = new THREE.Group(); buildHuman(sanitize(a), g); g.traverse(o => { if (o.geometry) { const p = o.geometry.attributes.position.array; for (let i = 0; i < p.length; i++) if (isNaN(p[i])) { out.push(a.name + ':' + o.geometry.type + ':' + (o.parent?.name||'')); break; } } }); } return out; };
