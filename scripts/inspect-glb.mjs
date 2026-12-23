import fs from 'node:fs';
for (const f of process.argv.slice(2)) {
  const b = fs.readFileSync(f);
  const len = b.readUInt32LE(12);
  const json = JSON.parse(b.slice(20, 20 + len).toString('utf8'));
  let tris = 0;
  for (const m of json.meshes ?? []) for (const p of m.primitives) { const a = json.accessors[p.indices ?? p.attributes.POSITION]; tris += (p.indices !== undefined ? a.count : a.count) / 3; }
  console.log(f.split(/[\\/]/).pop(), '| KB', Math.round(b.length/1024), '| tris', Math.round(tris), '| skins', (json.skins??[]).length, '| joints', (json.skins?.[0]?.joints??[]).length, '| anims', (json.animations??[]).map(a=>a.name).join(','), '| asset', JSON.stringify(json.asset?.extras ?? json.asset?.generator ?? ''), '| mats', (json.materials??[]).length, '| tex', (json.images??[]).length);
}
