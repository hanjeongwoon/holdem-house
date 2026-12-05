import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(process.argv[2]);
const want = /^(Armature|root|pelvis|spine_0\d|neck_01|Head|clavicle_l|upperarm_l|lowerarm_l|hand_l|thumb_0[123]_l|index_01_l|thigh_l|calf_l|foot_l|ball_l)$/;
for (const n of doc.getRoot().listNodes()) if (want.test(n.getName())) {
  const m = n.getWorldMatrix(); console.log(n.getName().padEnd(12), [m[12],m[13],m[14]].map(v=>v.toFixed(3)).join(' '), 'Xaxis', [m[0],m[1],m[2]].map(v=>v.toFixed(2)).join(' '), 'Yaxis', [m[4],m[5],m[6]].map(v=>v.toFixed(2)).join(' '));
}
