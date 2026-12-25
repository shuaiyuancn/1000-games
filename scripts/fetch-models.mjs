// Downloads the free Polyfork GLB meshes used by the games and writes the credits file.
// Mesh files are CC BY 4.0 (https://polyfork.dev/licensing); the credit line travels in src/data/credits.json.
import { writeFile, mkdir } from 'node:fs/promises';
const ids = [
  'ambulance-van-29919a',
  'autonomous-mobile-robot-0d4a64',
  'boxy-delivery-van-a3ceae',
  'comm-satellite-fdc2cd',
  'compact-hatchback-386417',
  'deck-cannon-17849e',
  'deployable-turret-5b8110',
  'kei-van-211ed5',
  'lollipop-toy-tree-2cf8d2',
  'medium-asteroid-ba674f',
  'model-of-a-gt3-32b70d',
  'police-cruiser-a2d25e',
  'rubber-duck-e41831',
  'small-asteroid-7fc86a',
  'street-lamp-29f365',
  'survey-drone-7c71f9',
  'timber-crate-ba0739',
  'towering-cloud-2e00f1',
  'town-car-56eeb6',
  'toy-rocket-e51241',
  'yellow-cab-8df4a0',
  'young-pine-0d7695',
];
await mkdir('public/models', { recursive: true });
const credits = [];
for (const id of ids) {
  const meta = await (await fetch(`https://polyfork.dev/api/assets/${id}`)).json();
  if (!meta.free) { console.warn('skip (not free):', id); continue; }
  const res = await fetch(meta.download.glb);
  if (!res.ok) { console.warn('skip', id, res.status); continue; }
  const buf = Buffer.from(await res.arrayBuffer());
  await writeFile(`public/models/${id}.glb`, buf);
  credits.push({ id, title: meta.title, page: meta.page, size: meta.size_m, triangles: meta.triangles,
    credit: `${meta.title} by Polyfork (${meta.page}), CC BY 4.0` });
  console.log(id, (buf.length / 1024).toFixed(0) + ' KB', JSON.stringify(meta.size_m), (meta.preview_pivots || []).join(','));
}
await mkdir('src/data', { recursive: true });
await writeFile('src/data/credits.json', JSON.stringify(credits, null, 1) + '\n');
