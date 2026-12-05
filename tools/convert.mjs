import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, quantize, textureCompress } from '@gltf-transform/functions';
import sharp from 'sharp';
const [,, src, out] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(src);
const root = doc.getRoot();
for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) {
  for (const s of p.listSemantics()) if (/^COLOR_|^TEXCOORD_[1-9]/.test(s)) p.setAttribute(s, null);
}
for (const m of root.listMaterials()) {
  m.setMetallicRoughnessTexture(null);
  if (/Superhero/.test(m.getName())) m.setRoughnessFactor(0.62);
}
await doc.transform(prune(), dedup());
// resize textures per role
for (const t of root.listTextures()) {
  const n = t.getURI() || t.getName();
  const size = /Superhero/.test(n) ? 1024 : /Hair/.test(n) ? 256 : 128;
  const isN = /Normal/.test(n);
  const buf = await sharp(Buffer.from(t.getImage())).resize(size, size, { fit: 'fill' }).jpeg({ quality: isN ? 85 : 82, mozjpeg: true }).toBuffer();
  t.setImage(new Uint8Array(buf)).setMimeType('image/jpeg').setURI(n.replace(/\.png$/, '.jpg'));
}
await doc.transform(prune());
await io.write(out, doc);
