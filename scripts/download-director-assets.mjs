import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const ASSETS_DIR = path.join(ROOT, 'public', 'assets', '3d');

const POLYHAVEN_MODELS = [
  'mid_century_lounge_chair',
  'modern_arm_chair_01',
  'modern_wooden_cabinet',
  'modern_coffee_table_01',
  'wooden_display_shelves_01',
  'book_encyclopedia_set_01',
  'brass_vase_01',
  'marble_bust_01',
  'mantel_clock_01',
  'potted_plant_01',
  'potted_plant_02',
  'wooden_table_02',
  'desk_lamp_arm_01',
];

const POLYHAVEN_TEXTURES = [
  'rectangular_parquet',
  'american_walnut_veneer',
  'white_plaster_02',
];

const POLYHAVEN_HDRI = 'brown_photostudio_02';

async function downloadFile(url, destPath) {
  if (fs.existsSync(destPath) && fs.statSync(destPath).size > 0) {
    return;
  }
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} downloading ${url}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(destPath, buf);
}

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
  return await res.json();
}

async function downloadModel(id) {
  const meta = await fetchJson(`https://api.polyhaven.com/files/${id}`);
  const gltfEntry = meta?.gltf?.['1k']?.gltf;
  if (!gltfEntry?.url) {
    throw new Error(`No 1k glTF entry for ${id}`);
  }
  const modelDir = path.join(ASSETS_DIR, 'models', id);
  const gltfFileName = `${id}_1k.gltf`;
  await downloadFile(gltfEntry.url, path.join(modelDir, gltfFileName));

  const includes = gltfEntry.include || {};
  for (const [relPath, info] of Object.entries(includes)) {
    if (info && typeof info === 'object' && info.url) {
      await downloadFile(info.url, path.join(modelDir, relPath));
    }
  }
  console.log(`✓ Model ${id} (${Object.keys(includes).length + 1} files)`);
}

async function downloadTextureSet(id) {
  const meta = await fetchJson(`https://api.polyhaven.com/files/${id}`);
  const texDir = path.join(ASSETS_DIR, 'textures', id);
  const maps = [
    { key: 'Diffuse', out: 'diff.jpg' },
    { key: 'nor_gl', out: 'nor_gl.jpg' },
    { key: 'Rough', out: 'rough.jpg' },
  ];
  for (const m of maps) {
    const entry = meta?.[m.key]?.['1k']?.jpg;
    if (entry?.url) {
      await downloadFile(entry.url, path.join(texDir, m.out));
    }
  }
  console.log(`✓ PBR Texture ${id}`);
}

async function downloadHdri(id) {
  const meta = await fetchJson(`https://api.polyhaven.com/files/${id}`);
  const hdrUrl = meta?.hdri?.['1k']?.hdr?.url;
  if (!hdrUrl) throw new Error(`No 1k HDR url for ${id}`);
  await downloadFile(hdrUrl, path.join(ASSETS_DIR, 'hdri', `${id}_1k.hdr`));
  console.log(`✓ HDRI ${id}_1k.hdr`);
}

async function copyRiggedCharacters() {
  const scratchDir =
    'C:\\Users\\LAPTOP\\.gemini\\antigravity\\brain\\4b613521-2424-4574-91fc-95c0a8568ea4\\scratch\\chars';
  const charDir = path.join(ASSETS_DIR, 'characters');
  fs.mkdirSync(charDir, { recursive: true });

  const standingSrc = path.join(scratchDir, 'JFrLIKqvCH.glb');
  const sittingSrc = path.join(scratchDir, 'mQnGoME1ez.glb');

  if (fs.existsSync(standingSrc)) {
    fs.copyFileSync(standingSrc, path.join(charDir, 'director_standing.glb'));
  } else {
    await downloadFile(
      'https://static.poly.pizza/e599abbe-7d73-488c-9d7e-3ead281e705c.glb',
      path.join(charDir, 'director_standing.glb'),
    );
  }

  if (fs.existsSync(sittingSrc)) {
    fs.copyFileSync(sittingSrc, path.join(charDir, 'director_sitting.glb'));
  } else {
    await downloadFile(
      'https://static.poly.pizza/66b57880-bcb0-479a-8d72-5c3e88afaa39.glb',
      path.join(charDir, 'director_sitting.glb'),
    );
  }
  console.log('✓ Rigged CC0 characters copied');
}

async function main() {
  for (const id of POLYHAVEN_MODELS) {
    await downloadModel(id);
  }
  for (const id of POLYHAVEN_TEXTURES) {
    await downloadTextureSet(id);
  }
  await downloadHdri(POLYHAVEN_HDRI);
  await copyRiggedCharacters();
  console.log('All Director Office CC0 assets ready!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
